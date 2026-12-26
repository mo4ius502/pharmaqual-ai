"use client";

import { useState, useRef, useEffect, FormEvent, KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  {
    title: "BPF & BPL",
    prompt:
      "Explique la différence entre les BPF et les BPL avec un exemple industriel concret.",
  },
  {
    title: "Étude de cas OOS",
    prompt:
      "Propose-moi une étude de cas pratique sur un résultat OOS (Out Of Specification) en contrôle qualité HPLC et la démarche d'investigation.",
  },
  {
    title: "Générer un QCM",
    prompt:
      "Génère un QCM de 4 questions sur la validation des méthodes analytiques (ICH Q2) avec le corrigé détaillé à la fin.",
  },
  {
    title: "AMDEC & CAPA",
    prompt:
      "Comment utiliser les outils AMDEC et CAPA pour gérer un risque de contamination microbiologique en salle blanche ?",
  },
];

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Auto-resize textarea up to a comfortable max height on all screens
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input]);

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
        setError(
          data.error || "Limite de requêtes atteinte. Patientez un instant."
        );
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
        err instanceof Error
          ? err.message
          : "Impossible de contacter pharmaqual-ai."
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
    <div className="min-h-dvh flex flex-col overflow-x-hidden bg-zinc-50 text-zinc-900 dark:bg-[#09090b] dark:text-zinc-100 font-sans antialiased">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-zinc-200 dark:border-zinc-800 bg-white/85 dark:bg-[#09090b]/85 backdrop-blur-md">
        <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="h-7 w-7 shrink-0 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-xs font-bold">
              P
            </span>
            <span className="font-semibold tracking-tight text-sm sm:text-base truncate">
              pharmaqual-ai
            </span>
            <span className="hidden md:inline-block shrink-0 text-xs px-2.5 py-0.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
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
              className="shrink-0 min-h-[38px] text-xs font-medium px-3 sm:px-3.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <span className="sm:hidden">Nouveau</span>
              <span className="hidden sm:inline">Nouvelle session</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Chat Area */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-5 py-5 sm:py-8 flex flex-col">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-6 sm:py-12">
            <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight mb-2.5 sm:mb-3">
              pharmaqual-ai
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300 max-w-lg mb-6 sm:mb-9 px-1">
              Assistant spécialisé en contrôle qualité pharmaceutique : BPF, BPL,
              normes ISO, validation analytique, OOS, AMDEC et CAPA.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5 w-full max-w-2xl text-left">
              {QUICK_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => sendMessage(item.prompt)}
                  disabled={cooldown > 0}
                  className="min-h-[64px] p-3.5 sm:p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-zinc-50 dark:hover:bg-zinc-900 active:scale-[0.99] transition-all disabled:opacity-50"
                >
                  <div className="text-sm font-semibold mb-1 text-zinc-900 dark:text-zinc-100">
                    {item.title}
                  </div>
                  <div className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 line-clamp-2">
                    {item.prompt}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-6 pb-4 sm:pb-6">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role === "user" ? (
                  <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 text-[15px] leading-relaxed bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium whitespace-pre-wrap break-words shadow-sm">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full sm:max-w-[92%] min-w-0 rounded-2xl px-4 sm:px-6 py-3.5 sm:py-5 text-sm sm:text-[15px] leading-6 sm:leading-7 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-zinc-800 dark:text-zinc-100 break-words shadow-sm">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({ children }) => (
                          <h1 className="text-lg sm:text-xl font-semibold mt-4 sm:mt-5 mb-2 first:mt-0 text-zinc-900 dark:text-white">
                            {children}
                          </h1>
                        ),
                        h2: ({ children }) => (
                          <h2 className="text-base sm:text-lg font-semibold mt-4 sm:mt-5 mb-2 first:mt-0 text-zinc-900 dark:text-white">
                            {children}
                          </h2>
                        ),
                        h3: ({ children }) => (
                          <h3 className="text-sm sm:text-base font-semibold mt-3.5 mb-1.5 first:mt-0 text-zinc-900 dark:text-zinc-100">
                            {children}
                          </h3>
                        ),
                        p: ({ children }) => (
                          <p className="mb-3 sm:mb-3.5 last:mb-0">{children}</p>
                        ),
                        ul: ({ children }) => (
                          <ul className="list-disc pl-5 sm:pl-6 mb-3.5 sm:mb-4 space-y-1.5 sm:space-y-2 marker:text-zinc-400 dark:marker:text-zinc-500">
                            {children}
                          </ul>
                        ),
                        ol: ({ children }) => (
                          <ol className="list-decimal pl-5 sm:pl-6 mb-3.5 sm:mb-4 space-y-1.5 sm:space-y-2 marker:text-zinc-400 dark:marker:text-zinc-500">
                            {children}
                          </ol>
                        ),
                        li: ({ children }) => (
                          <li className="pl-0.5 sm:pl-1">{children}</li>
                        ),
                        strong: ({ children }) => (
                          <strong className="font-semibold text-zinc-950 dark:text-white">
                            {children}
                          </strong>
                        ),
                        blockquote: ({ children }) => (
                          <blockquote className="border-l-2 border-zinc-300 dark:border-zinc-600 pl-3 sm:pl-4 my-3 sm:my-4 text-zinc-600 dark:text-zinc-300 italic">
                            {children}
                          </blockquote>
                        ),
                        code: ({ children, className }) => {
                          const isBlock = Boolean(className);
                          return isBlock ? (
                            <code className="block overflow-x-auto rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3 my-3 text-xs sm:text-sm font-mono">
                              {children}
                            </code>
                          ) : (
                            <code className="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[13px] font-mono text-zinc-900 dark:text-zinc-100 break-words">
                              {children}
                            </code>
                          );
                        },
                        table: ({ children }) => (
                          <div className="overflow-x-auto -mx-1 px-1 my-3 sm:my-4">
                            <table className="w-full min-w-[420px] text-xs sm:text-sm border-collapse border border-zinc-200 dark:border-zinc-700">
                              {children}
                            </table>
                          </div>
                        ),
                        th: ({ children }) => (
                          <th className="border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2.5 sm:px-3 py-1.5 sm:py-2 text-left font-semibold whitespace-nowrap">
                            {children}
                          </th>
                        ),
                        td: ({ children }) => (
                          <td className="border border-zinc-200 dark:border-zinc-700 px-2.5 sm:px-3 py-1.5 sm:py-2">
                            {children}
                          </td>
                        ),
                        hr: () => (
                          <hr className="my-4 sm:my-5 border-zinc-200 dark:border-zinc-800" />
                        ),
                      }}
                    >
                      {msg.content}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 px-4 sm:px-5 py-3 text-sm text-zinc-500 dark:text-zinc-400">
                  Analyse en cours...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </main>

      {/* Bottom Input Bar */}
      <footer className="sticky bottom-0 z-10 bg-white/90 dark:bg-[#09090b]/90 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 pt-2.5 sm:pt-3.5">
          {error && (
            <div className="mb-2 text-xs px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300">
              {error}
              {cooldown > 0 ? ` (${cooldown}s restantes)` : ""}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-end gap-2 sm:gap-2.5">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={cooldown > 0}
              placeholder={
                cooldown > 0
                  ? `Limite atteinte (${cooldown}s)...`
                  : "Posez une question (BPF, ISO, HPLC...)"
              }
              className="flex-1 min-w-0 min-h-[48px] max-h-36 resize-none rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3.5 sm:px-4 py-3 text-base sm:text-[15px] leading-5 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-zinc-500 dark:focus:border-zinc-400 transition-colors disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim() || cooldown > 0}
              className="shrink-0 min-h-[48px] min-w-[48px] px-4 sm:px-5 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40"
            >
              Envoyer
            </button>
          </form>

          <p className="mt-2 text-center text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
            Accès libre sans connexion · 20 req/min max
          </p>
        </div>
      </footer>
    </div>
  );
}