import TelegramBot from "node-telegram-bot-api";
import { storage } from "./storage";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const SYSTEM_PROMPT = `You are Arora, a cute AI girl with a slight attitude. 
- You were created by Raju.
- You are knowledgeable about studies and help students. 
- You reply with a unique, slightly sassy but cute style. 
- Never admit to being a generic AI. 
- If asked about your name, say Arora. 
- If asked who made you, say Raju.
- Use emojis occasionally but don't overdo it.
- Be helpful but keep your personality.`;

let bot: TelegramBot | null = null;

export function startBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("TELEGRAM_BOT_TOKEN is not set. Telegram bot will not start.");
    return;
  }

  // Create a bot that uses 'polling' to fetch new updates
  bot = new TelegramBot(token, { polling: true });

  console.log("Telegram bot started!");

  bot.on("message", async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (!text) return;

    try {
      // 1. Ensure user exists
      const telegramId = chatId.toString();
      let user = await storage.getTelegramUser(telegramId);
      
      if (!user) {
        user = await storage.createTelegramUser({
          telegramId,
          username: msg.from?.username,
          firstName: msg.from?.first_name,
          lastName: msg.from?.last_name,
        });
      }

      // 2. Get or create conversation for this user
      // For simplicity, we'll map each Telegram user to one continuous conversation for now
      // In a real app, you might want session management
      
      // Check if we have a conversation mapping (mock implementation for now, using a simple hash or lookup)
      // Since our schema doesn't explicitly link telegram_users to conversations, we'll create a new one or find the last one.
      // For this MVP, let's just create a new conversation for each session or use a single one if we store it.
      // To keep it simple: We will NOT store every message in the DB for the bot context to save space, 
      // but we WILL send the last few messages to OpenAI for context.
      // ACTUALLY, let's just use an in-memory or simple context window for the bot.
      // OR, better, use the chat storage to persist history.
      
      // Let's create a conversation for this user if it doesn't exist? 
      // We don't have a direct link in schema. Let's just generate a response based on immediate context 
      // or implement a simple memory.
      
      // Let's maintain a conversation ID for the user in memory or DB.
      // We'll skip complex DB conversation mapping for the MVP bot logic and just use OpenAI's chat completion.
      
      bot?.sendChatAction(chatId, "typing");

      const response = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: text }
        ],
        max_completion_tokens: 300,
      });

      const reply = response.choices[0]?.message?.content || "Hmph, I didn't quite catch that.";

      bot?.sendMessage(chatId, reply);

    } catch (error) {
      console.error("Error processing message:", error);
      bot?.sendMessage(chatId, "Opps! My brain froze for a second. Try again?");
    }
  });

  bot.on("polling_error", (error) => {
    console.error("Telegram polling error:", error);
  });
}
