import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const households = sqliteTable("households", {
  id: text("id").primaryKey(),
  revision: integer("revision").notNull(),
  notebook: text("notebook").notNull(),
  medalCount: integer("medal_count").generatedAlwaysAs(
    sql`json_array_length(notebook, '$.awards')`, { mode: "virtual" }
  ),
}, (table) => [
  check("one_family", sql`${table.id} = 'family'`),
  check("valid_revision", sql`${table.revision} >= 0`),
  check("valid_notebook", sql`json_valid(${table.notebook})`),
]);

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [index("sessions_expiry").on(table.expiresAt)]);

export const loginLimits = sqliteTable("login_limits", {
  bucket: text("bucket").primaryKey(),
  misses: integer("misses").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [index("limits_expiry").on(table.expiresAt)]);
