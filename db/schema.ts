import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const rooms = sqliteTable("rooms", {code:text("code").primaryKey(), host:text("host").notNull(), state:text("state").notNull(), revision:integer("revision").notNull().default(0)});

// Clue pictures live apart from room state, which every client polls several times a second.
export const images = sqliteTable("images", {id:text("id").primaryKey(), data:text("data").notNull()});
