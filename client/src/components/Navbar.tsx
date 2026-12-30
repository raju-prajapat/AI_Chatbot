import { Link } from "wouter";
import { Sparkles, MessageCircle } from "lucide-react";
import { useState, useEffect } from "react";

export function Navbar() {
  const [botLink, setBotLink] = useState("https://t.me");

  useEffect(() => {
    fetch("/api/bot/link")
      .then(r => r.json())
      .then(d => { if (d.link) setBotLink(d.link); })
      .catch(() => {});
  }, []);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 px-4 py-4">
      <div className="max-w-6xl mx-auto">
        <div className="glass-panel rounded-full px-6 py-3 flex items-center justify-between">
          <Link href="/home" className="flex items-center gap-2 group cursor-pointer">
            <div className="bg-primary/10 p-2 rounded-full group-hover:bg-primary/20 transition-colors">
              <Sparkles className="w-6 h-6 text-primary" />
            </div>
            <span className="font-display text-2xl font-bold bg-gradient-to-r from-primary to-purple-500 bg-clip-text text-transparent">
              Arora
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-8 font-medium text-muted-foreground">
            <a href="#features" className="hover:text-primary transition-colors">Features</a>
            <a href="#about" className="hover:text-primary transition-colors">About</a>
            <a href="#creator" className="hover:text-primary transition-colors">Creator</a>
          </div>

          <a
            href={botLink}
            target="_blank"
            rel="noopener noreferrer"
            className="
              hidden sm:flex items-center gap-2 px-6 py-2.5 rounded-full font-bold
              bg-gradient-to-r from-primary to-purple-500 text-white
              shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/40
              hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300
            "
          >
            <MessageCircle className="w-5 h-5" />
            <span>Chat Now</span>
          </a>
        </div>
      </div>
    </nav>
  );
}
