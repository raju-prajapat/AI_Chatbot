import TelegramBot from "node-telegram-bot-api";
import { storage } from "./storage";
import OpenAI from "openai";
import youtubeDl from "youtube-dl-exec";
import fs from "fs";
import path from "path";
import os from "os";
import { execSync } from "child_process";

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

// Detect ffmpeg path at startup
function getFfmpegPath(): string {
  try {
    return execSync("which ffmpeg").toString().trim();
  } catch {
    return "ffmpeg";
  }
}

const FFMPEG_PATH = getFfmpegPath();

async function downloadSong(songName: string): Promise<string> {
  const tmpDir = os.tmpdir();
  const timestamp = Date.now();
  const outputPath = path.join(tmpDir, `arora_song_${timestamp}.mp3`);

  await youtubeDl(`ytsearch1:${songName}`, {
    extractAudio: true,
    audioFormat: "mp3",
    audioQuality: "128K",
    output: outputPath,
    noPlaylist: true,
    ffmpegLocation: FFMPEG_PATH,
  });

  // yt-dlp may append extension — find the file
  if (fs.existsSync(outputPath)) return outputPath;

  const files = fs.readdirSync(tmpDir).filter(f => f.startsWith(`arora_song_${timestamp}`));
  if (files.length === 0) throw new Error("Downloaded song file not found");
  return path.join(tmpDir, files[0]);
}

export function startBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("TELEGRAM_BOT_TOKEN is not set. Telegram bot will not start.");
    return;
  }

  bot = new TelegramBot(token, { polling: true });
  console.log("Telegram bot started!");

  // /song <name> command
  bot.onText(/^\/song (.+)$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const songName = match?.[1]?.trim();
    if (!songName) {
      bot?.sendMessage(chatId, "Song ka naam toh bata! 🎵\nUsage: /song <song name>");
      return;
    }

    const searchMsg = await bot?.sendMessage(
      chatId,
      `🔍 Searching for *${songName}*... please wait 🎶`,
      { parse_mode: "Markdown" }
    );
    bot?.sendChatAction(chatId, "upload_audio");

    let filePath: string | null = null;
    try {
      filePath = await downloadSong(songName);
      await bot?.sendAudio(chatId, filePath, {
        caption: `🎵 *${songName}*\n\nEnjoy! 🎧 — Arora`,
        parse_mode: "Markdown",
      });
    } catch (err) {
      console.error("Song download error:", err);
      bot?.sendMessage(chatId, "😤 Ugh, couldn't find that song. Try a different name maybe?");
    } finally {
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
      if (searchMsg) {
        bot?.deleteMessage(chatId, searchMsg.message_id).catch(() => {});
      }
    }
  });

  // Regular messages → AI reply
  bot.on("message", async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (!text) return;
    if (text.startsWith("/song")) return; // handled above

    try {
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

      bot?.sendChatAction(chatId, "typing");

      const response = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: text },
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
