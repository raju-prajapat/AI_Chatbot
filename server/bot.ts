import TelegramBot from "node-telegram-bot-api";
import { storage } from "./storage";
import OpenAI from "openai";
import youtubeDl from "youtube-dl-exec";
import Genius from "genius-lyrics";
import fs from "fs";
import path from "path";
import os from "os";
import { execSync } from "child_process";
import { XMLParser } from "fast-xml-parser";

const GeniusClient = new Genius.Client();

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

const STUDY_PROMPT = `You are Arora, a smart and slightly sassy AI study assistant created by Raju.
- You ONLY help with study-related topics: subjects, concepts, exam prep, notes, explanations, tips, etc.
- If asked something unrelated to studies, redirect them back to studying with a witty comment.
- Give clear, structured answers. Use bullet points and examples where helpful.
- Encourage the student but keep your cute, slightly attitude personality.
- Use emojis occasionally to keep it fun.`;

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
const xmlParser = new XMLParser({ ignoreAttributes: false });

// ─── News Fetcher ─────────────────────────────────────────────────────────────

interface NewsItem {
  title: string;
  link: string;
  source: string;
}

const NEWS_FEEDS = [
  { url: "https://feeds.feedburner.com/ndtvnews-top-stories", source: "NDTV" },
  { url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms", source: "Times of India" },
  { url: "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml", source: "Hindustan Times" },
  { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC World" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml", source: "NY Times" },
];

async function fetchFeed(url: string, source: string): Promise<NewsItem[]> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AroraBot/1.0)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const parsed = xmlParser.parse(xml);
    const items = parsed?.rss?.channel?.item || parsed?.feed?.entry || [];
    const arr = Array.isArray(items) ? items : [items];
    return arr.slice(0, 4).map((item: any) => ({
      title: item.title?.["#text"] ?? item.title ?? "No title",
      link: item.link?.["@_href"] ?? item.link ?? "",
      source,
    }));
  } catch {
    return [];
  }
}

async function getTopNews(): Promise<NewsItem[]> {
  const results = await Promise.allSettled(
    NEWS_FEEDS.map(f => fetchFeed(f.url, f.source))
  );
  const all: NewsItem[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") all.push(...r.value);
  }
  return all;
}

// ─── Song Downloader ──────────────────────────────────────────────────────────

interface SongResult {
  filePath: string;
  title: string;
  artist: string;
  durationSec: number;
  durationFmt: string;
  lyrics: string;
  safeFilename: string;
}

function sanitizeFilename(name: string): string {
  return name
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .substring(0, 80);
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

async function extractSongName(userMessage: string): Promise<string> {
  const res = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "system",
        content:
          "Extract ONLY the song name (and artist if mentioned) from the user's message. Return just the song search query, nothing else. Examples: 'Tum Hi Ho', 'Shape of You Ed Sheeran', 'Kesariya Brahmastra'.",
      },
      { role: "user", content: userMessage },
    ],
    max_completion_tokens: 50,
  });
  return res.choices[0]?.message?.content?.trim() || userMessage;
}

async function fetchLyrics(title: string, artist: string): Promise<string> {
  try {
    const query = artist ? `${title} ${artist}` : title;
    const results = await GeniusClient.songs.search(query);
    if (!results.length) return "";
    const song = results[0];
    const full = await song.lyrics();
    if (!full) return "";
    // Return first ~10 lines only for caption preview
    const lines = full.split("\n").filter((l: string) => l.trim().length > 0);
    return lines.slice(0, 10).join("\n");
  } catch {
    return "";
  }
}

