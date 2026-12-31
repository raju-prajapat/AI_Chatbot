/**
 * intentRouter.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralised, two-stage intent classifier for Arora Telegram bot.
 *
 * Stage 1 – Deterministic regex patterns (zero latency, no API call).
 *           Handles the most obvious explicit commands and the most obvious
 *           "definitely NOT a song request" cases.
 *
 * Stage 2 – AI classification via OpenAI (only for genuinely ambiguous input).
 *           Returns structured JSON; falls back to NORMAL_CHAT on any failure.
 *
 * CRITICAL RULE: default intent is always NORMAL_CHAT.
 * A message is only classified as SONG_REQUEST when there is strong, explicit
 * evidence that the user wants the bot to find/send/play a song audio file.
 */

import OpenAI from "openai";

// ─── Types ────────────────────────────────────────────────────────────────────

export type IntentType =
  | "NORMAL_CHAT"
  | "SONG_REQUEST"
  | "LYRICS_REQUEST"
  | "SONG_AND_LYRICS_REQUEST"
  | "IMAGE_REQUEST";

export interface IntentResult {
  intent: IntentType;
  confidence: number;         // 0–1
  song_query: string | null;  // extracted song search query
  image_subject: string | null; // extracted person/place for image search
}

/** Remembered context about the last song sent to a user. */
export interface LastSongState {
  title: string;
  artist: string;
  timestamp: number; // epoch ms
}

// ─── Logging ──────────────────────────────────────────────────────────────────

