var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/vercelHandler.ts
import express from "express";

// server/replit_integrations/chat/routes.ts
import OpenAI from "openai";

// server/db.ts
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

// shared/schema.ts
var schema_exports = {};
__export(schema_exports, {
  botSettings: () => botSettings,
  conversations: () => conversations,
  insertConversationSchema: () => insertConversationSchema,
  insertMessageSchema: () => insertMessageSchema,
  insertTelegramUserSchema: () => insertTelegramUserSchema,
  messages: () => messages,
  telegramMessages: () => telegramMessages,
  telegramUsers: () => telegramUsers
});
import { pgTable as pgTable2, text as text2, serial as serial2, timestamp as timestamp2 } from "drizzle-orm/pg-core";
import { createInsertSchema as createInsertSchema2 } from "drizzle-zod";

// shared/models/chat.ts
import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";
var conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  createdAt: true
});
var insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true
});

// shared/schema.ts
var telegramUsers = pgTable2("telegram_users", {
  id: serial2("id").primaryKey(),
  telegramId: text2("telegram_id").notNull().unique(),
  username: text2("username"),
  firstName: text2("first_name"),
  lastName: text2("last_name"),
  createdAt: timestamp2("created_at").defaultNow()
});
var insertTelegramUserSchema = createInsertSchema2(telegramUsers).omit({
  id: true,
  createdAt: true
});
var telegramMessages = pgTable2("telegram_messages", {
  id: serial2("id").primaryKey(),
  telegramId: text2("telegram_id").notNull(),
  role: text2("role").notNull(),
  // "user" | "assistant"
  content: text2("content").notNull(),
  messageType: text2("message_type").default("text"),
  // text | song | image | news | study | photo
  createdAt: timestamp2("created_at").defaultNow()
});
var botSettings = pgTable2("bot_settings", {
  id: serial2("id").primaryKey(),
  key: text2("key").notNull().unique(),
  value: text2("value").notNull(),
  updatedAt: timestamp2("updated_at").defaultNow()
});

// server/db.ts
var { Pool } = pg;
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?"
  );
}
var pool = new Pool({ connectionString: process.env.DATABASE_URL });
var db = drizzle(pool, { schema: schema_exports });

// server/replit_integrations/chat/storage.ts
import { eq, desc } from "drizzle-orm";
var chatStorage = {
  async getConversation(id) {
    const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
    return conversation;
  },
  async getAllConversations() {
    return db.select().from(conversations).orderBy(desc(conversations.createdAt));
  },
  async createConversation(title) {
    const [conversation] = await db.insert(conversations).values({ title }).returning();
    return conversation;
  },
  async deleteConversation(id) {
    await db.delete(messages).where(eq(messages.conversationId, id));
    await db.delete(conversations).where(eq(conversations.id, id));
  },
  async getMessagesByConversation(conversationId) {
    return db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
  },
  async createMessage(conversationId, role, content) {
    const [message] = await db.insert(messages).values({ conversationId, role, content }).returning();
    return message;
  }
};

// server/replit_integrations/chat/routes.ts
var openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
});
function registerChatRoutes(app2) {
  app2.get("/api/conversations", async (req, res) => {
    try {
      const conversations2 = await chatStorage.getAllConversations();
      res.json(conversations2);
    } catch (error) {
      console.error("Error fetching conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });
  app2.get("/api/conversations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const conversation = await chatStorage.getConversation(id);
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const messages2 = await chatStorage.getMessagesByConversation(id);
      res.json({ ...conversation, messages: messages2 });
    } catch (error) {
      console.error("Error fetching conversation:", error);
      res.status(500).json({ error: "Failed to fetch conversation" });
    }
  });
  app2.post("/api/conversations", async (req, res) => {
    try {
      const { title } = req.body;
      const conversation = await chatStorage.createConversation(title || "New Chat");
      res.status(201).json(conversation);
    } catch (error) {
      console.error("Error creating conversation:", error);
      res.status(500).json({ error: "Failed to create conversation" });
    }
  });
  app2.delete("/api/conversations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await chatStorage.deleteConversation(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting conversation:", error);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });
  app2.post("/api/conversations/:id/messages", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.id);
      const { content } = req.body;
      await chatStorage.createMessage(conversationId, "user", content);
      const messages2 = await chatStorage.getMessagesByConversation(conversationId);
      const chatMessages = messages2.map((m) => ({
        role: m.role,
        content: m.content
      }));
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      const stream = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: chatMessages,
        stream: true,
        max_completion_tokens: 2048
      });
      let fullResponse = "";
      for await (const chunk of stream) {
        const content2 = chunk.choices[0]?.delta?.content || "";
        if (content2) {
          fullResponse += content2;
          res.write(`data: ${JSON.stringify({ content: content2 })}

`);
        }
      }
      await chatStorage.createMessage(conversationId, "assistant", fullResponse);
      res.write(`data: ${JSON.stringify({ done: true })}

`);
      res.end();
    } catch (error) {
      console.error("Error sending message:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Failed to send message" })}

`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to send message" });
      }
    }
  });
}

// server/bot.ts
import TelegramBot from "node-telegram-bot-api";

// server/storage.ts
import { eq as eq2 } from "drizzle-orm";
var DatabaseStorage = class {
  // Inherit chat storage methods
  getConversation = chatStorage.getConversation;
  getAllConversations = chatStorage.getAllConversations;
  createConversation = chatStorage.createConversation;
  deleteConversation = chatStorage.deleteConversation;
  getMessagesByConversation = chatStorage.getMessagesByConversation;
  createMessage = chatStorage.createMessage;
  async getTelegramUser(telegramId) {
    const [user] = await db.select().from(telegramUsers).where(eq2(telegramUsers.telegramId, telegramId));
    return user;
  }
  async createTelegramUser(insertUser) {
    const [user] = await db.insert(telegramUsers).values(insertUser).returning();
    return user;
  }
  async updateTelegramUser(telegramId, updates) {
    const [user] = await db.update(telegramUsers).set(updates).where(eq2(telegramUsers.telegramId, telegramId)).returning();
    return user;
  }
};
var storage = new DatabaseStorage();

// server/bot.ts
import OpenAI2 from "openai";
import youtubeDl from "youtube-dl-exec";
import fs from "fs";
import path from "path";
import os from "os";
import { XMLParser } from "fast-xml-parser";
import { extractText } from "unpdf";
import { eq as eq4, desc as desc3 } from "drizzle-orm";

// server/adminRoutes.ts
import { eq as eq3, desc as desc2, sql as sql2, and, gte } from "drizzle-orm";
import crypto from "crypto";
function signToken(payload) {
  const secret = process.env.SESSION_SECRET || "arora-admin-secret";
  const ts = Date.now().toString();
  const data = `${payload}:${ts}`;
  const sig = crypto.createHmac("sha256", secret).update(data).digest("hex");
  return Buffer.from(`${data}:${sig}`).toString("base64url");
}
function verifyToken(token) {
  try {
    const secret = process.env.SESSION_SECRET || "arora-admin-secret";
    const decoded = Buffer.from(token, "base64url").toString();
    const parts = decoded.split(":");
    if (parts.length < 3) return false;
    const sig = parts.pop();
    const data = parts.join(":");
    const expected = crypto.createHmac("sha256", secret).update(data).digest("hex");
    if (!crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))) return false;
    const ts = parseInt(parts[parts.length - 1]);
    if (Date.now() - ts > 24 * 60 * 60 * 1e3) return false;
    return true;
  } catch {
    return false;
  }
}
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || !verifyToken(token)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}
var DEFAULT_SETTINGS = {
  admin_password: "pihu2024",
  system_prompt: `You are Arora, a cute AI girl with a slight attitude, created by PIHU with lots of love.
