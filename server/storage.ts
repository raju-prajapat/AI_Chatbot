import { db } from "./db";
import { telegramUsers, type InsertTelegramUser, type TelegramUser } from "@shared/schema";
import { eq } from "drizzle-orm";
// Import chat storage from integration
import { chatStorage, type IChatStorage } from "./replit_integrations/chat/storage";

export interface IStorage extends IChatStorage {
  getTelegramUser(telegramId: string): Promise<TelegramUser | undefined>;
  createTelegramUser(user: InsertTelegramUser): Promise<TelegramUser>;
  updateTelegramUser(telegramId: string, user: Partial<InsertTelegramUser>): Promise<TelegramUser>;
}

export class DatabaseStorage implements IStorage {
  // Inherit chat storage methods
  getConversation = chatStorage.getConversation;
  getAllConversations = chatStorage.getAllConversations;
  createConversation = chatStorage.createConversation;
  deleteConversation = chatStorage.deleteConversation;
  getMessagesByConversation = chatStorage.getMessagesByConversation;
  createMessage = chatStorage.createMessage;

  async getTelegramUser(telegramId: string): Promise<TelegramUser | undefined> {
    const [user] = await db.select().from(telegramUsers).where(eq(telegramUsers.telegramId, telegramId));
    return user;
  }

  async createTelegramUser(insertUser: InsertTelegramUser): Promise<TelegramUser> {
    const [user] = await db.insert(telegramUsers).values(insertUser).returning();
    return user;
  }

  async updateTelegramUser(telegramId: string, updates: Partial<InsertTelegramUser>): Promise<TelegramUser> {
    const [user] = await db.update(telegramUsers)
      .set(updates)
      .where(eq(telegramUsers.telegramId, telegramId))
      .returning();
    return user;
  }
}

export const storage = new DatabaseStorage();