export function logIntent(
  userId: number | undefined,
  text: string,
  result: IntentResult,
  stage: "deterministic" | "ai" | "fallback",
  handler?: string
): void {
  const parts = [
    `[INTENT]`,
    `user=${userId ?? "?"}`,
    `stage=${stage}`,
    `intent=${result.intent}`,
    `conf=${result.confidence.toFixed(2)}`,
  ];
  if (result.song_query)    parts.push(`query="${result.song_query}"`);
  if (result.image_subject) parts.push(`subject="${result.image_subject}"`);
  if (handler)              parts.push(`handler=${handler}`);
  parts.push(`text="${text.substring(0, 80).replace(/\n/g, " ")}"`);
  console.log(parts.join(" "));
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CONFIDENCE_THRESHOLD = 0.85; // minimum for SONG_REQUEST via AI

/**
 * Words that signal an imperative "send/play THIS to me" action.
 * These are only meaningful together with a music target.
 */
const SEND_VERB_PATTERN =
  /\b(bhejo|bhej\s+do|bhej\s+de|bhejde|de\s+do|dedo|send\s+karo|send\s+kar|send\s+me|sunao|suna\s+do|suna\s+de|suna\s+na|bajao|baja\s+do|lagao|laga\s+do|play\s+karo|play\s+kar|download\s+karo|download\s+kar)\b/i;

/**
 * Words that signal the object is music/audio.
 */
const MUSIC_TARGET_PATTERN =
  /\b(song|songs|gaana|gaane|gane|gana|music|track|audio|mp3|baja|bajana)\b/i;

// ─── Stage 1a: definite NOT-SONG patterns ────────────────────────────────────
// If any of these match, return NORMAL_CHAT immediately without AI call.

const DEFINITE_NOT_SONG: RegExp[] = [
  // Questions ending with "?"  →  always discussion, never a send request
  /\?$/,

  // "ke bare mein / ke baare mein" = discussing about something
  /\bke\s+ba(?:re|are|are)\s*(me|mein|mai)\b/i,

  // "batao" without a send verb = "tell me about"
  /\bbatao\b/i,

  // "recommend / suggest" = asking for recommendations, not requesting a send
  /\b(recommend|suggest|suggestion)\b/i,

  // "X song / gaana kaisa hai" = "how is this song?" (opinion, not a request)
  /\b(song|gaana|gana)\s+(kaisa|kaisi|kaise|achha|accha|bekar|popular|hit|viral|sad|happy|acha|sundar)\b/i,
  /\b(kaisa|kaisi|kaise)\s+(hai|tha|hoga|laga)\b/i,

  // "X song pasand hai" = "I like this song"
  /\b(song|gaana|gana)\s+pasand\b/i,
  /\bpasand\s+(hai|tha|nahi)\b/i,
  /\bmujhe\s+\S.*\bpasand\b/i,

  // "konsa / kaunsa song" = asking which song (not requesting one)
  /\b(konsa|kaunsa|kaun\s*sa)\s+(song|gaana|gana|music)\b/i,

  // "tumhara / aapka favourite / pasand wala song kya hai" = asking for preference
  /\b(tumhara|aapka|tera|apna)\s+.{0,30}(song|gaana|gana)\b/i,

  // "lyrics kya hote hain / matlab kya hai" = asking about lyrics definition
  /\blyrics\s+(kya|matlab|meaning|hote|ka\s+matlab)\b/i,

  // informational "song kya hai / song kaise banta hai" questions
  /\b(song|gaana|gana)\s+(kya|kyu|kyun|kaise|kab|kaha|kahan|kaun|kaunsi|konsi|kaisi|kaisa|matlab|meaning)\b/i,


  // "sunna chahta / sunna chahti" = "I want to listen" (desire, not a command)
  /\bsunna\s+chah/i,

  // "is song ka / is gaane ka" = referring to a song in discussion
  /\b(is|iss)\s+(song|gaana|gane)\s+ka\b/i,

  // "ye / yeh line kis song mein hai" = asking about a song
  /\b(ye|yeh|yeh\s+line|ye\s+line)\s+kis\s+(song|gaana|gane)\b/i,

  // "Arijit Singh ke bare mein" / "ke baare mein"
  /\bke\s+ba(?:re|are)\b/i,

  // "X ke songs" = "songs of X" (referencing, not requesting)
  /\bke\s+(song|songs|gaane|gaana)\b/i,
];

// ─── Stage 1b: definite SONG patterns ────────────────────────────────────────
// Combined patterns that require both action-verb + music-target together.

const DEFINITE_SONG: RegExp[] = [
  // "[X] song bhejo" / "[X] gaana bhejo"  (music-target → send-verb)
  /\b.{0,80}(song|gaana|gana|music)\s+(bhejo|bhej\s*do|bhej\s*de|bhej\s*dijiye|bhaij(?:\s+(?:do|de|dijiye|dena))?|de\s*do|send|play|sunao|suna\s*do|suna\s*de|sunaiye|suna\s*dijiye|bajao|baja\s*do|chala\s*do|download\s+karo|download\s+kar)\b/i,

  // "bhejo / send [X] song / gaana"  (send-verb → … → music-target)
  /\b(bhejo|bhej\s*do|bhej\s*de|bhej\s*dijiye|bhaij(?:\s+(?:do|de|dijiye|dena))?|send|sunao|suna\s*do|suna\s*dijiye|sunaiye|bajao|baja\s*do|chala\s*do)\s+.{0,80}(song|gaana|gane|gana|music|track)\b/i,

  // "mujhe [X] song / gaana bhejo / sunao / de"
  /\b(mujhe|mujhey|muje)\s+.{0,80}(song|gaana|gana)\s*(bhejo|bhej|bhej\s*dijiye|bhaij|send|sunao|suna\s*do|suna\s*dijiye|sunaiye|play|de\s*do|laga)\b/i,

  // "koi [adj?] song / gaana bhejo / send"
  /\b(koi|ek|koyi|1|kuch)\s+.{0,40}(song|gaana|gana|music)\s+(bhejo|bhej\s*do|bhej\s*dijiye|bhaij(?:\s+(?:do|de|dijiye|dena))?|send|play|sunao|de\s*do)\b/i,

  // Direct "song bhejo" / "gaana bhejo" with nothing before (at sentence start)
  /^(song|gaana|gana|music)\s+(bhejo|bhej\s*do|bhej\s*dijiye|bhaij(?:\s+(?:do|de|dijiye|dena))?|play|send|sunao|bajao)\b/i,

  // "send me a song" / "send me song"
  /\bsend\s+(me\s+)?(a\s+)?(song|gaana|gana|music|audio)\b/i,

  // "[Artist] ka song / gaana bhejo / sunao"
  /\b\S+\s+ka\s+(song|gaana|gana)\s+(bhejo|bhej|bhej\s*dijiye|bhaij|send|play|sunao|de\s*do)\b/i,

  // "play [title]" at start — but NOT "play karo" / "play karke" (those are discuss-how)
  /^play\s+(?!karo|kar\b|karke).{1,80}/i,

  // bare "song <title>" shorthand, e.g. "Song Tum Hi Ho"
  /^(?:song|gaana|gana)\s+\S.{1,80}$/i,

  // "download [title] song / gaana"
  /\bdownload\s+.{1,60}(song|gaana|gana)\b/i,

  // "gaana / song laga do / lagao"
  /\b(song|gaana|gana)\s+(laga\s+do|lagao|laga\s+de)\b/i,
];

// ─── Stage 1c: explicit LYRICS patterns (text only, no audio) ────────────────

const DEFINITE_LYRICS: RegExp[] = [
  /\b(lyrics|lyric)\s+(chahiye|do|bhejo|send|de\s+do|dedo|dikhao)\b/i,
  /\b(lyrics|lyric)\s+(of|of\s+the|ka|ki|ke)\b/i,
  /\b(ke|ka|ki)\s+(lyrics|lyric)\s+(chahiye|do|bhejo|send|de)\b/i,
];

// Combined song + lyrics
const DEFINITE_SONG_AND_LYRICS: RegExp[] = [
  /\b(song|gaana|gana)\s+(aur|and|with|ke\s+saath)\s+(lyrics|lyric)\b/i,
  /\b(lyrics|lyric)\s+(aur|and|with|ke\s+saath)\s+(song|gaana|gana)\b/i,
  /\b(dono|both)\s+(bhejo|send|de\s+do)\b/i,
];

// ─── Stage 1d: explicit IMAGE patterns ───────────────────────────────────────

const DEFINITE_IMAGE: RegExp[] = [
  /\b(image|photo|picture|pic|tasveer|foto)\s+(bhejo|bhej\s+do|send|dikhao|dikha\s+do|de\s+do)\b/i,
  /\b(bhejo|send|dikhao|dikha\s+do)\s+.{0,60}(image|photo|picture|pic|tasveer)\b/i,
  /\bki\s+(image|photo|picture|tasveer)\s+(bhejo|send|dikhao|de\s+do)\b/i,
  /\bsend\s+(me\s+)?(a\s+)?(photo|image|picture)\s+(of)\b/i,
  /\b(photo|image|pic)\s+(of|of\s+the)\b/i,
];

// ─── Stage 1 main function ────────────────────────────────────────────────────

/**
 * Fast, synchronous deterministic check.
 * Returns an IntentResult if the message is clearly classified,
 * or null if it is ambiguous and should proceed to Stage 2 (AI).
 */
export function checkDeterministicPatterns(text: string): IntentResult | null {
  const trimmed = text.trim();
  const lower   = trimmed.toLowerCase();

  // ── 1. Check "definitely NOT song" first ──────────────────────────────────
  for (const pattern of DEFINITE_NOT_SONG) {
    if (pattern.test(trimmed)) {
      return { intent: "NORMAL_CHAT", confidence: 0.96, song_query: null, image_subject: null };
    }
  }

  // ── 2. Combined song + lyrics ─────────────────────────────────────────────
  for (const pattern of DEFINITE_SONG_AND_LYRICS) {
    if (pattern.test(trimmed)) {
      return { intent: "SONG_AND_LYRICS_REQUEST", confidence: 0.95, song_query: null, image_subject: null };
    }
  }

  // ── 3. Explicit lyrics only ───────────────────────────────────────────────
  for (const pattern of DEFINITE_LYRICS) {
    if (pattern.test(trimmed)) {
      return { intent: "LYRICS_REQUEST", confidence: 0.95, song_query: null, image_subject: null };
    }
  }

  // ── 4. Explicit song ──────────────────────────────────────────────────────
  for (const pattern of DEFINITE_SONG) {
    if (pattern.test(trimmed)) {
      return { intent: "SONG_REQUEST", confidence: 0.97, song_query: null, image_subject: null };
    }
  }

  // ── 5. Explicit image ────────────────────────────────────────────────────
  for (const pattern of DEFINITE_IMAGE) {
    if (pattern.test(trimmed)) {
      return { intent: "IMAGE_REQUEST", confidence: 0.95, song_query: null, image_subject: null };
    }
  }

  // Ambiguous → caller should invoke Stage 2
  return null;
}

// ─── Stage 2: AI classification ───────────────────────────────────────────────

const AI_CLASSIFIER_SYSTEM_PROMPT = `You are a strict intent classifier for Arora, a Telegram AI chatbot.

Your ONLY job is to classify the user's message into one of these intents:
- NORMAL_CHAT
- SONG_REQUEST
- LYRICS_REQUEST
- SONG_AND_LYRICS_REQUEST
- IMAGE_REQUEST

════════════════════════════════════════
CRITICAL DEFAULT RULE
════════════════════════════════════════
DEFAULT is always NORMAL_CHAT.
A message is ONLY "SONG_REQUEST" when there is STRONG, EXPLICIT evidence that
the user wants the bot to find/send/play a specific song audio file RIGHT NOW.

Merely mentioning a song, artist, or music topic is NEVER a SONG_REQUEST.
Discussing, asking about, or recommending songs is NORMAL_CHAT.

════════════════════════════════════════
SONG_REQUEST — only when user explicitly says: send / play / bhejo / download a song
════════════════════════════════════════
✅ SONG_REQUEST examples:
"tum hi ho song bhejo" → song_query: "Tum Hi Ho"
"play kesariya" → song_query: "Kesariya"
"arijit ka koi song bhejo" → song_query: "Arijit Singh song"
"mujhe Bewafa wala gaana sunao" → song_query: "Bewafa"
"koi romantic song de do" → song_query: "romantic song"
"send me a sad hindi song" → song_query: "sad hindi song"

════════════════════════════════════════
NORMAL_CHAT — anything that is NOT an explicit send/play/download request
════════════════════════════════════════
❌ These must NEVER be SONG_REQUEST:
"tum hi ho mere best friend" → talking about a person, NORMAL_CHAT
"I like Arijit Singh" → expressing preference, NORMAL_CHAT
"Kesariya song kaisa hai?" → asking about a song, NORMAL_CHAT
"romantic songs ke bare me batao" → asking to discuss, NORMAL_CHAT
"tumhara favourite song kaunsa hai?" → asking preference, NORMAL_CHAT
"ye line kis song se hai?" → asking about a song, NORMAL_CHAT
"main sad feel kar raha hu" → emotional sharing, NORMAL_CHAT
"lyrics kya hote hain?" → asking definition, NORMAL_CHAT
"song kaise download hota hai?" → asking how, NORMAL_CHAT
"best songs recommend karo" → asking for recommendation list, NORMAL_CHAT
"Arijit Singh ke bare me batao" → asking about a person, NORMAL_CHAT
"mujhe bhejo ek idea" → not music related, NORMAL_CHAT
"I love this song" → discussing, NORMAL_CHAT

════════════════════════════════════════
LYRICS_REQUEST — user wants lyrics TEXT (not the audio file)
════════════════════════════════════════
"Tum Hi Ho ke lyrics chahiye" → song_query: "Tum Hi Ho"
"Kesariya ka lyrics bhejo" → song_query: "Kesariya"

════════════════════════════════════════
IMAGE_REQUEST — user wants bot to find/send an image
════════════════════════════════════════
"Modi ki image bhejo" → image_subject: "Narendra Modi"
"send photo of Elon Musk" → image_subject: "Elon Musk"
"Taj Mahal ki photo dikhao" → image_subject: "Taj Mahal"

════════════════════════════════════════
OUTPUT FORMAT — return ONLY valid JSON, nothing else
════════════════════════════════════════
{
  "intent": "NORMAL_CHAT",
  "confidence": 0.97,
  "song_query": null,
  "image_subject": null
}

Rules for confidence:
- Use 0.95–0.99 when absolutely certain
- Use 0.85–0.94 when fairly sure
- Use 0.70–0.84 when uncertain
- For SONG_REQUEST: confidence < 0.85 means it should be treated as NORMAL_CHAT
- When in doubt: return NORMAL_CHAT with high confidence`;

/** Raw shape returned by OpenAI classifier */
interface RawClassification {
  intent: string;
  confidence: number;
  song_query: string | null;
  image_subject: string | null;
}

const VALID_INTENTS = new Set<string>([
  "NORMAL_CHAT", "SONG_REQUEST", "LYRICS_REQUEST",
  "SONG_AND_LYRICS_REQUEST", "IMAGE_REQUEST",
]);

async function aiClassifyIntent(
  text: string,
  openai: OpenAI,
  lastSong?: LastSongState
): Promise<IntentResult> {
  const FALLBACK: IntentResult = {
    intent: "NORMAL_CHAT",
    confidence: 0.90,
    song_query: null,
    image_subject: null,
  };

  let userContent = text;
  if (lastSong && Date.now() - lastSong.timestamp < 5 * 60 * 1000) {
    // Inject last-song context so "send its lyrics" works correctly
    userContent =
      `[Context: bot previously sent the song "${lastSong.title}" by "${lastSong.artist}"]\n` +
      `User message: ${text}`;
  }

  try {
    const res = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        { role: "system", content: AI_CLASSIFIER_SYSTEM_PROMPT },
        { role: "user",   content: userContent },
      ],
      max_completion_tokens: 120,
      temperature: 0,
    });

    const raw = res.choices[0]?.message?.content?.trim() ?? "";
    if (!raw) return FALLBACK;

    // Strip markdown code fences if present
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();

    let parsed: RawClassification;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.error("[INTENT] AI returned invalid JSON:", raw.substring(0, 200));
      return FALLBACK;
    }

    // Validate shape
    if (!VALID_INTENTS.has(parsed.intent)) return FALLBACK;
    if (typeof parsed.confidence !== "number") return FALLBACK;

    const intent = parsed.intent as IntentType;
    const confidence = Math.max(0, Math.min(1, parsed.confidence));

    // Apply confidence threshold — SONG_REQUEST needs >= CONFIDENCE_THRESHOLD
    const musicIntents: IntentType[] = [
      "SONG_REQUEST", "LYRICS_REQUEST", "SONG_AND_LYRICS_REQUEST",
    ];
    if (musicIntents.includes(intent) && confidence < CONFIDENCE_THRESHOLD) {
      return { intent: "NORMAL_CHAT", confidence: 0.90, song_query: null, image_subject: null };
    }

    return {
      intent,
      confidence,
      song_query:    parsed.song_query    ?? null,
      image_subject: parsed.image_subject ?? null,
    };
  } catch (err) {
    console.error("[INTENT] AI classifier error:", (err as Error).message);
    return FALLBACK;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Main intent classification entry point.
 *
 * Runs Stage 1 (deterministic, fast) first.
 * Falls back to Stage 2 (AI) for ambiguous messages only.
 * Returns NORMAL_CHAT on any error or timeout.
 */
export async function classifyIntent(
  text: string,
  openai: OpenAI,
  lastSong?: LastSongState
): Promise<{ result: IntentResult; stage: "deterministic" | "ai" | "fallback" }> {
  // Stage 1
  const det = checkDeterministicPatterns(text);
  if (det !== null) {
    return { result: det, stage: "deterministic" };
  }

  // Stage 2
  try {
    const aiResult = await aiClassifyIntent(text, openai, lastSong);
    return { result: aiResult, stage: "ai" };
  } catch {
    return {
      result: { intent: "NORMAL_CHAT", confidence: 0.90, song_query: null, image_subject: null },
      stage: "fallback",
    };
  }
}
