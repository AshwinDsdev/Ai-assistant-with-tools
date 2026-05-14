import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

const DB_RELATIVE_PATH = path.join("data", "app.db");

const FORBIDDEN_SQL = /\b(insert|update|delete|drop|create|alter|attach|pragma|vacuum|replace|truncate)\b/i;

declare global {
  var __assistantSqlite: Database.Database | undefined;
}

function getDbFilePath(): string {
  return path.join(process.cwd(), DB_RELATIVE_PATH);
}

const DEMO_NOTES: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: "Getting started",
    body: "This row ships with the local demo database.",
  },
  {
    title: "Tooling",
    body: "Use run_db_select with read-only SELECT queries to read this table.",
  },
  {
    title: "Standup — May 14",
    body: "Ship streaming NDJSON + tool progress UI; add richer demo seed data for notes.",
  },
  {
    title: "Grocery list",
    body: "Milk, oats, blueberries, Greek yogurt, coffee beans (medium roast).",
  },
  {
    title: "Incident #4421 (resolved)",
    body: "Elevated latency on /api/chat traced to cold start; mitigated with warmer + client retry.",
  },
  {
    title: "Book notes — Chapter 3",
    body: "Key idea: separate orchestration (streamText) from transport (ReadableStream) for clearer UX.",
  },
  {
    title: "Weekly metrics",
    body: "p95 chat latency 1.8s → 1.1s; tool success rate 97%; top tool: get_current_weather.",
  },
  {
    title: "Random fact",
    body: "SQLite WAL mode can improve concurrent readers while a writer is active.",
  },
  {
    title: "Reminder",
    body: "Delete data/app.db anytime to reset the local demo database to the bundled seed set.",
  },
  {
    title: "SQL snippet",
    body: "Try: SELECT id, title, substr(body, 1, 80) AS preview FROM notes ORDER BY id DESC LIMIT 5;",
  },
];

function initializeSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const insert = db.prepare(
    "INSERT INTO notes (title, body) VALUES (@title, @body)",
  );
  const titleExists = db.prepare(
    "SELECT 1 AS ok FROM notes WHERE title = @title LIMIT 1",
  );

  const insertMissing = db.transaction(() => {
    for (const note of DEMO_NOTES) {
      if (titleExists.get({ title: note.title })) continue;
      insert.run(note);
    }
  });

  insertMissing();
}

export function getAppDatabase(): Database.Database {
  if (globalThis.__assistantSqlite) {
    return globalThis.__assistantSqlite;
  }

  const dbPath = getDbFilePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  initializeSchema(db);

  globalThis.__assistantSqlite = db;
  return db;
}

export function runReadOnlySelect(sql: string): { rows: unknown[] } {
  const trimmed = sql.trim();
  if (!/^select\b/i.test(trimmed)) {
    throw new Error("Only single SELECT statements are allowed.");
  }

  const withoutTrailingSemicolons = trimmed.replace(/;+\s*$/g, "");
  if (withoutTrailingSemicolons.includes(";")) {
    throw new Error("Multiple SQL statements are not allowed.");
  }

  if (FORBIDDEN_SQL.test(withoutTrailingSemicolons)) {
    throw new Error("Query contains forbidden SQL keywords.");
  }

  const db = getAppDatabase();
  const stmt = db.prepare(withoutTrailingSemicolons);
  const rows = stmt.all();
  return { rows };
}