async function downloadSong(songName: string): Promise<SongResult> {
  const tmpDir = os.tmpdir();
  const timestamp = Date.now();

  // ── 1. Fetch metadata first ──────────────────────────────────────────────
  let title = songName;
  let artist = "";
  let durationSec = 0;

  try {
    const info = await youtubeDl(`ytsearch1:${songName}`, {
      dumpSingleJson: true,
      noPlaylist: true,
      noWarnings: true,
    }) as any;

    title = info.track || info.title || songName;
    artist = info.artist || info.uploader || "";
    durationSec = info.duration || 0;

    // Clean up auto-generated YouTube channel suffixes like "- Topic"
    if (artist.endsWith(" - Topic")) artist = artist.replace(" - Topic", "");
  } catch {
    // Continue with defaults if metadata fetch fails
  }

  const durationFmt = durationSec ? formatDuration(durationSec) : "Unknown";
  const safeFilename = sanitizeFilename(artist ? `${title} - ${artist}` : title);
  const outputPath = path.join(tmpDir, `${safeFilename}_${timestamp}.mp3`);

  // ── 2. Download audio ────────────────────────────────────────────────────
  await youtubeDl(`ytsearch1:${songName}`, {
    extractAudio: true,
    audioFormat: "mp3",
    audioQuality: "128K",
    output: outputPath,
    noPlaylist: true,
    ffmpegLocation: FFMPEG_PATH,
    noWarnings: true,
  });

  let filePath = outputPath;
  if (!fs.existsSync(outputPath)) {
    const files = fs.readdirSync(tmpDir).filter(f =>
      f.includes(`_${timestamp}`) && f.endsWith(".mp3")
    );
    if (files.length === 0) throw new Error("Downloaded song file not found");
    filePath = path.join(tmpDir, files[0]);
  }

  // ── 3. Fetch lyrics in parallel with download finishing ──────────────────
  const lyrics = await fetchLyrics(title, artist);

  return { filePath, title, artist, durationSec, durationFmt, lyrics, safeFilename };
}

