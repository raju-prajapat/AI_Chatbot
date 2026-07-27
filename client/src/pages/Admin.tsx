import { useState, useEffect, useRef, useCallback } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Stats {
  totalUsers: number;
  totalMessages: number;
  todayMessages: number;
  songsSent: number;
  activeToday: number;
}

interface User {
  id: number;
  telegramId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  createdAt: string;
  msgCount: number;
  lastMsg: string | null;
  lastText: string | null;
}

interface Message {
  id: number;
  telegramId: string;
  role: "user" | "assistant";
  content: string;
  messageType: string;
  createdAt: string;
}

interface BotSettings {
  system_prompt: string;
  study_prompt: string;
  feature_song: string;
  feature_news: string;
  feature_study: string;
  feature_image: string;
  feature_vision: string;
  max_tokens: string;
  bot_name: string;
  creator_name: string;
  tone: string;
}

type View = "dashboard" | "users" | "behaviour";

// ─── API helper ───────────────────────────────────────────────────────────────

const api = async (path: string, opts?: RequestInit, token?: string) => {
  const res = await fetch(`/api/admin${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opts?.headers,
    },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const timeAgo = (date: string | null) => {
  if (!date) return "Never";
  const diff = Date.now() - new Date(date).getTime();
  if (diff < 60000)   return "Just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000)return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
};

const displayName = (u: User) =>
  [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || `User ${u.telegramId}`;

const typeIcon: Record<string, string> = {
  text: "💬", song: "🎵", image: "🖼", news: "📰", study: "📚", photo: "📷",
};

// ─── StatCard ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, gradient }: {
  label: string; value: number; icon: string; gradient: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl p-5 border border-white/10"
      style={{ background: "rgba(255,255,255,0.04)", backdropFilter: "blur(12px)" }}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-white/50 uppercase tracking-widest mb-1">{label}</p>
          <p className="text-3xl font-bold text-white">{value.toLocaleString()}</p>
        </div>
        <div className="text-2xl w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ background: gradient }}>{icon}</div>
      </div>
      <div className="absolute -bottom-4 -right-4 w-20 h-20 rounded-full opacity-10"
        style={{ background: gradient }} />
    </div>
  );
}

// ─── Login Screen ─────────────────────────────────────────────────────────────

function LoginScreen({ onLogin }: { onLogin: (token: string) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const { token } = await api("/auth", {
        method: "POST", body: JSON.stringify({ password }),
      });
      onLogin(token);
    } catch {
      setError("Wrong password. Try again!");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center"
      style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(139,92,246,0.15) 0%, #050510 60%)" }}>
      <div className="w-full max-w-sm mx-4">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex w-20 h-20 rounded-3xl items-center justify-center mb-4 text-4xl"
            style={{ background: "linear-gradient(135deg, #8b5cf6, #ec4899)" }}>🤖</div>
          <h1 className="text-3xl font-bold text-white mb-1">Arora Admin</h1>
          <p className="text-white/40 text-sm">Created with love by PIHU 💕</p>
        </div>

        <form onSubmit={submit}
          className="rounded-3xl border border-white/10 p-8"
          style={{ background: "rgba(255,255,255,0.04)", backdropFilter: "blur(20px)" }}>
          <p className="text-white/60 text-sm mb-6 text-center">Enter admin password to continue</p>

          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Password"
            autoFocus
            className="w-full rounded-xl px-4 py-3 bg-white/5 border border-white/10 text-white placeholder-white/30
                       focus:outline-none focus:border-purple-500/60 focus:bg-white/8 transition-all text-sm mb-4"
          />

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading || !password}
            className="w-full py-3 rounded-xl font-semibold text-white transition-all text-sm
                       disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
            style={{ background: loading ? "rgba(139,92,246,0.5)" : "linear-gradient(135deg, #8b5cf6, #ec4899)" }}>
            {loading ? "Verifying…" : "Enter Admin Panel →"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

function Sidebar({ view, setView, onLogout }: {
  view: View; setView: (v: View) => void; onLogout: () => void;
}) {
  const items: { id: View; icon: string; label: string }[] = [
    { id: "dashboard", icon: "⚡", label: "Dashboard" },
    { id: "users",     icon: "👥", label: "All Chats" },
    { id: "behaviour", icon: "🎛️", label: "Behaviour" },
  ];

  return (
    <aside className="w-[220px] flex-shrink-0 flex flex-col border-r border-white/5"
      style={{ background: "linear-gradient(180deg, #0a0818 0%, #0d0a1f 100%)" }}>
      {/* Brand */}
      <div className="p-5 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg flex-shrink-0"
            style={{ background: "linear-gradient(135deg, #8b5cf6, #ec4899)" }}>🤖</div>
          <div>
            <p className="text-sm font-bold text-white leading-tight">Arora</p>
            <p className="text-[10px] text-white/30 leading-tight">Admin Panel</p>
          </div>
        </div>
      </div>

      {/* Online status */}
      <div className="px-5 py-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          <span className="text-xs text-white/40">Bot is live</span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1">
        {items.map(item => (
          <button key={item.id} onClick={() => setView(item.id)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all"
            style={view === item.id
              ? { background: "rgba(139,92,246,0.2)", color: "#c4b5fd", borderLeft: "2px solid #8b5cf6" }
              : { color: "rgba(255,255,255,0.4)" }
            }>
            <span className="text-base">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-white/5">
        <button onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-white/30
                     hover:text-red-400 hover:bg-red-500/10 transition-all">
          <span>🚪</span> Logout
        </button>
      </div>
    </aside>
  );
}

// ─── Dashboard View ───────────────────────────────────────────────────────────

function DashboardView({ token }: { token: string }) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    api("/stats", undefined, token).then(setStats).catch(console.error);
  }, [token]);

  if (!stats) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-white/30 text-sm animate-pulse">Loading stats…</div>
    </div>
  );

  return (
    <div className="flex-1 overflow-auto p-8">
      {/* Header */}
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-white mb-1">Dashboard</h2>
        <p className="text-white/40 text-sm">Arora bot overview</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatCard label="Total Users"    value={stats.totalUsers}    icon="👤" gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)" />
        <StatCard label="Total Messages" value={stats.totalMessages} icon="💬" gradient="linear-gradient(135deg,#ec4899,#db2777)" />
        <StatCard label="Today's Msgs"   value={stats.todayMessages} icon="📅" gradient="linear-gradient(135deg,#06b6d4,#0284c7)" />
        <StatCard label="Songs Sent"     value={stats.songsSent}     icon="🎵" gradient="linear-gradient(135deg,#f59e0b,#d97706)" />
        <StatCard label="Active Today"   value={stats.activeToday}   icon="⚡" gradient="linear-gradient(135deg,#10b981,#059669)" />
      </div>

      {/* Info card */}
      <div className="rounded-2xl border border-purple-500/20 p-6"
        style={{ background: "rgba(139,92,246,0.05)" }}>
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xl">💕</span>
          <h3 className="text-white font-semibold">About Arora</h3>
        </div>
        <p className="text-white/50 text-sm leading-relaxed">
          Arora is a cute AI girl Telegram bot created with love by PIHU.
          She can chat, fetch songs, show news, help with studies, and analyze photos.
          Use the <span className="text-purple-400">All Chats</span> tab to see every conversation,
          and <span className="text-pink-400">Behaviour</span> to control how she acts.
        </p>
      </div>
    </div>
  );
}

// ─── Users / Chats View ───────────────────────────────────────────────────────

function UsersView({ token }: { token: string }) {
  const [users, setUsers]           = useState<User[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages]     = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [search, setSearch]         = useState("");
  const [clearing, setClearing]     = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api("/users", undefined, token).then(setUsers).catch(console.error);
  }, [token]);

  const loadMessages = useCallback(async (telegramId: string) => {
    setLoadingMsgs(true);
    setMessages([]);
    try {
      const msgs = await api(`/users/${telegramId}/messages`, undefined, token);
      setMessages(msgs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMsgs(false);
    }
  }, [token]);

  useEffect(() => {
    if (selectedId) loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleClear = async () => {
    if (!selectedId || !confirm("Delete all messages for this user?")) return;
    setClearing(true);
    try {
      await api(`/users/${selectedId}/messages`, { method: "DELETE" }, token);
      setMessages([]);
      setUsers(prev => prev.map(u => u.telegramId === selectedId ? { ...u, msgCount: 0, lastMsg: null, lastText: null } : u));
    } catch (e) { console.error(e); }
    finally { setClearing(false); }
  };

  const filtered = users.filter(u =>
    search === "" ||
    displayName(u).toLowerCase().includes(search.toLowerCase()) ||
    u.telegramId.includes(search)
  );

  const selectedUser = users.find(u => u.telegramId === selectedId);

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Users list */}
      <div className="w-[280px] flex-shrink-0 flex flex-col border-r border-white/5">
        <div className="p-4 border-b border-white/5">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="🔍 Search users…"
            className="w-full rounded-xl px-3 py-2 bg-white/5 border border-white/10 text-white
                       placeholder-white/30 focus:outline-none focus:border-purple-500/40 text-sm transition-all"
          />
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-white/30 text-sm">No users yet</div>
          ) : filtered.map(user => (
            <button
              key={user.telegramId}
              onClick={() => setSelectedId(user.telegramId)}
              className="w-full text-left px-4 py-3 border-b border-white/5 transition-all hover:bg-white/5"
              style={selectedId === user.telegramId ? { background: "rgba(139,92,246,0.12)" } : {}}>
              <div className="flex items-center gap-3">
                {/* Avatar */}
                <div className="w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center text-sm font-bold"
                  style={{ background: `hsl(${parseInt(user.telegramId) % 360}, 60%, 35%)` }}>
                  {(displayName(user)[0] || "?").toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white truncate">{displayName(user)}</span>
                    <span className="text-[10px] text-white/30 flex-shrink-0 ml-1">{timeAgo(user.lastMsg)}</span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-xs text-white/30 truncate">
                      {user.lastText ? user.lastText.substring(0, 28) + (user.lastText.length > 28 ? "…" : "") : "No messages"}
                    </span>
                    {user.msgCount > 0 && (
                      <span className="ml-1 flex-shrink-0 text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                        style={{ background: "rgba(139,92,246,0.3)", color: "#c4b5fd" }}>
                        {user.msgCount}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat view */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {!selectedUser ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
            <div className="text-5xl mb-4">💬</div>
            <p className="text-white/50 text-sm">Select a user to view their chat history</p>
            <p className="text-white/20 text-xs mt-1">{users.length} total user{users.length !== 1 ? "s" : ""}</p>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5"
              style={{ background: "rgba(255,255,255,0.02)" }}>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold"
                  style={{ background: `hsl(${parseInt(selectedUser.telegramId) % 360}, 60%, 35%)` }}>
                  {(displayName(selectedUser)[0] || "?").toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{displayName(selectedUser)}</p>
                  <p className="text-[11px] text-white/30">
                    @{selectedUser.username || "—"} · ID: {selectedUser.telegramId} · {selectedUser.msgCount} messages
                  </p>
                </div>
              </div>
              <button
                onClick={handleClear}
                disabled={clearing || messages.length === 0}
                className="text-xs px-3 py-1.5 rounded-lg border border-red-500/20 text-red-400/60
                           hover:bg-red-500/10 hover:text-red-400 transition-all disabled:opacity-30">
                {clearing ? "Clearing…" : "🗑 Clear history"}
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              {loadingMsgs ? (
                <div className="flex items-center justify-center py-20">
                  <div className="text-white/30 text-sm animate-pulse">Loading messages…</div>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex items-center justify-center py-20">
                  <div className="text-white/20 text-sm">No messages found</div>
                </div>
              ) : (
                messages.map(msg => (
                  <div key={msg.id}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className="max-w-[72%]">
                      {/* Type badge */}
                      {msg.messageType !== "text" && (
                        <div className={`text-[10px] text-white/30 mb-1 ${msg.role === "user" ? "text-right" : "text-left"}`}>
                          {typeIcon[msg.messageType] || "💬"} {msg.messageType}
                        </div>
                      )}
                      <div
                        className="px-4 py-2.5 text-sm text-white leading-relaxed"
                        style={msg.role === "user" ? {
                          background: "linear-gradient(135deg, #7c3aed, #9d4edd)",
                          borderRadius: "18px 18px 4px 18px",
                          boxShadow: "0 2px 12px rgba(139,92,246,0.25)",
                        } : {
                          background: "rgba(255,255,255,0.07)",
                          border: "1px solid rgba(255,255,255,0.08)",
                          borderRadius: "18px 18px 18px 4px",
                        }}>
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      </div>
                      <p className={`text-[10px] text-white/20 mt-1 ${msg.role === "user" ? "text-right" : "text-left"}`}>
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        {" · "}
                        {new Date(msg.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Behaviour Control View ───────────────────────────────────────────────────

function BehaviourView({ token }: { token: string }) {
  const [settings, setSettings] = useState<BotSettings | null>(null);
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg]       = useState("");

  const TONES = [
    { value: "cute_sassy",  label: "Cute & Sassy 😏",  desc: "Default Arora personality" },
    { value: "friendly",    label: "Friendly 😊",       desc: "Warm and helpful" },
    { value: "formal",      label: "Formal 🎩",         desc: "Professional tone" },
    { value: "flirty",      label: "Flirty 😘",         desc: "Playful and charming" },
    { value: "strict",      label: "Strict 😤",         desc: "No-nonsense mode" },
  ];

  useEffect(() => {
    api("/settings", undefined, token).then(setSettings).catch(console.error);
  }, [token]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await api("/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      }, token);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  const toggle = (key: keyof BotSettings) => {
    if (!settings) return;
    setSettings(prev => prev ? { ...prev, [key]: prev[key] === "true" ? "false" : "true" } : prev);
  };

  const handlePwChange = async () => {
    if (!newPassword || newPassword.length < 4) { setPwMsg("Min 4 characters"); return; }
    setPwSaving(true);
    try {
      await api("/password", { method: "PUT", body: JSON.stringify({ newPassword }) }, token);
      setPwMsg("✅ Password updated!");
      setNewPassword("");
    } catch { setPwMsg("❌ Failed"); }
    finally { setPwSaving(false); setTimeout(() => setPwMsg(""), 3000); }
  };

  if (!settings) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-white/30 text-sm animate-pulse">Loading settings…</div>
    </div>
  );

  const features: { key: keyof BotSettings; label: string; icon: string; desc: string }[] = [
    { key: "feature_song",   label: "Song Download", icon: "🎵", desc: "/song command & song requests" },
    { key: "feature_news",   label: "News",           icon: "📰", desc: "/news command" },
    { key: "feature_study",  label: "Study Mode",     icon: "📚", desc: "/study command" },
    { key: "feature_image",  label: "Image Search",   icon: "🔍", desc: "Search person/place images" },
    { key: "feature_vision", label: "Vision (Photo)", icon: "📷", desc: "Analyze photos sent by users" },
  ];

  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-white mb-1">Behaviour Control</h2>
          <p className="text-white/40 text-sm">Control how Arora thinks and responds</p>
        </div>

        {/* Save button */}
        <div className="flex justify-end">
          <button onClick={handleSave} disabled={saving}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white transition-all active:scale-[0.97] disabled:opacity-50"
            style={{ background: saved ? "linear-gradient(135deg,#10b981,#059669)" : "linear-gradient(135deg,#8b5cf6,#ec4899)" }}>
            {saved ? "✅ Saved!" : saving ? "Saving…" : "💾 Save All Changes"}
          </button>
        </div>

        {/* Tone Selector */}
        <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <h3 className="text-white font-semibold mb-1">🎭 Personality Tone</h3>
          <p className="text-white/40 text-xs mb-4">Choose Arora's default communication style</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {TONES.map(t => (
              <button key={t.value}
                onClick={() => setSettings(prev => prev ? { ...prev, tone: t.value } : prev)}
                className="p-3 rounded-xl border text-left transition-all"
                style={settings.tone === t.value ? {
                  background: "rgba(139,92,246,0.2)",
                  borderColor: "rgba(139,92,246,0.5)",
                } : {
                  background: "rgba(255,255,255,0.02)",
                  borderColor: "rgba(255,255,255,0.08)",
                }}>
                <p className="text-sm text-white font-medium">{t.label}</p>
                <p className="text-[11px] text-white/30 mt-0.5">{t.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Feature Toggles */}
        <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <h3 className="text-white font-semibold mb-1">⚙️ Feature Toggles</h3>
          <p className="text-white/40 text-xs mb-4">Enable or disable individual bot features</p>
          <div className="space-y-3">
            {features.map(f => (
              <div key={f.key} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="text-lg">{f.icon}</span>
                  <div>
                    <p className="text-sm text-white font-medium">{f.label}</p>
                    <p className="text-[11px] text-white/30">{f.desc}</p>
                  </div>
                </div>
                {/* Toggle */}
                <button onClick={() => toggle(f.key)}
                  className="relative w-12 h-6 rounded-full transition-all flex-shrink-0"
                  style={{ background: settings[f.key] === "true" ? "linear-gradient(135deg,#8b5cf6,#ec4899)" : "rgba(255,255,255,0.1)" }}>
                  <span className="absolute top-1 transition-all w-4 h-4 rounded-full bg-white shadow"
                    style={{ left: settings[f.key] === "true" ? "calc(100% - 20px)" : "4px" }} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Max Tokens */}
        <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <h3 className="text-white font-semibold mb-1">📏 Response Length</h3>
          <p className="text-white/40 text-xs mb-4">Max tokens per AI response ({settings.max_tokens} tokens)</p>
          <input type="range" min="100" max="800" step="50"
            value={parseInt(settings.max_tokens) || 400}
            onChange={e => setSettings(prev => prev ? { ...prev, max_tokens: e.target.value } : prev)}
            className="w-full accent-purple-500"
          />
          <div className="flex justify-between text-[11px] text-white/30 mt-1">
            <span>100 (Short)</span><span>400 (Default)</span><span>800 (Long)</span>
          </div>
        </div>

        {/* System Prompt */}
        <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <h3 className="text-white font-semibold mb-1">🧠 System Prompt</h3>
          <p className="text-white/40 text-xs mb-4">Arora's core personality & rules for general chat</p>
          <textarea
            value={settings.system_prompt}
            onChange={e => setSettings(prev => prev ? { ...prev, system_prompt: e.target.value } : prev)}
            rows={7}
            className="w-full rounded-xl px-4 py-3 bg-white/5 border border-white/10 text-white/90 text-sm
                       focus:outline-none focus:border-purple-500/50 transition-all resize-none font-mono leading-relaxed"
          />
        </div>

        {/* Study Prompt */}
        <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <h3 className="text-white font-semibold mb-1">📚 Study Prompt</h3>
          <p className="text-white/40 text-xs mb-4">Arora's personality in /study mode</p>
          <textarea
            value={settings.study_prompt}
            onChange={e => setSettings(prev => prev ? { ...prev, study_prompt: e.target.value } : prev)}
            rows={5}
            className="w-full rounded-xl px-4 py-3 bg-white/5 border border-white/10 text-white/90 text-sm
                       focus:outline-none focus:border-purple-500/50 transition-all resize-none font-mono leading-relaxed"
          />
        </div>

        {/* Bot Info */}
        <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <h3 className="text-white font-semibold mb-4">🤖 Bot Identity</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-white/40 block mb-2">Bot Name</label>
              <input value={settings.bot_name}
                onChange={e => setSettings(prev => prev ? { ...prev, bot_name: e.target.value } : prev)}
                className="w-full rounded-xl px-3 py-2.5 bg-white/5 border border-white/10 text-white text-sm
                           focus:outline-none focus:border-purple-500/50 transition-all"
              />
            </div>
            <div>
              <label className="text-xs text-white/40 block mb-2">Creator Name</label>
              <input value={settings.creator_name}
                onChange={e => setSettings(prev => prev ? { ...prev, creator_name: e.target.value } : prev)}
                className="w-full rounded-xl px-3 py-2.5 bg-white/5 border border-white/10 text-white text-sm
                           focus:outline-none focus:border-purple-500/50 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Change Password */}
        <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
          <h3 className="text-white font-semibold mb-1">🔐 Change Admin Password</h3>
          <p className="text-white/40 text-xs mb-4">Update the password for this admin panel</p>
          <div className="flex gap-3">
            <input
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (min 4 chars)"
              className="flex-1 rounded-xl px-3 py-2.5 bg-white/5 border border-white/10 text-white text-sm
                         focus:outline-none focus:border-purple-500/50 transition-all placeholder-white/20"
            />
            <button onClick={handlePwChange} disabled={pwSaving || !newPassword}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-white transition-all disabled:opacity-40"
              style={{ background: "linear-gradient(135deg,#8b5cf6,#ec4899)" }}>
              {pwSaving ? "…" : "Update"}
            </button>
          </div>
          {pwMsg && <p className="text-sm mt-2 text-white/60">{pwMsg}</p>}
        </div>

        {/* Bottom save */}
        <div className="flex justify-end pb-4">
          <button onClick={handleSave} disabled={saving}
            className="px-8 py-3 rounded-xl text-sm font-semibold text-white transition-all active:scale-[0.97] disabled:opacity-50"
            style={{ background: saved ? "linear-gradient(135deg,#10b981,#059669)" : "linear-gradient(135deg,#8b5cf6,#ec4899)" }}>
            {saved ? "✅ Saved!" : saving ? "Saving…" : "💾 Save All Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Admin Page ──────────────────────────────────────────────────────────

export default function Admin() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("arora_admin_token"));
  const [view, setView]   = useState<View>("dashboard");

  const handleLogin = (t: string) => {
    localStorage.setItem("arora_admin_token", t);
    setToken(t);
  };

  const handleLogout = () => {
    localStorage.removeItem("arora_admin_token");
    setToken(null);
  };

  if (!token) return <LoginScreen onLogin={handleLogin} />;

  return (
    <div className="h-screen flex flex-col overflow-hidden text-white"
      style={{ background: "#050510", fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Top bar */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-white/5 flex-shrink-0"
        style={{ background: "rgba(255,255,255,0.02)", backdropFilter: "blur(10px)" }}>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold"
            style={{ background: "linear-gradient(135deg,#a78bfa,#f472b6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Arora Admin Panel
          </span>
          <span className="text-white/20 text-xs">v1.0</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
          <span className="text-xs text-white/30">Live</span>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar view={view} setView={setView} onLogout={handleLogout} />
        <main className="flex-1 flex overflow-hidden">
          {view === "dashboard" && <DashboardView token={token} />}
          {view === "users"     && <UsersView     token={token} />}
          {view === "behaviour" && <BehaviourView token={token} />}
        </main>
      </div>
    </div>
  );
}
