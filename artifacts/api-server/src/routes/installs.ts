import { Router, type IRouter } from "express";
import { eq, desc, sql } from "drizzle-orm";
import { db, installationsTable } from "@workspace/db";
import { StartInstallBody, GetInstallParams, RunInstallParams, StopInstallParams } from "@workspace/api-zod";
import { startInstallation, runInstallation, stopInstallation, subscribe, isActive } from "../lib/installer";
import { logger } from "../lib/logger";

const router: IRouter = Router();

function serialize(row: typeof installationsTable.$inferSelect) {
  return {
    id: row.id,
    owner: row.owner,
    repo: row.repo,
    fullName: row.fullName,
    branch: row.branch,
    status: row.status,
    projectType: row.projectType,
    installPath: row.installPath,
    runUrl: row.runUrl,
    runPort: row.runPort,
    error: row.error,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}

router.get("/installs", async (_req, res) => {
  const rows = await db.select().from(installationsTable).orderBy(desc(installationsTable.startedAt)).limit(50);
  res.json(rows.map(serialize));
});

router.get("/installs/stats", async (_req, res) => {
  const rows = await db
    .select({ status: installationsTable.status, count: sql<number>`count(*)::int` })
    .from(installationsTable)
    .groupBy(installationsTable.status);
  let total = 0, installed = 0, failed = 0, running = 0;
  for (const r of rows) {
    total += r.count;
    if (r.status === "INSTALLED" || r.status === "STOPPED") installed += r.count;
    if (r.status === "FAILED") failed += r.count;
    if (r.status === "RUNNING") running += r.count;
  }
  res.json({ total, installed, failed, running });
});

router.post("/installs", async (req, res) => {
  try {
    const body = StartInstallBody.parse(req.body);
    const [row] = await db
      .insert(installationsTable)
      .values({
        owner: body.owner,
        repo: body.repo,
        fullName: `${body.owner}/${body.repo}`,
        branch: body.branch ?? null,
        searchId: body.searchId ?? null,
        status: "PENDING",
      })
      .returning();
    // Fire-and-forget background install
    void startInstallation(row.id, row.owner, row.repo, row.branch ?? null, body.autoRun ?? false).catch((e) =>
      logger.error({ err: e }, "install failed"),
    );
    res.json(serialize(row));
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.get("/installs/:id", async (req, res) => {
  try {
    const { id } = GetInstallParams.parse({ id: req.params.id });
    const [row] = await db.select().from(installationsTable).where(eq(installationsTable.id, id));
    if (!row) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json({ ...serialize(row), log: row.log });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.get("/installs/:id/stream", async (req, res) => {
  const id = req.params.id;
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const [row] = await db.select().from(installationsTable).where(eq(installationsTable.id, id));
  if (!row) {
    res.write(`event: end\ndata: {"status":"NOT_FOUND"}\n\n`);
    res.end();
    return;
  }
  // Send current state. Snapshot the persisted log once so live events appended after
  // this point don't duplicate what's already in the snapshot.
  res.write(`event: status\ndata: ${JSON.stringify({ status: row.status, projectType: row.projectType, runUrl: row.runUrl, installPath: row.installPath, error: row.error })}\n\n`);
  if (row.log) res.write(`event: log\ndata: ${JSON.stringify(row.log)}\n\n`);
  // If no process is active, we are done — close after sending the snapshot to avoid
  // a hanging connection that the client would later treat as live.
  if (!isActive(id) && (row.status === "INSTALLED" || row.status === "FAILED" || row.status === "STOPPED")) {
    res.write(`event: end\ndata: ${JSON.stringify({ status: row.status })}\n\n`);
    res.end();
    return;
  }

  const heartbeat = setInterval(() => {
    res.write(`: ping\n\n`);
  }, 15000);

  const unsub = subscribe(id, (ev) => {
    try {
      if (ev.type === "log") {
        // SSE data must not contain raw newlines. Encode as JSON.
        res.write(`event: log\ndata: ${JSON.stringify(ev.data)}\n\n`);
      } else if (ev.type === "status") {
        res.write(`event: status\ndata: ${JSON.stringify(ev.data)}\n\n`);
      } else if (ev.type === "end") {
        res.write(`event: end\ndata: ${JSON.stringify(ev.data)}\n\n`);
      }
    } catch {}
  });

  req.on("close", () => {
    clearInterval(heartbeat);
    unsub();
  });
});

router.post("/installs/:id/run", async (req, res) => {
  try {
    const { id } = RunInstallParams.parse({ id: req.params.id });
    void runInstallation(id).catch((e) => logger.error({ err: e }, "run failed"));
    const [row] = await db.select().from(installationsTable).where(eq(installationsTable.id, id));
    if (!row) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(serialize(row));
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post("/installs/:id/stop", async (req, res) => {
  try {
    const { id } = StopInstallParams.parse({ id: req.params.id });
    await stopInstallation(id);
    const [row] = await db.select().from(installationsTable).where(eq(installationsTable.id, id));
    if (!row) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(serialize(row));
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

export default router;
