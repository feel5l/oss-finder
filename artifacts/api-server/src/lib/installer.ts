import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { eq, sql } from "drizzle-orm";
import { db, installationsTable } from "@workspace/db";
import { logger } from "./logger";

export const INSTALLS_ROOT = process.env.INSTALLS_ROOT || path.join(os.homedir(), ".oss-finder", "installs");

export type InstallEvent =
  | { type: "log"; data: string }
  | { type: "status"; data: { status: string; projectType?: string | null; runUrl?: string | null; installPath?: string | null; error?: string | null } }
  | { type: "end"; data: { status: string } };

type Listener = (event: InstallEvent) => void;

const listeners = new Map<string, Set<Listener>>();
const buffers = new Map<string, InstallEvent[]>();
const runProcesses = new Map<string, ChildProcess>();
const installProcesses = new Map<string, ChildProcess>();

export function subscribe(id: string, listener: Listener): () => void {
  if (!listeners.has(id)) listeners.set(id, new Set());
  listeners.get(id)!.add(listener);
  return () => {
    listeners.get(id)?.delete(listener);
  };
}

export function isActive(id: string): boolean {
  return runProcesses.has(id) || installProcesses.has(id);
}

function emit(id: string, event: InstallEvent) {
  const ls = listeners.get(id);
  if (ls) for (const l of ls) {
    try { l(event); } catch (e) { logger.error({ err: e }, "listener error"); }
  }
}
// kept for API stability but unused now
void buffers;

async function appendLog(id: string, chunk: string) {
  emit(id, { type: "log", data: chunk });
  // Atomic DB append + right-truncate — avoids read-modify-write races
  try {
    await db
      .update(installationsTable)
      .set({ log: sql`right(${installationsTable.log} || ${chunk}, 200000)` })
      .where(eq(installationsTable.id, id));
  } catch (e) {
    logger.warn({ err: e }, "failed to append log");
  }
}

async function setStatus(id: string, patch: Partial<typeof installationsTable.$inferInsert>) {
  await db.update(installationsTable).set(patch).where(eq(installationsTable.id, id));
  const [row] = await db.select().from(installationsTable).where(eq(installationsTable.id, id));
  if (row) {
    emit(id, {
      type: "status",
      data: {
        status: row.status,
        projectType: row.projectType,
        runUrl: row.runUrl,
        installPath: row.installPath,
        error: row.error,
      },
    });
  }
}

function exists(p: string): Promise<boolean> {
  return access(p).then(() => true).catch(() => false);
}

async function detectProjectType(dir: string): Promise<{ type: string; install?: string[][]; run?: string[] }> {
  if (await exists(path.join(dir, "package.json"))) {
    let pm = "npm";
    if (await exists(path.join(dir, "pnpm-lock.yaml"))) pm = "pnpm";
    else if (await exists(path.join(dir, "yarn.lock"))) pm = "yarn";
    let runScript: string[] = [pm, "start"];
    try {
      const pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf-8"));
      const scripts = pkg.scripts || {};
      if (scripts.dev) runScript = [pm, "run", "dev"];
      else if (scripts.start) runScript = [pm, "start"];
      else if (scripts.serve) runScript = [pm, "run", "serve"];
    } catch {}
    return { type: `node (${pm})`, install: [[pm, "install"]], run: runScript };
  }
  if (await exists(path.join(dir, "requirements.txt"))) {
    return {
      type: "python (pip)",
      install: [["python3", "-m", "pip", "install", "--user", "-r", "requirements.txt"]],
      run: (await exists(path.join(dir, "main.py"))) ? ["python3", "main.py"] : (await exists(path.join(dir, "app.py"))) ? ["python3", "app.py"] : [],
    };
  }
  if (await exists(path.join(dir, "pyproject.toml"))) {
    return { type: "python (pyproject)", install: [["python3", "-m", "pip", "install", "--user", "."]], run: [] };
  }
  if (await exists(path.join(dir, "Cargo.toml"))) {
    return { type: "rust (cargo)", install: [["cargo", "build", "--release"]], run: ["cargo", "run", "--release"] };
  }
  if (await exists(path.join(dir, "go.mod"))) {
    return { type: "go", install: [["go", "mod", "download"]], run: ["go", "run", "."] };
  }
  if (await exists(path.join(dir, "Dockerfile"))) {
    return { type: "docker", install: [], run: [] };
  }
  if (await exists(path.join(dir, "Makefile"))) {
    return { type: "makefile", install: [["make"]], run: ["make", "run"] };
  }
  return { type: "unknown", install: [], run: [] };
}

