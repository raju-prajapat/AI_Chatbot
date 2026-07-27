import { pgTable, text, serial, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

// Export chat models from the integration
export * from "./models/chat";

// Telegram Users table to map Telegram ID to our system
export const telegramUsers = pgTable("telegram_users", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").notNull().unique(),
  username: text("username"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertTelegramUserSchema = createInsertSchema(telegramUsers).omit({ 
  id: true, 
  createdAt: true 
});

export type TelegramUser = typeof telegramUsers.$inferSelect;
export type InsertTelegramUser = z.infer<typeof insertTelegramUserSchema>;

// ─── Telegram Messages (persisted bot chat history) ───────────────────────────

export const telegramMessages = pgTable("telegram_messages", {
  id:          serial("id").primaryKey(),
  telegramId:  text("telegram_id").notNull(),
  role:        text("role").notNull(),         // "user" | "assistant"
  content:     text("content").notNull(),
  messageType: text("message_type").default("text"), // text | song | image | news | study | photo
  createdAt:   timestamp("created_at").defaultNow(),
});

export type TelegramMessage    = typeof telegramMessages.$inferSelect;
export type InsertTelegramMessage = typeof telegramMessages.$inferInsert;

// ─── Bot Settings (behaviour control) ────────────────────────────────────────

export const botSettings = pgTable("bot_settings", {
  id:        serial("id").primaryKey(),
  key:       text("key").notNull().unique(),
  value:     text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type BotSetting    = typeof botSettings.$inferSelect;
export type InsertBotSetting = typeof botSettings.$inferInsert;
