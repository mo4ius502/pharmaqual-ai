"use client";

import { useState, useRef, useEffect, FormEvent, KeyboardEvent } from "react";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  {
    title: "BPF & BPL",
    prompt: "Explique la différence entre les BPF et les BPL avec un exemple industriel concret.",
  },
  {
    title: "Étude de cas OOS",
    prompt: "Propose-moi une étude de cas pratique sur un résultat OOS (Out Of Specification) en contrôle qualité HPLC et la démarche d'investigation.",
  },
  {
    title: "Générer un QCM",
    prompt: "Génère un QCM de 4 questions sur la validation des méthodes analytiques (ICH Q2) avec le corrigé détaillé à la fin.",
  },
  {
    title: "AMDEC & CAPA",
    prompt: "Comment utiliser les outils AMDEC et CAPA pour gérer un risque de contamination microbiologique en salle blanche ?",
  },
];

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Countdown timer when blocked by HTTP 429 rate limit
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isLoading || cooldown > 0) return;

    setError(null);
    const previousMessages = messages;
    const updatedMessages: Message[] = [
      ...previousMessages,
      { role: "user", content: trimmed },
    ];
    setMessages(updatedMessages);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updatedMessages }),
      });

      const rawText = await res.text();
      let data: { reply?: string; error?: string } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(
          res.status === 404
            ? "Route /api/chat introuvable (404). Vérifiez que app/api/chat/route.ts est déployé."
            : `Réponse invalide du serveur (HTTP ${res.status}). Vérifiez les logs Vercel.`
        );
      }

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("Retry-After")) || 60;
        setCooldown(retryAfter);
        setError(data.error || "Limite de requêtes atteinte. Patientez un instant.");
        setMessages(previousMessages);
        setInput(trimmed);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || `Erreur serveur (HTTP ${res.status}).`);
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply || "Aucune réponse reçue." },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossible de contacter PharmaQual AI."
      );
      setMessages(previousMessages);
      setInput(trimmed);
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900 dark:bg-black dark:text-zinc-100 font-sans">
      {/* Minimal Next.js-style Header */}
      <header className="sticky top-0 z-10 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-black/80 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="h-6 w-6 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-xs font-bold">
              P
            </span>
            <span className="font-semibold tracking-tight text-sm">
              PharmaQual AI
            </span>
            <span className="hidden sm:inline-block text-[11px] px-2 py-0.5 rounded-full border border-zinc-200 dark:border-zinc-800 text-zinc-500">
              Master Bio &amp; Qualité
            </span>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="text-xs px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            >
              Nouvelle session
            </button>
          )}
        </div>
      </header>

      {/* Main Chat Container */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 flex flex-col">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-12">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mb-3">
              PharmaQual AI
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mb-8">
              Assistant spécialisé en contrôle qualité pharmaceutique : BPF, BPL,
              normes ISO, validation analytique, OOS, AMDEC et CAPA.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl text-left">
              {QUICK_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => sendMessage(item.prompt)}
                  disabled={cooldown > 0}
                  className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-all disabled:opacity-50"
                >
                  <div className="text-sm font-medium mb-1">{item.title}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">
                    {item.prompt}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6 pb-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 px-4 py-3 text-sm text-zinc-500">
                  Analyse en cours...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </main>

      {/* Bottom Input Bar */}
      <footer className="sticky bottom-0 bg-white/90 dark:bg-black/90 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-3xl mx-auto px-4 py-3">
          {error && (
            <div className="mb-2.5 text-xs px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400">
              {error}
              {cooldown > 0 ? ` (${cooldown}s restantes)` : ""}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={cooldown > 0}
              placeholder={
                cooldown > 0
                  ? `Limite atteinte. Réessayez dans ${cooldown}s...`
                  : "Posez une question sur les BPF, ISO, HPLC, AMDEC..."
              }
              className="flex-1 resize-none rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-400 dark:focus:border-zinc-600 transition-colors disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim() || cooldown > 0}
              className="h-10 px-4 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-40"
            >
              Envoyer
            </button>
          </form>

          <p className="mt-2 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
            Accès libre sans connexion · Limité à 20 requêtes / minute par utilisateur
          </p>
        </div>
      </footer>
    </div>
  );
}