function runCommand(id: string, cmd: string[], cwd: string, env: NodeJS.ProcessEnv = process.env): Promise<number> {
  return new Promise((resolve) => {
    emit(id, { type: "log", data: `\n$ ${cmd.join(" ")}\n` });
    const proc = spawn(cmd[0], cmd.slice(1), { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    installProcesses.set(id, proc);
    proc.stdout.on("data", (d) => { void appendLog(id, d.toString()); });
    proc.stderr.on("data", (d) => { void appendLog(id, d.toString()); });
    proc.on("error", (err) => { void appendLog(id, `\n[error] ${err.message}\n`); });
    proc.on("close", (code) => {
      installProcesses.delete(id);
      void appendLog(id, `\n[exit ${code ?? "?"}]\n`);
      resolve(code ?? 1);
    });
  });
}

export async function startInstallation(id: string, owner: string, repo: string, branch: string | null, autoRun: boolean) {
  try {
    await mkdir(INSTALLS_ROOT, { recursive: true });
    const targetDir = path.join(INSTALLS_ROOT, `${owner}__${repo}__${id.slice(0, 8)}`);
    await setStatus(id, { status: "CLONING", installPath: targetDir });

    const cloneArgs = ["clone", "--depth", "1"];
    if (branch) cloneArgs.push("--branch", branch);
    cloneArgs.push(`https://github.com/${owner}/${repo}.git`, targetDir);
    const code = await runCommand(id, ["git", ...cloneArgs], INSTALLS_ROOT);
    if (code !== 0) {
      await setStatus(id, { status: "FAILED", error: "git clone failed", finishedAt: new Date() });
      emit(id, { type: "end", data: { status: "FAILED" } });
      return;
    }

    const detected = await detectProjectType(targetDir);
    await setStatus(id, { status: "INSTALLING", projectType: detected.type });
    void appendLog(id, `\n[detected project type: ${detected.type}]\n`);

    for (const step of detected.install ?? []) {
      const c = await runCommand(id, step, targetDir);
      if (c !== 0) {
        await setStatus(id, { status: "FAILED", error: `install step failed: ${step.join(" ")}`, finishedAt: new Date() });
        emit(id, { type: "end", data: { status: "FAILED" } });
        return;
      }
    }

    await setStatus(id, { status: "INSTALLED", finishedAt: new Date() });
    emit(id, { type: "end", data: { status: "INSTALLED" } });

    if (autoRun) {
      await runInstallation(id);
    }
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    await setStatus(id, { status: "FAILED", error: msg, finishedAt: new Date() });
    emit(id, { type: "end", data: { status: "FAILED" } });
  }
}

export async function runInstallation(id: string) {
  const [row] = await db.select().from(installationsTable).where(eq(installationsTable.id, id));
  if (!row || !row.installPath) throw new Error("Installation not found or not installed");
  if (runProcesses.has(id)) {
    void appendLog(id, "\n[already running]\n");
    return;
  }
  const detected = await detectProjectType(row.installPath);
  const runCmd = detected.run;
  if (!runCmd || runCmd.length === 0) {
    void appendLog(id, "\n[no run command detected for this project type]\n");
    return;
  }
  const env = { ...process.env };
  // Pick a free-ish port
  const port = 3000 + Math.floor(Math.random() * 5000);
  env.PORT = String(port);
  void appendLog(id, `\n$ ${runCmd.join(" ")} (PORT=${port})\n`);
  const proc = spawn(runCmd[0], runCmd.slice(1), { cwd: row.installPath, env, stdio: ["ignore", "pipe", "pipe"] });
  runProcesses.set(id, proc);
  await setStatus(id, { status: "RUNNING", runPort: port, runUrl: `http://localhost:${port}` });
  proc.stdout.on("data", (d) => { void appendLog(id, d.toString()); });
  proc.stderr.on("data", (d) => { void appendLog(id, d.toString()); });
  proc.on("error", (err) => { void appendLog(id, `\n[run error] ${err.message}\n`); });
  proc.on("close", (code) => {
    runProcesses.delete(id);
    void appendLog(id, `\n[run exited ${code ?? "?"}]\n`);
    void setStatus(id, { status: "STOPPED" });
    emit(id, { type: "status", data: { status: "STOPPED" } });
  });
}

export async function stopInstallation(id: string) {
  const proc = runProcesses.get(id);
  if (proc) {
    proc.kill("SIGTERM");
    setTimeout(() => { try { proc.kill("SIGKILL"); } catch {} }, 5000);
  }
  const ip = installProcesses.get(id);
  if (ip) {
    ip.kill("SIGTERM");
    setTimeout(() => { try { ip.kill("SIGKILL"); } catch {} }, 5000);
  }
  await setStatus(id, { status: "STOPPED" });
}
