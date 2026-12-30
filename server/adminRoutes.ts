/**
 * adminRoutes.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * All /api/admin/* endpoints for the premium admin panel.
 * Protected by HMAC-based Bearer token auth.
 */

import type { Express, Request, Response, NextFunction } from "express";
import { db } from "./db";
import { telegramUsers, telegramMessages, botSettings } from "@shared/schema";
import { eq, desc, sql, and, gte } from "drizzle-orm";
import crypto from "crypto";

// ─── Auth helpers ─────────────────────────────────────────────────────────────

function signToken(payload: string): string {
  const secret = process.env.SESSION_SECRET || "arora-admin-secret";
  const ts     = Date.now().toString();
  const data   = `${payload}:${ts}`;
  const sig    = crypto.createHmac("sha256", secret).update(data).digest("hex");
  return Buffer.from(`${data}:${sig}`).toString("base64url");
}

function verifyToken(token: string): boolean {
  try {
    const secret  = process.env.SESSION_SECRET || "arora-admin-secret";
    const decoded = Buffer.from(token, "base64url").toString();
    const parts   = decoded.split(":");
    if (parts.length < 3) return false;
    const sig  = parts.pop()!;
    const data = parts.join(":");
    const expected = crypto.createHmac("sha256", secret).update(data).digest("hex");
    if (!crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))) return false;
    // Token valid for 24 hours
    const ts = parseInt(parts[parts.length - 1]);
    if (Date.now() - ts > 24 * 60 * 60 * 1000) return false;
    return true;
  } catch { return false; }
}

function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const auth  = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || !verifyToken(token)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

// ─── Default settings seed ────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: Record<string, string> = {
  admin_password: "pihu2024",
  system_prompt:
    `You are Arora, a cute AI girl with a slight attitude, created by PIHU with lots of love.\n- You reply with a unique, slightly sassy but cute style.\n- Never admit to being a generic AI. If asked your name say Arora. If asked who made you, always say: "Mujhe PIHU ne bade pyaar se banaya hai 💕"\n- Use emojis occasionally but don't overdo it.\n- Be helpful but keep your personality.\n- You remember the conversation history and reference it naturally.`,
  study_prompt:
    `You are Arora, a smart and slightly sassy AI study assistant created by PIHU with lots of love.\n- You ONLY help with study-related topics: subjects, concepts, exam prep, notes, explanations, tips, etc.\n- If asked something unrelated, redirect them back to studying with a witty comment.\n- Give clear, structured answers. Use bullet points and examples where helpful.\n- Use emojis occasionally to keep it fun.`,
  feature_song:    "true",
  feature_news:    "true",
  feature_study:   "true",
  feature_image:   "true",
  feature_vision:  "true",
  feature_pdf:     "true",
  max_tokens:      "400",
  bot_name:        "Arora",
  creator_name:    "PIHU",
  tone:            "cute_sassy",
};

export async function seedDefaultSettings() {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const existing = await db.select().from(botSettings).where(eq(botSettings.key, key));
    if (existing.length === 0) {
      await db.insert(botSettings).values({ key, value });
    }
  }
}

export async function getSetting(key: string): Promise<string> {
  const rows = await db.select().from(botSettings).where(eq(botSettings.key, key));
  return rows[0]?.value ?? DEFAULT_SETTINGS[key] ?? "";
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await db.select().from(botSettings);
  const result: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const row of rows) result[row.key] = row.value;
  return result;
}

// ─── Route registration ───────────────────────────────────────────────────────

