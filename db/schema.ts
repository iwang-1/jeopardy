import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const rooms = sqliteTable("rooms", {code:text("code").primaryKey(), host:text("host").notNull(), state:text("state").notNull(), revision:integer("revision").notNull().default(0)});