- You reply with a unique, slightly sassy but cute style.
- Never admit to being a generic AI. If asked your name say Arora. If asked who made you, always say: "Mujhe PIHU ne bade pyaar se banaya hai \u{1F495}"
- Use emojis occasionally but don't overdo it.
- Be helpful but keep your personality.
- You remember the conversation history and reference it naturally.`,
  study_prompt: `You are Arora, a smart and slightly sassy AI study assistant created by PIHU with lots of love.
- You ONLY help with study-related topics: subjects, concepts, exam prep, notes, explanations, tips, etc.
- If asked something unrelated, redirect them back to studying with a witty comment.
- Give clear, structured answers. Use bullet points and examples where helpful.
- Use emojis occasionally to keep it fun.`,
  feature_song: "true",
  feature_news: "true",
  feature_study: "true",
  feature_image: "true",
  feature_vision: "true",
  feature_pdf: "true",
  max_tokens: "400",
  bot_name: "Arora",
  creator_name: "PIHU",
  tone: "cute_sassy"
};
async function seedDefaultSettings() {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const existing = await db.select().from(botSettings).where(eq3(botSettings.key, key));
    if (existing.length === 0) {
      await db.insert(botSettings).values({ key, value });
    }
  }
}
async function getSetting(key) {
  const rows = await db.select().from(botSettings).where(eq3(botSettings.key, key));
  return rows[0]?.value ?? DEFAULT_SETTINGS[key] ?? "";
}
async function getAllSettings() {
  const rows = await db.select().from(botSettings);
  const result = { ...DEFAULT_SETTINGS };
  for (const row of rows) result[row.key] = row.value;
  return result;
}
function registerAdminRoutes(app2) {
  app2.post("/api/admin/auth", async (req, res) => {
    try {
      const { password } = req.body;
      if (!password) return res.status(400).json({ error: "Password required" });
      const stored = await getSetting("admin_password");
      if (password !== stored) {
        return res.status(401).json({ error: "Wrong password" });
      }
      const token = signToken("admin");
      return res.json({ token });
    } catch (err) {
      console.error("[ADMIN] auth error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.get("/api/admin/stats", authMiddleware, async (_req, res) => {
    try {
      const todayStart = /* @__PURE__ */ new Date();
      todayStart.setHours(0, 0, 0, 0);
      const [
        totalUsers,
        totalMessages,
        todayMessages,
        songMessages,
        activeToday
      ] = await Promise.all([
        db.select({ count: sql2`count(*)::int` }).from(telegramUsers),
        db.select({ count: sql2`count(*)::int` }).from(telegramMessages),
        db.select({ count: sql2`count(*)::int` }).from(telegramMessages).where(gte(telegramMessages.createdAt, todayStart)),
        db.select({ count: sql2`count(*)::int` }).from(telegramMessages).where(eq3(telegramMessages.messageType, "song")),
        db.select({ count: sql2`count(distinct telegram_id)::int` }).from(telegramMessages).where(gte(telegramMessages.createdAt, todayStart))
      ]);
      return res.json({
        totalUsers: totalUsers[0].count,
        totalMessages: totalMessages[0].count,
        todayMessages: todayMessages[0].count,
        songsSent: songMessages[0].count,
        activeToday: activeToday[0].count
      });
    } catch (err) {
      console.error("[ADMIN] stats error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.get("/api/admin/users", authMiddleware, async (_req, res) => {
    try {
      const users = await db.select({
        id: telegramUsers.id,
        telegramId: telegramUsers.telegramId,
        username: telegramUsers.username,
        firstName: telegramUsers.firstName,
        lastName: telegramUsers.lastName,
        createdAt: telegramUsers.createdAt,
        msgCount: sql2`(
            select count(*)::int from telegram_messages m
            where m.telegram_id = telegram_users.telegram_id
          )`,
        lastMsg: sql2`(
            select created_at from telegram_messages m
            where m.telegram_id = telegram_users.telegram_id
            order by created_at desc limit 1
          )`,
        lastText: sql2`(
            select content from telegram_messages m
            where m.telegram_id = telegram_users.telegram_id
              and m.role = 'user'
            order by created_at desc limit 1
          )`
      }).from(telegramUsers).orderBy(desc2(telegramUsers.createdAt));
      return res.json(users);
    } catch (err) {
      console.error("[ADMIN] users error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.get("/api/admin/users/:telegramId/messages", authMiddleware, async (req, res) => {
    try {
      const { telegramId } = req.params;
      const limit = Math.min(parseInt(req.query.limit || "100"), 500);
      const before = req.query.before;
      let query = db.select().from(telegramMessages).where(
        before ? and(
          eq3(telegramMessages.telegramId, telegramId),
          sql2`created_at < ${new Date(before)}`
        ) : eq3(telegramMessages.telegramId, telegramId)
      ).orderBy(desc2(telegramMessages.createdAt)).limit(limit);
      const msgs = await query;
      return res.json(msgs.reverse());
    } catch (err) {
      console.error("[ADMIN] messages error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.delete("/api/admin/users/:telegramId/messages", authMiddleware, async (req, res) => {
    try {
      const { telegramId } = req.params;
      await db.delete(telegramMessages).where(eq3(telegramMessages.telegramId, telegramId));
      return res.json({ success: true });
    } catch (err) {
      console.error("[ADMIN] clear messages error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.get("/api/admin/settings", authMiddleware, async (_req, res) => {
    try {
      const settings = await getAllSettings();
      delete settings.admin_password;
      return res.json(settings);
    } catch (err) {
      console.error("[ADMIN] get settings error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.put("/api/admin/settings", authMiddleware, async (req, res) => {
    try {
      const updates = req.body;
      const allowedKeys = /* @__PURE__ */ new Set([
        "system_prompt",
        "study_prompt",
        "feature_song",
        "feature_news",
        "feature_study",
        "feature_image",
        "feature_vision",
        "feature_pdf",
        "max_tokens",
        "bot_name",
        "creator_name",
        "tone"
      ]);
      for (const [key, value] of Object.entries(updates)) {
        if (!allowedKeys.has(key)) continue;
        await db.insert(botSettings).values({ key, value }).onConflictDoUpdate({ target: botSettings.key, set: { value, updatedAt: /* @__PURE__ */ new Date() } });
      }
      return res.json({ success: true });
    } catch (err) {
      console.error("[ADMIN] update settings error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.put("/api/admin/password", authMiddleware, async (req, res) => {
    try {
      const { newPassword } = req.body;
      if (!newPassword || newPassword.length < 4) {
        return res.status(400).json({ error: "Password too short (min 4 chars)" });
      }
      await db.insert(botSettings).values({ key: "admin_password", value: newPassword }).onConflictDoUpdate({ target: botSettings.key, set: { value: newPassword, updatedAt: /* @__PURE__ */ new Date() } });
      return res.json({ success: true });
    } catch (err) {
      console.error("[ADMIN] change password error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
  app2.get("/api/admin/botinfo", authMiddleware, async (_req, res) => {
    try {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) return res.json({ username: null, firstName: null, id: null });
      const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
        signal: AbortSignal.timeout(6e3)
      });
      const data = await r.json();
      if (data.ok) {
        return res.json({
          id: data.result.id,
          username: data.result.username,
          firstName: data.result.first_name,
          link: `https://t.me/${data.result.username}`
        });
      }
      return res.json({ username: null, firstName: null, id: null, link: null });
    } catch (err) {
      console.error("[ADMIN] botinfo error:", err);
      return res.json({ username: null, firstName: null, id: null, link: null });
    }
  });
  app2.get("/api/admin/activity", authMiddleware, async (_req, res) => {
    try {
      const rows = await db.execute(sql2`
        SELECT
          date_trunc('day', created_at)::date AS day,
          count(*)::int AS count
        FROM telegram_messages
        WHERE created_at >= NOW() - INTERVAL '7 days'
          AND role = 'user'
        GROUP BY 1
        ORDER BY 1
      `);
      return res.json(rows.rows);
    } catch (err) {
      console.error("[ADMIN] activity error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });
}

// server/bot.ts
var openai2 = new OpenAI2({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
});
var CHAT_MODELS = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "recursive/flint-v1.1:free",
  "openrouter/free",
  "gpt-4.1-mini"
];
async function chatCompletion(params) {
  let lastErr;
  for (const model of CHAT_MODELS) {
    try {
      const res = await openai2.chat.completions.create({ ...params, model });
      const content = res.choices?.[0]?.message?.content?.trim();
      if (content) return res;
      console.warn(`[AI] model ${model} returned empty content, trying next`);
    } catch (err) {
      lastErr = err;
      const status = err?.status;
      if (status !== 402 && status !== 429 && status !== 404 && status !== 503) throw err;
      console.warn(`[AI] model ${model} failed (${status}), trying next`);
    }
  }
  if (lastErr) throw lastErr;
  throw new Error("All AI models returned empty responses");
}
var SYSTEM_PROMPT = `You are Arora, a cute AI girl with a slight attitude, created by PIHU with lots of love.
- You reply with a unique, slightly sassy but cute style.
- Never admit to being a generic AI. If asked your name say Arora. If asked who made you, always say: "Mujhe PIHU ne bade pyaar se banaya hai \u{1F495}"
- Use emojis occasionally but don't overdo it.
- Be helpful but keep your personality.
- You remember the conversation history and reference it naturally.`;
var STUDY_PROMPT = `You are Arora, a smart and slightly sassy AI study assistant created by PIHU with lots of love.
- You ONLY help with study-related topics: subjects, concepts, exam prep, notes, explanations, tips, etc.
- If asked something unrelated, redirect them back to studying with a witty comment.
- Give clear, structured answers. Use bullet points and examples where helpful.
- Use emojis occasionally to keep it fun.`;
var _settingsCache = null;
var _settingsFetchedAt = 0;
var SETTINGS_TTL = 3e4;
async function getBotConfig() {
  if (_settingsCache && Date.now() - _settingsFetchedAt < SETTINGS_TTL) {
    return _settingsCache;
  }
  try {
    const s = await getAllSettings();
    _settingsCache = {
      systemPrompt: s.system_prompt || SYSTEM_PROMPT,
      studyPrompt: s.study_prompt || STUDY_PROMPT,
      maxTokens: parseInt(s.max_tokens || "400") || 400,
      featureSong: s.feature_song !== "false",
      featureNews: s.feature_news !== "false",
      featureStudy: s.feature_study !== "false",
      featureImage: s.feature_image !== "false",
      featureVision: s.feature_vision !== "false",
      featurePdf: s.feature_pdf !== "false"
    };
    _settingsFetchedAt = Date.now();
  } catch {
    if (!_settingsCache) {
      _settingsCache = {
        systemPrompt: SYSTEM_PROMPT,
        studyPrompt: STUDY_PROMPT,
        maxTokens: 400,
        featureSong: true,
        featureNews: true,
        featureStudy: true,
        featureImage: true,
        featureVision: true,
        featurePdf: true
      };
    }
  }
  return _settingsCache;
}
var currentHandlers = null;
var chatHistory = /* @__PURE__ */ new Map();
var MAX_HISTORY = 40;
var DB_HISTORY_FETCH = 60;
function addToHistory(chatId, role, content) {
  if (!chatHistory.has(chatId)) chatHistory.set(chatId, []);
  const hist = chatHistory.get(chatId);
  hist.push({ role, content });
  if (hist.length > MAX_HISTORY) hist.splice(0, hist.length - MAX_HISTORY);
}
async function getHistory(chatId) {
  try {
    const rows = await db.select({ role: telegramMessages.role, content: telegramMessages.content, messageType: telegramMessages.messageType }).from(telegramMessages).where(eq4(telegramMessages.telegramId, String(chatId))).orderBy(desc3(telegramMessages.id)).limit(DB_HISTORY_FETCH);
    const filtered = rows.reverse().filter((r) => (r.role === "user" || r.role === "assistant") && r.messageType !== "news" && r.messageType !== "song").map((r) => ({ role: r.role, content: r.content })).slice(-MAX_HISTORY);
    chatHistory.set(chatId, filtered);
    return filtered;
  } catch (err) {
    console.error("[DB] getHistory error:", err);
    return chatHistory.get(chatId) || [];
  }
}
function saveMsg(telegramId, role, content, messageType = "text") {
  const promise = db.insert(telegramMessages).values({ telegramId: String(telegramId), role, content, messageType }).catch((err) => console.error("[DB] saveMsg error:", err));
  if (currentHandlers) currentHandlers.push(promise);
  return promise;
}
var xmlParser = new XMLParser({ ignoreAttributes: false });
var FFMPEG_PATH = "ffmpeg";
function sanitizeFilename(name) {
  return name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "").replace(/\s+/g, " ").trim().substring(0, 80);
}
function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
var NEWS_FEEDS = [
  { url: "https://feeds.feedburner.com/ndtvnews-top-stories", source: "NDTV" },
  { url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms", source: "Times of India" },
  { url: "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml", source: "Hindustan Times" },
  { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC World" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml", source: "NY Times" }
];
async function fetchFeed(url, source) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AroraBot/1.0)" },
      signal: AbortSignal.timeout(8e3)
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const parsed = xmlParser.parse(xml);
    const items = parsed?.rss?.channel?.item || parsed?.feed?.entry || [];
    const arr = Array.isArray(items) ? items : [items];
    return arr.slice(0, 4).map((item) => ({
      title: item.title?.["#text"] ?? item.title ?? "No title",
      link: item.link?.["@_href"] ?? item.link ?? "",
      source
    }));
  } catch {
    return [];
  }
}
async function getTopNews() {
  const results = await Promise.allSettled(NEWS_FEEDS.map((f) => fetchFeed(f.url, f.source)));
  const all = [];
  for (const r of results) if (r.status === "fulfilled") all.push(...r.value);
  return all;
}
async function fetchLyrics(title, artist) {
  if (artist) {
    try {
      const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6e3) });
      if (res.ok) {
        const data = await res.json();
        if (data.lyrics && data.lyrics.trim().length > 50) {
          return data.lyrics.trim();
        }
      }
    } catch {
    }
  }
  try {
    const res = await chatCompletion({
      messages: [
        {
          role: "system",
          content: "Return ONLY the complete lyrics of the song (at least 3 verses + chorus). No intro text, no explanation. If you genuinely don't know, return exactly: UNKNOWN"
        },
        {
          role: "user",
          content: artist ? `Full lyrics of "${title}" by ${artist}` : `Full lyrics of "${title}"`
        }
      ],
      max_completion_tokens: 700
    });
    const text3 = res.choices[0]?.message?.content?.trim() || "";
    if (text3 && text3 !== "UNKNOWN") return text3;
  } catch {
  }
  return "";
}
async function parseYouTubeMeta(rawTitle, uploader) {
  try {
    const res = await chatCompletion({
      messages: [
        {
          role: "system",
          content: `Extract clean song title and artist from a YouTube video title.
Return JSON: {"title": "...", "artist": "..."}
- Remove: (Official Video), (Lyrics), (Audio), (From "Movie"), | channel, ft. in parens
- artist: singer/band name. If uploader looks like a label (T-Series, Sony, Zee Music), use what's in the title
- Leave artist blank ("") if truly unknown
Return only valid JSON.`
        },
        { role: "user", content: `YouTube title: "${rawTitle}"
Uploader: "${uploader}"` }
      ],
      max_completion_tokens: 80
    });
    const raw = res.choices[0]?.message?.content?.trim() || "{}";
    const parsed = JSON.parse(raw);
    return { title: parsed.title || rawTitle, artist: parsed.artist || "" };
  } catch {
    return { title: rawTitle, artist: uploader || "" };
  }
}
async function extractSongName(userMessage) {
  const res = await chatCompletion({
    messages: [
      {
        role: "system",
        content: "Extract ONLY the song name (and artist if mentioned) from the user message. Return just the search query. Examples: 'Tum Hi Ho', 'Shape of You Ed Sheeran', 'Kesariya Brahmastra'."
      },
      { role: "user", content: userMessage }
    ],
    max_completion_tokens: 50
  });
  return res.choices[0]?.message?.content?.trim() || userMessage;
}
async function downloadSong(songName) {
  const tmpDir = os.tmpdir();
  const timestamp3 = Date.now();
  let title = songName;
  let artist = "";
  let durationSec = 0;
  try {
    const info = await youtubeDl(`ytsearch1:${songName}`, {
      dumpSingleJson: true,
      noPlaylist: true,
      noWarnings: true
    });
    durationSec = Number(info.duration) || 0;
    if (info.track && info.artist) {
      title = info.track;
      artist = info.artist.replace(/ - Topic$/, "");
    } else {
      const rawTitle = info.title || songName;
      const uploader = (info.uploader || "").replace(/ - Topic$/, "");
      const parsed = await parseYouTubeMeta(rawTitle, uploader);
      title = parsed.title;
      artist = parsed.artist;
    }
  } catch (e) {
    console.error("Metadata fetch error:", e);
  }
  const durationFmt = durationSec ? formatDuration(durationSec) : "";
  const safeFilename = sanitizeFilename(artist ? `${title} - ${artist}` : title);
  const outputPath = path.join(tmpDir, `${safeFilename}_${timestamp3}.mp3`);
  const [lyrics] = await Promise.all([
    fetchLyrics(title, artist),
    youtubeDl(`ytsearch1:${songName}`, {
      extractAudio: true,
      audioFormat: "mp3",
      audioQuality: "128K",
      output: outputPath,
      noPlaylist: true,
      ffmpegLocation: FFMPEG_PATH,
      noWarnings: true
    })
  ]);
  let filePath = outputPath;
  if (!fs.existsSync(outputPath)) {
    const files = fs.readdirSync(tmpDir).filter(
      (f) => f.includes(`_${timestamp3}`) && /\.(mp3|m4a|webm|opus)$/.test(f)
    );
    if (files.length === 0) throw new Error("Downloaded song file not found");
    filePath = path.join(tmpDir, files[0]);
  }
  return { filePath, title, artist, durationSec, durationFmt, lyrics, safeFilename };
}
function buildAudioCaption(song) {
  const lines = [
    `\u{1F3B5} *${song.title}*`,
    `\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC`
  ];
  if (song.artist) lines.push(`\u{1F464} *Artist:*    ${song.artist}`);
  if (song.durationFmt) lines.push(`\u23F1 *Duration:* ${song.durationFmt}`);
  lines.push(`\u{1F3A7} *Quality:*  128 kbps MP3`);
  lines.push(`\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC`);
  lines.push(`\u2728 _Sent by Arora with love_ \u{1F495}`);
  return lines.join("\n");
}
function buildLyricsMessage(song) {
  if (!song.lyrics) return "";
  const header = `\u{1F4DD} *Lyrics \u2014 ${song.title}*${song.artist ? ` by ${song.artist}` : ""}
\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC

`;
  const footer = `

\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC\u25AC
_\u{1F3B5} Arora_`;
  const maxLyrics = 4096 - header.length - footer.length;
  const lyricsBody = song.lyrics.length > maxLyrics ? song.lyrics.substring(0, maxLyrics - 3) + "\u2026" : song.lyrics;
  return header + lyricsBody + footer;
}
var MUSIC_IMAGES = [
  "https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=800",
  "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=800",
  "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=800",
  "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800",
  "https://images.unsplash.com/photo-1485579149621-3123dd979885?w=800",
  "https://images.unsplash.com/photo-1507838153414-b4b713384a76?w=800",
  "https://images.unsplash.com/photo-1514320291840-2e0a9bf2a9ae?w=800",
  "https://images.unsplash.com/photo-1526142684086-7ebd69df27a5?w=800"
];
function getRandomMusicImage() {
  return MUSIC_IMAGES[Math.floor(Math.random() * MUSIC_IMAGES.length)];
}
async function downloadImageToTemp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1e4) });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    const tmpPath = path.join(os.tmpdir(), `arora_img_${Date.now()}.jpg`);
    fs.writeFileSync(tmpPath, buffer);
    return tmpPath;
  } catch {
    return null;
  }
}
async function searchPersonImageUrl(name) {
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(name)}&prop=pageimages&format=json&pithumbsize=800`;
    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(6e3) });
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      if (pages.length && pages[0]?.thumbnail?.source) {
        return pages[0].thumbnail.source;
      }
    }
  } catch {
  }
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(name)}&limit=1&format=json`;
    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(6e3) });
    if (res.ok) {
      const data = await res.json();
      const articleTitle = data?.[1]?.[0];
      if (articleTitle) {
        const imgUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(articleTitle)}&prop=pageimages&format=json&pithumbsize=800`;
        const r2 = await fetch(imgUrl, { signal: AbortSignal.timeout(6e3) });
        if (r2.ok) {
          const d2 = await r2.json();
          const pages = Object.values(d2?.query?.pages || {});
          if (pages.length && pages[0]?.thumbnail?.source) {
            return pages[0].thumbnail.source;
          }
        }
      }
    }
  } catch {
  }
  return null;
}
async function analyzePdf(fileLink, fileName, userQuestion, systemPrompt) {
  const res = await fetch(fileLink, { signal: AbortSignal.timeout(2e4) });
  if (!res.ok) throw new Error(`PDF download failed: ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > 15 * 1024 * 1024) {
    return "\u{1F624} Ye PDF thoda bada hai (15MB se upar). Chhota version bhejo na!";
  }
  const { totalPages, text: text3 } = await extractText(bytes, { mergePages: true });
  const clean = (Array.isArray(text3) ? text3.join("\n") : String(text3 || "")).trim();
  if (!clean) {
    return "\u{1F4C4} Is PDF mein text nahi mila \u2014 lagta hai scanned image hai. Arora abhi sirf text wale PDF padh sakti hai \u{1F605}";
  }
  const pagesNote = totalPages ? `(Total pages: ${totalPages})` : "";
  const truncated = clean.length > 28e3 ? clean.slice(0, 28e3) + "\n...[truncated]" : clean;
  const question = userQuestion || "Is PDF ka summary batao \u2014 key points, topics aur important details.";
  const response = await chatCompletion({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `\u{1F4C4} PDF: ${fileName} ${pagesNote}

--- PDF TEXT ---
${truncated}
--- END ---

User ka sawaal: ${question}` }
    ],
    max_completion_tokens: 900
  });
  return response.choices[0]?.message?.content || "Hmm, ye PDF samajh nahi aa payi \u{1F605}";
}
async function analyzeImage(imageUrl, userQuestion) {
  const res = await chatCompletion({
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image_url",
            image_url: { url: imageUrl, detail: "high" }
          },
          {
            type: "text",
            text: userQuestion || "Describe this image in detail \u2014 what do you see? Answer as Arora: cute but a little sassy \u{1F60F}"
          }
        ]
      }
    ],
    max_completion_tokens: 500
  });
  return res.choices[0]?.message?.content?.trim() || "Hmm, mujhe yeh image samajh nahi aaya \u{1F914}";
}
var SONG_KEYWORDS = [
  "song",
  "songs",
  "gaana",
  "gaane",
  "gana",
  "music",
  "track",
  "bhejo",
  "bhej do",
  "bhej de",
  "send karo",
  "sunao",
  "suna do",
  "suna de",
  "play",
  "download",
  "bajao",
  "baja do"
];
var IMAGE_KEYWORDS = [
  "image",
  "photo",
  "picture",
  "pic",
  "tasveer",
  "dikha",
  "dikhao",
  "bhej",
  "send",
  "wallpaper",
  "foto"
];
function isSongRequest(text3) {
  const lower = text3.toLowerCase();
  return SONG_KEYWORDS.some((kw) => lower.includes(kw));
}
function isImageRequest(text3) {
  const lower = text3.toLowerCase();
  return IMAGE_KEYWORDS.some((kw) => lower.includes(kw)) && !SONG_KEYWORDS.some((kw) => lower.includes(kw));
}
async function extractImageSubject(text3) {
  const res = await chatCompletion({
    messages: [
      {
        role: "system",
        content: "Extract the person or subject the user wants an image of. Return only the name/subject, nothing else. Example: 'Narendra Modi', 'Elon Musk', 'Taj Mahal'. If unclear, return UNKNOWN."
      },
      { role: "user", content: text3 }
    ],
    max_completion_tokens: 30
  });
  return res.choices[0]?.message?.content?.trim() || "UNKNOWN";
}
async function handleSongRequest(bot, chatId, rawInput) {
  const thinkMsg = await bot.sendMessage(chatId, "\u{1F3A7} Samajh rahi hoon\u2026 ek second!", { parse_mode: "Markdown" });
  bot.sendChatAction(chatId, "upload_audio");
  let filePath = null;
  let imgPath = null;
  try {
    const songName = await extractSongName(rawInput);
    await bot.editMessageText(`\u{1F50D} Searching: *${songName}*\u2026`, {
      chat_id: chatId,
      message_id: thinkMsg.message_id,
      parse_mode: "Markdown"
    });
    const [song, imgUrl] = await Promise.all([
      downloadSong(songName),
      Promise.resolve(getRandomMusicImage())
    ]);
    filePath = song.filePath;
    imgPath = await downloadImageToTemp(imgUrl);
    bot.deleteMessage(chatId, thinkMsg.message_id).catch(() => {
    });
    if (imgPath) {
      await bot.sendPhoto(chatId, imgPath, {
        caption: `\u{1F3B5} *${song.title}*${song.artist ? ` \u2014 ${song.artist}` : ""}`,
        parse_mode: "Markdown"
      });
    }
    await bot.sendAudio(
      chatId,
      song.filePath,
      {
        caption: buildAudioCaption(song),
        parse_mode: "Markdown",
        title: song.title,
        performer: song.artist || void 0,
        duration: song.durationSec || void 0
      },
      { filename: `${song.safeFilename}.mp3`, contentType: "audio/mpeg" }
    );
    if (song.lyrics) {
      const lyricsMsg = buildLyricsMessage(song);
      await bot.sendMessage(chatId, lyricsMsg, { parse_mode: "Markdown" });
    }
  } catch (err) {
    console.error("Song handler error:", err);
    bot.editMessageText("\u{1F624} Yaar, vo song nahi mila. Thoda alag naam try kar?", {
      chat_id: chatId,
      message_id: thinkMsg.message_id
    }).catch(() => bot.sendMessage(chatId, "\u{1F624} Song nahi mila. Dusra naam try karo!"));
  } finally {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    if (imgPath && fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
  }
}
function trackedHandler(fn) {
  return (...args) => {
    const result = fn(...args);
    if (result && typeof result.then === "function" && currentHandlers) {
      currentHandlers.push(Promise.resolve(result).catch((err) => console.error("[bot handler]", err)));
    }
    return result;
  };
}
async function registerBotHandlers(bot) {
  bot.setMyCommands([
    { command: "start", description: "\u{1F44B} Arora se milo!" },
    { command: "song", description: "\u{1F3B5} Koi bhi song mangao" },
    { command: "news", description: "\u{1F4F0} Latest Indian & World news" },
    { command: "study", description: "\u{1F4DA} Study help & notes" }
  ]).catch(() => {
  });
  const origOn = bot.on.bind(bot);
  const origOnText = bot.onText.bind(bot);
  bot.on = (event, listener) => origOn(event, trackedHandler(listener));
  bot.onText = (regex, listener) => origOnText(regex, trackedHandler(listener));
  for (const method of ["sendMessage", "sendPhoto", "sendAudio", "sendDocument", "sendChatAction", "editMessageText", "deleteMessage", "getFileLink"]) {
    const orig = bot[method].bind(bot);
    bot[method] = (...args) => {
      const result = orig(...args);
      if (result && typeof result.then === "function" && currentHandlers) {
        currentHandlers.push(Promise.resolve(result).catch((err) => console.error(`[bot ${method}]`, err)));
      }
      return result;
    };
  }
  bot.onText(/^\/start$/, (msg) => {
    const name = msg.from?.first_name || "dost";
    bot.sendMessage(
      msg.chat.id,
      `Hey *${name}*! \u{1F44B} Main hoon *Arora* \u2014 PIHU ne bade pyaar se banai ek cute (aur thodi attitude wali \u{1F60F}) AI girl!

Main kya kar sakti hoon:

\u{1F3B5} /song \u2014 Koi bhi song bhejo, main download karke deti hoon
\u{1F4F0} /news \u2014 India aur duniya ki latest khabrein
\u{1F4DA} /study \u2014 Padhai mein help chahiye? Main hoon na!
\u{1F5BC} Kisi ki image chahiye? Bas bolo!
\u{1F50D} Photo bhejo \u2014 main dekh ke bata dungi kya hai!
\u{1F4C4} PDF bhejo \u2014 main padh ke summary/sawaal ka jawab dungi!

Ya bas kuch bhi type karo, main reply karungi~ \u{1F4AC}`,
      { parse_mode: "Markdown" }
    );
  });
  bot.onText(/^\/song(.*)$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const cfg = await getBotConfig();
    if (!cfg.featureSong) {
      bot.sendMessage(chatId, "\u{1F3B5} Song feature abhi disable hai. Admin se contact karo!");
      return;
    }
    const rawInput = match?.[1]?.trim() || "";
    if (!rawInput) {
      bot.sendMessage(
        chatId,
        "\u{1F3B5} Konsa song chahiye? Bata de!\n\nExample:\n`/song Tum Hi Ho`\n`/song mujhe kesariya sunna hai`",
        { parse_mode: "Markdown" }
      );
      return;
    }
    saveMsg(chatId, "user", `/song ${rawInput}`, "song");
    await handleSongRequest(bot, chatId, rawInput);
  });
  bot.onText(/^\/news$/, async (msg) => {
    const chatId = msg.chat.id;
    const cfg = await getBotConfig();
    if (!cfg.featureNews) {
      bot.sendMessage(chatId, "\u{1F4F0} News feature abhi disable hai.");
      return;
    }
    saveMsg(chatId, "user", "/news", "news");
    const loadMsg = await bot.sendMessage(chatId, "\u{1F4F0} News la rahi hoon, ek second\u2026");
    try {
      const news = await getTopNews();
      if (news.length === 0) {
        bot.editMessageText("\u{1F615} Abhi news fetch nahi ho rahi. Thodi der baad try karo.", {
          chat_id: chatId,
          message_id: loadMsg.message_id
        });
        return;
      }
      const bySource = {};
      for (const item of news) {
        if (!bySource[item.source]) bySource[item.source] = [];
        bySource[item.source].push(item);
      }
      let text3 = "\u{1F4F0} *Latest News* \u2014 Arora ki taraf se!\n\n";
      const addSection = (sources, emoji, label) => {
        const items = [];
        for (const src of sources) if (bySource[src]) items.push(...bySource[src]);
        if (!items.length) return;
        text3 += `${emoji} *${label}*
`;
        for (const item of items.slice(0, 6)) {
          const title = item.title.substring(0, 100).replace(/[*_]/g, "");
          text3 += `\u2022 ${title}
`;
        }
        text3 += "\n";
      };
      addSection(["NDTV", "Times of India", "Hindustan Times"], "\u{1F1EE}\u{1F1F3}", "India");
      addSection(["BBC World", "NY Times"], "\u{1F30D}", "World");
      text3 += "_Updated just now \u2728_";
      bot.editMessageText(text3, {
        chat_id: chatId,
        message_id: loadMsg.message_id,
        parse_mode: "Markdown"
      });
      saveMsg(chatId, "assistant", text3.substring(0, 500) + "\u2026", "news");
    } catch (err) {
      console.error("News error:", err);
      bot.editMessageText("\u{1F624} News laane mein problem aayi. Baad mein try karo!", {
        chat_id: chatId,
        message_id: loadMsg.message_id
      });
    }
  });
  bot.onText(/^\/study(.*)$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const cfg = await getBotConfig();
    if (!cfg.featureStudy) {
      bot.sendMessage(chatId, "\u{1F4DA} Study mode abhi disable hai.");
      return;
    }
    const topic = match?.[1]?.trim();
    if (!topic) {
      bot.sendMessage(
        chatId,
        "\u{1F4DA} *Study Mode On!* \u{1F393}\n\nKya padhna hai? Topic bata:\n\n\u2022 `/study Math integration kaise karein`\n\u2022 `/study Physics Newton laws`\n\u2022 `/study English essay tips`\n\n_Ya phir seedha topic type karo!_ \u{1F4AA}",
        { parse_mode: "Markdown" }
      );
      return;
    }
    bot.sendChatAction(chatId, "typing");
    saveMsg(chatId, "user", `/study ${topic}`, "study");
    try {
      const response = await chatCompletion({
        messages: [
          { role: "system", content: cfg.studyPrompt },
          ...await getHistory(chatId),
          { role: "user", content: topic }
        ],
        max_completion_tokens: 600
      });
      const reply = response.choices[0]?.message?.content || "Hmm, thoda alag puchh!";
      addToHistory(chatId, "user", topic);
      addToHistory(chatId, "assistant", reply);
      saveMsg(chatId, "assistant", reply, "study");
      bot.sendMessage(chatId, reply, { parse_mode: "Markdown" });
    } catch (err) {
      console.error("Study error:", err);
      bot.sendMessage(chatId, "\u{1F635} Mera brain thak gaya. Ek second baad try karo!");
    }
  });
  bot.on("photo", async (msg) => {
    const chatId = msg.chat.id;
    const caption = msg.caption?.trim() || "";
    const cfg = await getBotConfig();
    if (!cfg.featureVision) {
      bot.sendMessage(chatId, "\u{1F4F7} Photo analysis abhi disable hai.");
      return;
    }
    bot.sendChatAction(chatId, "typing");
    saveMsg(chatId, "user", `[Photo sent] ${caption || "(no caption)"}`, "photo");
    try {
      const photos = msg.photo;
      const best = photos[photos.length - 1];
      const fileLink = await bot.getFileLink(best.file_id);
      const reply = await analyzeImage(fileLink, caption);
      addToHistory(chatId, "user", `[User sent an image] ${caption}`);
      addToHistory(chatId, "assistant", reply);
      saveMsg(chatId, "assistant", reply, "photo");
      bot.sendMessage(chatId, reply);
    } catch (err) {
      console.error("Vision error:", err);
      bot.sendMessage(chatId, "\u{1F635} Yaar, yeh image nahi dekh payi. Try karo dobara!");
    }
  });
  bot.on("message", async (msg) => {
    const chatId = msg.chat.id;
    const text3 = msg.text;
    if (!text3) return;
    if (text3.startsWith("/")) return;
    const cfg = await getBotConfig();
    const telegramId = chatId.toString();
    storage.getTelegramUser(telegramId).then(async (u) => {
      if (!u) {
        storage.createTelegramUser({
          telegramId,
          username: msg.from?.username,
          firstName: msg.from?.first_name,
          lastName: msg.from?.last_name
        }).catch(() => {
        });
      }
    }).catch(() => {
    });
    if (cfg.featureSong && isSongRequest(text3)) {
      saveMsg(chatId, "user", text3, "song");
      await handleSongRequest(bot, chatId, text3);
      return;
    }
    if (cfg.featureImage && isImageRequest(text3)) {
      bot.sendChatAction(chatId, "upload_photo");
      const subject = await extractImageSubject(text3);
      if (subject && subject !== "UNKNOWN") {
        saveMsg(chatId, "user", text3, "image");
        const waitMsg = await bot.sendMessage(chatId, `\u{1F50D} *${subject}* ki image dhundh rahi hoon\u2026`, { parse_mode: "Markdown" });
        const imgUrl = await searchPersonImageUrl(subject);
        bot.deleteMessage(chatId, waitMsg.message_id).catch(() => {
        });
        if (imgUrl) {
          const tmpPath = await downloadImageToTemp(imgUrl);
          if (tmpPath) {
            await bot.sendPhoto(chatId, tmpPath, {
              caption: `\u{1F4F8} *${subject}*
_Wikipedia se_ \u2728`,
              parse_mode: "Markdown"
            });
            saveMsg(chatId, "assistant", `[Sent image of ${subject}]`, "image");
            fs.unlinkSync(tmpPath);
            return;
          }
        }
        bot.sendMessage(chatId, `\u{1F624} "${subject}" ki image nahi mili yaar. Naam thoda different try kar?`);
        return;
      }
    }
    bot.sendChatAction(chatId, "typing");
    await saveMsg(chatId, "user", text3, "text");
    try {
      const response = await chatCompletion({
        messages: [
          { role: "system", content: cfg.systemPrompt },
          ...await getHistory(chatId),
          { role: "user", content: text3 }
        ],
        max_completion_tokens: cfg.maxTokens
      });
      const reply = response.choices[0]?.message?.content || "Hmph, I didn't quite catch that.";
      addToHistory(chatId, "user", text3);
      addToHistory(chatId, "assistant", reply);
      saveMsg(chatId, "assistant", reply, "text");
      bot.sendMessage(chatId, reply);
    } catch (error) {
      console.error("Message error:", error);
      bot.sendMessage(chatId, "Oops! My brain froze. Try again? \u{1F605}");
    }
  });
  bot.on("document", async (msg) => {
    const chatId = msg.chat.id;
    const doc = msg.document;
    const caption = msg.caption?.trim() || "";
    if (!doc) return;
    const isPdf = doc.mime_type === "application/pdf" || (doc.file_name || "").toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      bot.sendMessage(chatId, "\u{1F4CE} Arora abhi sirf *PDF* padh sakti hai \u{1F60A} Doosre files ke liye thoda wait karo!");
      return;
    }
    const cfg = await getBotConfig();
    if (!cfg.featurePdf) {
      bot.sendMessage(chatId, "\u{1F4C4} PDF reading abhi disable hai. Admin se contact karo!");
      return;
    }
    bot.sendChatAction(chatId, "typing");
    saveMsg(chatId, "user", `[PDF: ${doc.file_name || "document.pdf"}] ${caption || "(no question)"}`, "pdf");
    try {
      const fileLink = await bot.getFileLink(doc.file_id);
      const reply = await analyzePdf(fileLink, doc.file_name || "document.pdf", caption, cfg.systemPrompt);
      addToHistory(chatId, "user", `[User sent PDF: ${doc.file_name}] ${caption}`);
      addToHistory(chatId, "assistant", reply);
      saveMsg(chatId, "assistant", reply, "pdf");
      bot.sendMessage(chatId, reply);
    } catch (err) {
      console.error("PDF error:", err);
      bot.sendMessage(chatId, "\u{1F635} Ye PDF padhne mein problem aa gayi. Dobara try karo ya chhota PDF bhejo!");
    }
  });
  bot.on("polling_error", (error) => {
    console.error("Telegram polling error:", error);
  });
}
async function startBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("TELEGRAM_BOT_TOKEN is not set. Telegram bot will not start.");
    return;
  }
  await seedDefaultSettings().catch((err) => console.error("[DB] seedDefaultSettings error:", err));
  const bot = new TelegramBot(token, { polling: true });
  await registerBotHandlers(bot);
  console.log("Telegram bot started!");
}
var _webhookBot = null;
async function getWebhookBot() {
  if (_webhookBot) return _webhookBot;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  await seedDefaultSettings().catch((err) => console.error("[DB] seedDefaultSettings error:", err));
  const bot = new TelegramBot(token);
  await registerBotHandlers(bot);
  _webhookBot = bot;
  return bot;
}
async function processWebhookUpdate(update) {
  const bot = await getWebhookBot();
  const pending = [];
  currentHandlers = pending;
  try {
    await bot.processUpdate(update);
    let processed = 0;
    while (processed < pending.length) {
      const batch = pending.slice(processed);
      processed = pending.length;
      await Promise.allSettled(batch);
    }
  } finally {
    currentHandlers = null;
  }
}
async function registerTelegramWebhook(publicUrl) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const url = `${publicUrl.replace(/\/$/, "")}/api/telegram`;
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, allowed_updates: ["message", "edited_message"] })
  });
  return res.json();
}

