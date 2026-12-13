"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Bot,
  ExternalLink,
  KeyRound,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { AiChatMessage, AiStatus, OrgRole } from "@/lib/types";
import { Drawer } from "@/components/ui";

const SUGGESTIONS = [
  "Who is waiting for approval?",
  "مين مستني موافقة حالياً؟",
  "Summarize upcoming events & attendance",
  "Show ministries and leaders",
  "ملخص الكنيسة الأسبوع ده",
];

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  orgName: string;
  myRole: OrgRole;
}

export function AiAssistantDrawer({
  open,
  onClose,
  slug,
  orgName,
  myRole,
}: AiAssistantDrawerProps) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showKeyGuide, setShowKeyGuide] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .getAiStatus(slug)
      .then((res) => {
        if (!cancelled) setStatus(res);
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, slug]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const nextHistory: AiChatMessage[] = [
      ...messages,
      { role: "user", text: trimmed },
    ];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const res = await api.aiChat(slug, {
        message: trimmed,
        history: messages.slice(-8),
      });
      setMessages((prev) => [...prev, { role: "assistant", text: res.reply }]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not reach Taxis AI.";
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Error: ${msg}` },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Taxis AI Assistant"
      subtitle={`RBAC-scoped live insights for ${orgName} (${myRole})`}
      widthClass="max-w-md"
      badge={
        status ? (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
              status.configured
                ? "bg-success-soft text-success"
                : "bg-brand-soft text-brand-ink"
            }`}
          >
            <Sparkles className="w-3 h-3" />
            {status.configured ? status.model : "Live Preview"}
          </span>
        ) : null
      }
    >
      <div className="flex flex-col h-full -m-6">
        {/* Free Gemini Key Setup Strip (shown when GEMINI_API_KEY is not set) */}
        {status && !status.configured && (
          <div className="px-5 py-3 bg-page border-b border-line text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-secondary font-medium flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-brand" />
                Running on live DB preview (free Gemini key optional)
              </span>
              <button
                type="button"
                onClick={() => setShowKeyGuide((v) => !v)}
                className="text-brand font-semibold hover:underline cursor-pointer shrink-0"
              >
                {showKeyGuide ? "Hide" : "Connect Gemini"}
              </button>
            </div>
            {showKeyGuide && (
              <div className="mt-2.5 p-3 rounded-control bg-surface border border-line space-y-1.5 text-[11px] text-ink-secondary">
                <p>
                  1. Get a free API key from{" "}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand font-semibold inline-flex items-center gap-0.5 hover:underline"
                  >
                    Google AI Studio
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </p>
                <p>
                  2. Add{" "}
                  <code className="px-1.5 py-0.5 rounded bg-subtle font-mono text-ink">
                    GEMINI_API_KEY=&quot;your-key&quot;
                  </code>{" "}
                  to <code className="font-mono">backend/.env</code> and restart
                  the backend.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-5 pt-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-control bg-brand-soft text-brand flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">
                    Ask anything about {orgName}
                  </p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Answers in English or Arabic using live PostgreSQL data,
                    strictly respecting your {myRole} permissions.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Try asking
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="text-left text-xs px-3 py-2 rounded-control bg-page hover:bg-brand-soft hover:text-brand-ink border border-line hover:border-brand/30 text-ink-secondary transition cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-danger transition cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear chat
                </button>
              </div>
              {messages.map((msg, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    dir="auto"
                    className={`max-w-[88%] rounded-card px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-brand text-ink-inverse"
                        : "bg-page border border-line text-ink"
                    }`}
                  >
                    {msg.text}
                  </div>
                </motion.div>
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />
                  <span>Thinking with live church data…</span>
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-line bg-surface shrink-0"
        >
          <div className="flex items-center gap-2 p-1.5 rounded-card bg-page border border-line focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15 transition">
            <input
              type="text"
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in English or Arabic…"
              className="flex-1 bg-transparent px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="p-2 rounded-control bg-brand hover:bg-brand-hover text-ink-inverse transition disabled:opacity-40 cursor-pointer shrink-0"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </form>
      </div>
    </Drawer>
  );
}