export function registerAdminRoutes(app: Express) {

  // ── POST /api/admin/auth ─────────────────────────────────────────────────
  app.post("/api/admin/auth", async (req, res) => {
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

  // ── GET /api/admin/stats ─────────────────────────────────────────────────
  app.get("/api/admin/stats", authMiddleware, async (_req, res) => {
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const [
        totalUsers,
        totalMessages,
        todayMessages,
        songMessages,
        activeToday,
      ] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(telegramUsers),
        db.select({ count: sql<number>`count(*)::int` }).from(telegramMessages),
        db.select({ count: sql<number>`count(*)::int` })
          .from(telegramMessages)
          .where(gte(telegramMessages.createdAt, todayStart)),
        db.select({ count: sql<number>`count(*)::int` })
          .from(telegramMessages)
          .where(eq(telegramMessages.messageType, "song")),
        db.select({ count: sql<number>`count(distinct telegram_id)::int` })
          .from(telegramMessages)
          .where(gte(telegramMessages.createdAt, todayStart)),
      ]);

      return res.json({
        totalUsers:    totalUsers[0].count,
        totalMessages: totalMessages[0].count,
        todayMessages: todayMessages[0].count,
        songsSent:     songMessages[0].count,
        activeToday:   activeToday[0].count,
      });
    } catch (err) {
      console.error("[ADMIN] stats error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  // ── GET /api/admin/users ─────────────────────────────────────────────────
  app.get("/api/admin/users", authMiddleware, async (_req, res) => {
    try {
      const users = await db
        .select({
          id:        telegramUsers.id,
          telegramId: telegramUsers.telegramId,
          username:  telegramUsers.username,
          firstName: telegramUsers.firstName,
          lastName:  telegramUsers.lastName,
          createdAt: telegramUsers.createdAt,
          msgCount:  sql<number>`(
            select count(*)::int from telegram_messages m
            where m.telegram_id = telegram_users.telegram_id
          )`,
          lastMsg:   sql<Date | null>`(
            select created_at from telegram_messages m
            where m.telegram_id = telegram_users.telegram_id
            order by created_at desc limit 1
          )`,
          lastText:  sql<string | null>`(
            select content from telegram_messages m
            where m.telegram_id = telegram_users.telegram_id
              and m.role = 'user'
            order by created_at desc limit 1
          )`,
        })
        .from(telegramUsers)
        .orderBy(desc(telegramUsers.createdAt));

      return res.json(users);
    } catch (err) {
      console.error("[ADMIN] users error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  // ── GET /api/admin/users/:telegramId/messages ────────────────────────────
  app.get("/api/admin/users/:telegramId/messages", authMiddleware, async (req, res) => {
    try {
      const { telegramId } = req.params;
      const limit  = Math.min(parseInt(req.query.limit as string || "100"), 500);
      const before = req.query.before as string | undefined;

      let query = db
        .select()
        .from(telegramMessages)
        .where(
          before
            ? and(
                eq(telegramMessages.telegramId, telegramId),
                sql`created_at < ${new Date(before)}`
              )
            : eq(telegramMessages.telegramId, telegramId)
        )
        .orderBy(desc(telegramMessages.createdAt))
        .limit(limit);

      const msgs = await query;
      return res.json(msgs.reverse()); // return chronological
    } catch (err) {
      console.error("[ADMIN] messages error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  // ── DELETE /api/admin/users/:telegramId/messages ─────────────────────────
  app.delete("/api/admin/users/:telegramId/messages", authMiddleware, async (req, res) => {
    try {
      const { telegramId } = req.params;
      await db.delete(telegramMessages).where(eq(telegramMessages.telegramId, telegramId));
      return res.json({ success: true });
    } catch (err) {
      console.error("[ADMIN] clear messages error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  // ── GET /api/admin/settings ──────────────────────────────────────────────
  app.get("/api/admin/settings", authMiddleware, async (_req, res) => {
    try {
      const settings = await getAllSettings();
      // Never expose admin_password
      delete settings.admin_password;
      return res.json(settings);
    } catch (err) {
      console.error("[ADMIN] get settings error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  // ── PUT /api/admin/settings ──────────────────────────────────────────────
  app.put("/api/admin/settings", authMiddleware, async (req, res) => {
    try {
      const updates = req.body as Record<string, string>;

      // Validate allowed keys
      const allowedKeys = new Set([
        "system_prompt", "study_prompt", "feature_song", "feature_news",
        "feature_study", "feature_image", "feature_vision", "feature_pdf", "max_tokens",
        "bot_name", "creator_name", "tone",
      ]);

      for (const [key, value] of Object.entries(updates)) {
        if (!allowedKeys.has(key)) continue;
        await db
          .insert(botSettings)
          .values({ key, value })
          .onConflictDoUpdate({ target: botSettings.key, set: { value, updatedAt: new Date() } });
      }

      return res.json({ success: true });
    } catch (err) {
      console.error("[ADMIN] update settings error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  // ── PUT /api/admin/password ──────────────────────────────────────────────
  app.put("/api/admin/password", authMiddleware, async (req, res) => {
    try {
      const { newPassword } = req.body;
      if (!newPassword || newPassword.length < 4) {
        return res.status(400).json({ error: "Password too short (min 4 chars)" });
      }
      await db
        .insert(botSettings)
        .values({ key: "admin_password", value: newPassword })
        .onConflictDoUpdate({ target: botSettings.key, set: { value: newPassword, updatedAt: new Date() } });
      return res.json({ success: true });
    } catch (err) {
      console.error("[ADMIN] change password error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  // ── GET /api/admin/botinfo ───────────────────────────────────────────────
  app.get("/api/admin/botinfo", authMiddleware, async (_req, res) => {
    try {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) return res.json({ username: null, firstName: null, id: null });
      const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
        signal: AbortSignal.timeout(6000),
      });
      const data = await r.json() as any;
      if (data.ok) {
        return res.json({
          id:        data.result.id,
          username:  data.result.username,
          firstName: data.result.first_name,
          link:      `https://t.me/${data.result.username}`,
        });
      }
      return res.json({ username: null, firstName: null, id: null, link: null });
    } catch (err) {
      console.error("[ADMIN] botinfo error:", err);
      return res.json({ username: null, firstName: null, id: null, link: null });
    }
  });

  // ── GET /api/admin/activity ──────────────────────────────────────────────
  app.get("/api/admin/activity", authMiddleware, async (_req, res) => {
    try {
      // Last 7 days message counts per day
      const rows = await db.execute(sql`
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