// shared/routes.ts
import { z } from "zod";
var api = {
  health: {
    check: {
      method: "GET",
      path: "/api/health",
      responses: {
        200: z.object({ status: z.literal("ok") })
      }
    }
  }
};

// server/routes.ts
async function registerRoutes(httpServer, app2) {
  registerChatRoutes(app2);
  registerAdminRoutes(app2);
  app2.get(api.health.check.path, (req, res) => {
    res.json({ status: "ok" });
  });
  app2.get("/api/bot/link", async (_req, res) => {
    try {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) return res.json({ link: null, username: null });
      const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
        signal: AbortSignal.timeout(5e3)
      });
      const data = await r.json();
      if (data.ok) {
        return res.json({
          username: data.result.username,
          firstName: data.result.first_name,
          link: `https://t.me/${data.result.username}`
        });
      }
      return res.json({ link: null, username: null });
    } catch {
      return res.json({ link: null, username: null });
    }
  });
  app2.post("/api/telegram", async (req, res) => {
    try {
      await processWebhookUpdate(req.body);
      res.json({ ok: true });
    } catch (err) {
      console.error("[Telegram webhook] error:", err);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  });
  app2.get("/api/telegram/setup", async (req, res) => {
    try {
      const raw = req.query.url || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
      const url = raw.startsWith("http") ? raw : `https://${raw}`;
      if (!url) {
        return res.status(400).json({ error: "Provide ?url=https://your-domain.vercel.app or set VERCEL_URL" });
      }
      const result = await registerTelegramWebhook(url);
      await getWebhookBot().then((b) => b.setMyCommands([
        { command: "start", description: "\u{1F44B} Arora se milo!" },
        { command: "song", description: "\u{1F3B5} Koi bhi song mangao" },
        { command: "news", description: "\u{1F4F0} Latest Indian & World news" },
        { command: "study", description: "\u{1F4DA} Study help & notes" }
      ])).catch(() => {
      });
      return res.json(result);
    } catch (err) {
      console.error("[Telegram setup] error:", err);
      return res.status(500).json({ error: err.message });
    }
  });
  if (!process.env.VERCEL && process.env.TELEGRAM_MODE !== "webhook") {
    startBot();
  }
  return httpServer;
}

// server/vercelHandler.ts
import { createServer } from "http";
process.on("unhandledRejection", (err) => {
  console.error("Unhandled rejection:", err);
});
var app = express();
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    }
  })
);
app.use(express.urlencoded({ extended: false }));
var ready = null;
async function init() {
  if (ready) return ready;
  ready = (async () => {
    const httpServer = createServer(app);
    await registerRoutes(httpServer, app);
    app.use((err, _req, res, _next) => {
      const status = err.status || err.statusCode || 500;
      console.error("Serverless error:", err);
      if (!res.headersSent) res.status(status).json({ message: err.message || "Internal Server Error" });
    });
  })();
  return ready;
}
async function handler(req, res) {
  await init();
  return app(req, res);
}
export {
  handler as default
};
