import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { registerChatRoutes } from "./replit_integrations/chat/routes";
import { startBot, processWebhookUpdate, registerTelegramWebhook, getWebhookBot } from "./bot";
import { registerAdminRoutes } from "./adminRoutes";
import { api } from "@shared/routes";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Register integration routes
  registerChatRoutes(app);

  // Register admin panel routes
  registerAdminRoutes(app);

  // API Health Check
  app.get(api.health.check.path, (req, res) => {
    res.json({ status: "ok" });
  });

  // Public bot info (no auth) — used by frontend to get real bot link
  app.get("/api/bot/link", async (_req, res) => {
    try {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) return res.json({ link: null, username: null });
      const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
        signal: AbortSignal.timeout(5000),
      });
      const data = await r.json() as any;
      if (data.ok) {
        return res.json({
          username:  data.result.username,
          firstName: data.result.first_name,
          link:      `https://t.me/${data.result.username}`,
        });
      }
      return res.json({ link: null, username: null });
    } catch {
      return res.json({ link: null, username: null });
    }
  });

  // ── Telegram Webhook (Vercel / serverless) ───────────────────────────────
  app.post("/api/telegram", async (req, res) => {
    try {
      await processWebhookUpdate(req.body);
      res.json({ ok: true });
    } catch (err) {
      console.error("[Telegram webhook] error:", err);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  });

  // Set webhook to this deployment's /api/telegram (call once after deploy)
  app.get("/api/telegram/setup", async (req, res) => {
    try {
      const raw = (req.query.url as string) ||
        (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
      const url = raw.startsWith("http") ? raw : `https://${raw}`;
      if (!url) {
        return res.status(400).json({ error: "Provide ?url=https://your-domain.vercel.app or set VERCEL_URL" });
      }
      const result = await registerTelegramWebhook(url);
      await getWebhookBot().then(b => b.setMyCommands([
        { command: "start",  description: "👋 Arora se milo!" },
        { command: "song",   description: "🎵 Koi bhi song mangao" },
        { command: "news",   description: "📰 Latest Indian & World news" },
        { command: "study",  description: "📚 Study help & notes" },
        { command: "forget", description: "🧹 Saved chat memory delete karo" },
      ])).catch(() => {});
      return res.json(result);
    } catch (err: any) {
      console.error("[Telegram setup] error:", err);
      return res.status(500).json({ error: err.message });
    }
  });

  // Start the Telegram Bot in polling mode unless running serverless (Vercel)
  if (!process.env.VERCEL && process.env.TELEGRAM_MODE !== "webhook") {
    startBot();
  }

  return httpServer;
}