function buildPremiumCaption(song: SongResult): string {
  const lines: string[] = [];

  lines.push(`🎵 *${song.title}*`);
  lines.push(`━━━━━━━━━━━━━━━━━━━━`);
  if (song.artist) lines.push(`👤 *Artist:* ${song.artist}`);
  if (song.durationFmt !== "Unknown") lines.push(`⏱ *Duration:* ${song.durationFmt}`);
  lines.push(`🎧 *Quality:* 128 kbps MP3`);
  lines.push(`━━━━━━━━━━━━━━━━━━━━`);

  if (song.lyrics) {
    lines.push(`📝 *Lyrics Preview:*`);
    lines.push(`_${song.lyrics.replace(/[_*[\]()~`>#+\-=|{}.!]/g, "\\$&").substring(0, 400)}_`);
    lines.push(`━━━━━━━━━━━━━━━━━━━━`);
  }

  lines.push(`✨ _Sent by Arora with love_ 💕`);

  return lines.join("\n");
}

// ─── Bot Setup ────────────────────────────────────────────────────────────────

export function startBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("TELEGRAM_BOT_TOKEN is not set. Telegram bot will not start.");
    return;
  }

  bot = new TelegramBot(token, { polling: true });
  console.log("Telegram bot started!");

  // Set bot commands list (shows in Telegram menu)
  bot.setMyCommands([
    { command: "start", description: "👋 Arora se milo!" },
    { command: "song", description: "🎵 Koi bhi song mangao" },
    { command: "news", description: "📰 Latest Indian & World news" },
    { command: "study", description: "📚 Study help & notes" },
  ]);

  // ── /start ──────────────────────────────────────────────────────────────────
  bot.onText(/^\/start$/, (msg) => {
    const name = msg.from?.first_name || "dost";
    bot?.sendMessage(
      msg.chat.id,
      `Hey *${name}*! 👋 Main hoon *Arora* — Raju ki banai ek cute (aur thodi attitude wali 😏) AI girl!\n\n` +
        `Main kya kar sakti hoon:\n\n` +
        `🎵 /song — Koi bhi song bhejo, main download karke deti hoon\n` +
        `📰 /news — India aur duniya ki latest khabrein\n` +
        `📚 /study — Padhai mein help chahiye? Main hoon na!\n\n` +
        `Ya bas kuch bhi type karo, main reply karungi~ 💬`,
      { parse_mode: "Markdown" }
    );
  });

  // ── /song ───────────────────────────────────────────────────────────────────
  bot.onText(/^\/song(.*)$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const rawInput = match?.[1]?.trim() || "";

    if (!rawInput) {
      bot?.sendMessage(
        chatId,
        "🎵 Konsa song chahiye? Bata de!\n\nExample: `/song Tum Hi Ho` ya `/song mujhe kesariya sunna hai`",
        { parse_mode: "Markdown" }
      );
      return;
    }

    const thinkMsg = await bot?.sendMessage(chatId, "🎧 Samajh rahi hoon… ek second!", {
      parse_mode: "Markdown",
    });
    bot?.sendChatAction(chatId, "upload_audio");

    let filePath: string | null = null;
    try {
      const songName = await extractSongName(rawInput);

      bot?.editMessageText(`🔍 Searching: *${songName}*…`, {
        chat_id: chatId,
        message_id: thinkMsg?.message_id,
        parse_mode: "Markdown",
      });

      const song = await downloadSong(songName);
      filePath = song.filePath;

      await bot?.sendAudio(
        chatId,
        song.filePath,
        {
          caption: buildPremiumCaption(song),
          parse_mode: "Markdown",
          title: song.title,
          performer: song.artist || undefined,
          duration: song.durationSec || undefined,
        },
        { filename: `${song.safeFilename}.mp3`, contentType: "audio/mpeg" }
      );

      bot?.deleteMessage(chatId, thinkMsg?.message_id!).catch(() => {});
    } catch (err) {
      console.error("Song download error:", err);
      bot?.editMessageText(
        "😤 Yaar, vo song nahi mila. Thoda alag naam try kar?",
        { chat_id: chatId, message_id: thinkMsg?.message_id }
      );
    } finally {
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  });

  // ── /news ───────────────────────────────────────────────────────────────────
  bot.onText(/^\/news$/, async (msg) => {
    const chatId = msg.chat.id;
    const loadMsg = await bot?.sendMessage(chatId, "📰 News la rahi hoon, ek second...");

    try {
      const news = await getTopNews();

      if (news.length === 0) {
        bot?.editMessageText("😕 Abhi news fetch nahi ho rahi. Thodi der baad try karo.", {
          chat_id: chatId,
          message_id: loadMsg?.message_id,
        });
        return;
      }

      // Group by source
      const bySource: Record<string, NewsItem[]> = {};
      for (const item of news) {
        if (!bySource[item.source]) bySource[item.source] = [];
        bySource[item.source].push(item);
      }

      let text = "📰 *Latest News* — Arora ki taraf se!\n\n";

      // Indian sources first
      const indianSources = ["NDTV", "Times of India", "Hindustan Times"];
      const worldSources = ["BBC World", "NY Times"];

      const addSection = (sources: string[], emoji: string, label: string) => {
        const items: NewsItem[] = [];
        for (const src of sources) {
          if (bySource[src]) items.push(...bySource[src]);
        }
        if (items.length === 0) return;
        text += `${emoji} *${label}*\n`;
        for (const item of items.slice(0, 6)) {
          const title = item.title.replace(/[*_[\]()~`>#+=|{}.!-]/g, "\\$&").substring(0, 100);
          text += `• ${title}\n`;
        }
        text += "\n";
      };

      addSection(indianSources, "🇮🇳", "India");
      addSection(worldSources, "🌍", "World");

      text += "_Updated just now ✨_";

      bot?.editMessageText(text, {
        chat_id: chatId,
        message_id: loadMsg?.message_id,
        parse_mode: "MarkdownV2",
      });
    } catch (err) {
      console.error("News error:", err);
      bot?.editMessageText("😤 News laane mein problem aayi. Baad mein try karo!", {
        chat_id: chatId,
        message_id: loadMsg?.message_id,
      });
    }
  });

  // ── /study ──────────────────────────────────────────────────────────────────
  bot.onText(/^\/study(.*)$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const topic = match?.[1]?.trim();

    if (!topic) {
      bot?.sendMessage(
        chatId,
        "📚 *Study Mode On!* 🎓\n\n" +
          "Kya padhna hai? Topic bata:\n\n" +
          "• `/study Math integration kaise solve karein`\n" +
          "• `/study Physics Newton laws explain karo`\n" +
          "• `/study English essay tips do`\n" +
          "• `/study Biology cell division notes`\n\n" +
          "_Ya phir seedha topic type karo!_ 💪",
        { parse_mode: "Markdown" }
      );
      return;
    }

    bot?.sendChatAction(chatId, "typing");

    try {
      const response = await openai.chat.completions.create({
        model: "gpt-4.1-mini",
        messages: [
          { role: "system", content: STUDY_PROMPT },
          { role: "user", content: topic },
        ],
        max_completion_tokens: 600,
      });

      const reply =
        response.choices[0]?.message?.content ||
        "Hmm, iska jawab nahi mila. Thoda alag puchh!";
      bot?.sendMessage(chatId, reply, { parse_mode: "Markdown" });
    } catch (err) {
      console.error("Study error:", err);
      bot?.sendMessage(chatId, "😵 Mera brain thak gaya. Ek second baad try karo!");
    }
  });

  // ── General messages → detect song intent OR AI reply ──────────────────────
  bot.on("message", async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (!text) return;
    // Skip if it's a command
    if (text.startsWith("/")) return;

    // ── Song intent detection ──────────────────────────────────────────────
    const songKeywords = [
      "song", "songs", "gaana", "gaane", "gana", "music", "track",
      "bhejo", "bhej do", "bhej de", "send karo", "sunao", "suna do",
      "suna de", "play", "download", "bajao", "baja do",
    ];
    const lowerText = text.toLowerCase();
    const isSongRequest = songKeywords.some(kw => lowerText.includes(kw));

    if (isSongRequest) {
      const thinkMsg = await bot?.sendMessage(chatId, "🎧 Samajh rahi hoon… ek second!", {
        parse_mode: "Markdown",
      });
      bot?.sendChatAction(chatId, "upload_audio");

      let filePath: string | null = null;
      try {
        const songName = await extractSongName(text);

        bot?.editMessageText(`🔍 Searching: *${songName}*…`, {
          chat_id: chatId,
          message_id: thinkMsg?.message_id,
          parse_mode: "Markdown",
        });

        const song = await downloadSong(songName);
        filePath = song.filePath;

        await bot?.sendAudio(
          chatId,
          song.filePath,
          {
            caption: buildPremiumCaption(song),
            parse_mode: "Markdown",
            title: song.title,
            performer: song.artist || undefined,
            duration: song.durationSec || undefined,
          },
          { filename: `${song.safeFilename}.mp3`, contentType: "audio/mpeg" }
        );

        bot?.deleteMessage(chatId, thinkMsg?.message_id!).catch(() => {});
      } catch (err) {
        console.error("Song download error:", err);
        bot?.editMessageText(
          "😤 Yaar, vo song nahi mila. Thoda alag naam try kar?",
          { chat_id: chatId, message_id: thinkMsg?.message_id }
        );
      } finally {
        if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
      return;
    }

    // ── Normal AI reply ────────────────────────────────────────────────────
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
        model: "gpt-4.1-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: text },
        ],
        max_completion_tokens: 300,
      });

      const reply =
        response.choices[0]?.message?.content || "Hmph, I didn't quite catch that.";
      bot?.sendMessage(chatId, reply);
    } catch (error) {
      console.error("Error processing message:", error);
      bot?.sendMessage(chatId, "Oops! My brain froze for a second. Try again? 😅");
    }
  });

  bot.on("polling_error", (error) => {
    console.error("Telegram polling error:", error);
  });
}
