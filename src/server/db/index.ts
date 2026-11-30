import "server-only";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { getEnv } from "@/server/env";
import * as schema from "./schema";

function createDatabase() {
  const client = new DatabaseSync(getEnv().DATABASE_URL);
  return drizzle(async (sql, params, method) => {
    const statement = client.prepare(sql);
    const values = params as SQLInputValue[];
    if (method === "run") {
      statement.run(...values);
      return { rows: [] };
    }

    // Drizzle's SQLite proxy decodes positional results.
    statement.setReturnArrays(true);
    const rows = method === "get" ? statement.get(...values) : statement.all(...values);
    return { rows: rows as unknown[] };
  }, { schema });
}

const state = globalThis as typeof globalThis & {
  bookmarkDb?: ReturnType<typeof createDatabase>;
  bookmarkRequests?: Promise<unknown>;
};

export function getDb() {
  return state.bookmarkDb ??= createDatabase();
}

export function withDbRequest<T>(action: () => Promise<T>) {
  // Keep concurrent requests from sharing an open transaction on this connection.
  const next = (state.bookmarkRequests ?? Promise.resolve()).then(action);
  state.bookmarkRequests = next.then(() => undefined, () => undefined);
  return next;
}
