import { pgTable, text, integer, timestamp, uuid } from "drizzle-orm/pg-core";

export const searchesTable = pgTable("searches", {
  id: uuid("id").defaultRandom().primaryKey(),
  goal: text("goal").notNull(),
  keywords: text("keywords").array().notNull().default([]),
  rationale: text("rationale"),
  resultsJson: text("results_json").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Search = typeof searchesTable.$inferSelect;
export type InsertSearch = typeof searchesTable.$inferInsert;

export const installationsTable = pgTable("installations", {
  id: uuid("id").defaultRandom().primaryKey(),
  searchId: uuid("search_id"),
  owner: text("owner").notNull(),
  repo: text("repo").notNull(),
  fullName: text("full_name").notNull(),
  branch: text("branch"),
  status: text("status").notNull().default("PENDING"),
  projectType: text("project_type"),
  installPath: text("install_path"),
  runUrl: text("run_url"),
  runPort: integer("run_port"),
  log: text("log").notNull().default(""),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export type Installation = typeof installationsTable.$inferSelect;
export type InsertInstallation = typeof installationsTable.$inferInsert;
