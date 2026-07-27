import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { registerChatRoutes } from "./replit_integrations/chat/routes";
import { startBot } from "./bot";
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

  // Start the Telegram Bot
  startBot();

  return httpServer;
}
