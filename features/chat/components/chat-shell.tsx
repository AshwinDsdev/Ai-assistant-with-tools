"use client";

import {
  ArrowUp,
  Bot,
  Calculator,
  Check,
  Cloud,
  Database,
  Loader2,
  Sparkles,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import { nanoid } from "nanoid";
import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { labelForToolName } from "@/features/chat/format-run";
import { parseStreamLine, type ChatStreamEvent } from "@/features/chat/stream-protocol";
import { cn } from "@/lib/utils";

import type { ChatMessage } from "@/features/chat/types";

const MAX_COMPOSER_LINES = 6;
const LINE_HEIGHT_PX = 22;
const COMPOSER_MIN_HEIGHT_PX = LINE_HEIGHT_PX + 20;
const COMPOSER_MAX_HEIGHT_PX = LINE_HEIGHT_PX * MAX_COMPOSER_LINES + 20;

type ChatApiErr = {
  error: string;
};

function isChatApiErr(value: unknown): value is ChatApiErr {
  if (!value || typeof value !== "object") return false;
  return typeof (value as ChatApiErr).error === "string";
}

function toolIcon(toolName: string) {
  if (toolName === "get_current_weather") return Cloud;
  if (toolName === "calculate_expression") return Calculator;
  if (toolName === "run_db_select") return Database;
  return Wrench;
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const hasActivity =
    message.role === "assistant" &&
    message.activity &&
    message.activity.length > 0;

  return (
    <div
      className={cn(
        "flex w-full gap-3",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      {!isUser ? (
        <div
          className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-muted/40 text-muted-foreground shadow-xs"
          aria-hidden
        >
          <Bot className="size-4" strokeWidth={1.75} />
        </div>
      ) : null}
      <div className="max-w-[min(100%,28rem)] space-y-2">
        <div
          className={cn(
            "px-4 py-3 text-[15px] leading-relaxed shadow-xs",
            isUser
              ? "rounded-2xl rounded-br-md bg-foreground text-background"
              : "rounded-2xl rounded-bl-md border border-border/80 bg-card text-card-foreground",
          )}
        >
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
        {hasActivity ? (
          <details className="group rounded-xl border border-border/70 bg-muted/25 text-[13px] text-muted-foreground">
            <summary className="cursor-pointer list-none px-3 py-2 font-medium text-foreground/80 transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2">
                <Wrench className="size-3 text-muted-foreground" />
                Run details
                <span className="text-xs font-normal text-muted-foreground">
                  (tools & model steps)
                </span>
              </span>
            </summary>
            <div className="space-y-2 border-t border-border/60 px-3 py-2 font-mono text-[12px] leading-relaxed">
              {message.activity?.map((row, idx) =>
                row.kind === "model" ? (
                  <div
                    key={`${message.id}-m-${idx}`}
                    className="flex flex-wrap gap-x-2 gap-y-0.5 text-muted-foreground"
                  >
                    <span className="text-foreground/70">Step {row.step}</span>
                    <span>·</span>
                    <span>model finished ({row.finishReason})</span>
                  </div>
                ) : (
                  <div
                    key={`${message.id}-t-${idx}`}
                    className="space-y-0.5 rounded-lg bg-background/60 px-2 py-1.5 ring-1 ring-border/50"
                  >
                    <div className="text-foreground/80">
                      {labelForToolName(row.toolName)}
                    </div>
                    {row.inputLine ? (
                      <div className="text-muted-foreground">
                        in: {row.inputLine}
                      </div>
                    ) : null}
                    <div
                      className={cn(
                        row.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
                      )}
                    >
                      out: {row.resultLine}
                    </div>
                  </div>
                ),
              )}
            </div>
          </details>
        ) : null}
      </div>
      {isUser ? (
        <div
          className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-muted/40 text-muted-foreground shadow-xs"
          aria-hidden
        >
          <UserRound className="size-4" strokeWidth={1.75} />
        </div>
      ) : null}
    </div>
  );
}

type RunLogRow =
  | { id: string; kind: "step"; stepNumber: number }
  | {
      id: string;
      kind: "tool-start";
      toolName: string;
      inputSummary: string;
      stepNumber?: number;
    }
  | {
      id: string;
      kind: "tool-finish";
      toolName: string;
      ok: boolean;
      summary: string;
      durationMs?: number;
      stepNumber?: number;
    };

function RunProgressPanel({ rows }: { rows: RunLogRow[] }) {
  return (
    <div className="flex w-full gap-3 justify-start">
      <div
        className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-muted/40 text-muted-foreground shadow-xs"
        aria-hidden
      >
        <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
      </div>
      <div className="max-w-[min(100%,28rem)] flex-1 overflow-hidden rounded-2xl rounded-bl-md border border-border/80 bg-card shadow-xs ring-1 ring-black/[0.03] dark:ring-white/[0.06]">
        <div className="border-b border-border/60 bg-muted/30 px-4 py-2.5">
          <p className="text-[13px] font-medium text-foreground">Working</p>
          <p className="text-[12px] text-muted-foreground">
            Live steps from the server — you will see tools appear here when the
            model invokes them.
          </p>
        </div>
        <div className="max-h-44 space-y-2 overflow-y-auto px-4 py-3">
          {rows.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              Contacting the model…
            </p>
          ) : (
            rows.map((row) => {
              if (row.kind === "step") {
                return (
                  <div
                    key={row.id}
                    className="flex items-start gap-2 text-[13px] text-muted-foreground"
                  >
                    <Sparkles className="mt-0.5 size-3 shrink-0 text-foreground/50" />
                    <span>
                      Model step <span className="font-mono">{row.stepNumber}</span>{" "}
                      — generating a plan or answer…
                    </span>
                  </div>
                );
              }

              if (row.kind === "tool-start") {
                const Icon = toolIcon(row.toolName);
                return (
                  <div
                    key={row.id}
                    className="flex items-start gap-2 text-[13px] text-muted-foreground"
                  >
                    <Icon className="mt-0.5 size-3 shrink-0 text-foreground/60" />
                    <span>
                      <span className="font-medium text-foreground/90">
                        {labelForToolName(row.toolName)}
                      </span>
                      {row.inputSummary ? (
                        <>
                          {" "}
                          <span className="text-muted-foreground">·</span>{" "}
                          <span className="text-foreground/80">
                            {row.inputSummary}
                          </span>
                        </>
                      ) : null}
                      <span className="block text-[11px] text-muted-foreground/90">
                        Running tool…
                      </span>
                    </span>
                  </div>
                );
              }

              const Icon = toolIcon(row.toolName);
              return (
                <div
                  key={row.id}
                  className="flex items-start gap-2 text-[13px]"
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background">
                    {row.ok ? (
                      <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <X className="size-3 text-red-600 dark:text-red-400" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground/90">
                      <Icon className="size-3 text-foreground/60" />
                      {labelForToolName(row.toolName)}
                      {typeof row.durationMs === "number" ? (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          ({row.durationMs} ms)
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                      {row.summary}
                    </span>
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi — I can answer general questions, or use tools for:\n\n• Current weather for a place\n• Basic arithmetic expressions\n• Read-only SQL SELECT on the local demo `notes` table\n\nTry: “Weather in Chennai”, “Calculate (18 + 6) / 4”, or “Run SELECT title, body FROM notes LIMIT 5”.\n\nWhile you wait, the **Working** card shows live tool activity from the server.",
};

export function ChatShell() {
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    WELCOME_MESSAGE,
  ]);
  const [draft, setDraft] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [runLog, setRunLog] = React.useState<RunLogRow[]>([]);
  const isSendingRef = React.useRef(false);
  const scrollAnchorRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const trimmedDraft = draft.trim();
  const canSend = trimmedDraft.length > 0 && !isSending;

  const scrollToBottom = React.useCallback(() => {
    scrollAnchorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, []);

  React.useEffect(() => {
    scrollToBottom();
  }, [messages, runLog, isSending, scrollToBottom]);

  const resizeComposer = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const next = Math.min(
      Math.max(el.scrollHeight, COMPOSER_MIN_HEIGHT_PX),
      COMPOSER_MAX_HEIGHT_PX,
    );
    el.style.height = `${next}px`;
  }, []);

  React.useEffect(() => {
    resizeComposer();
  }, [draft, resizeComposer]);

  const appendStreamEvent = React.useCallback((event: ChatStreamEvent) => {
    if (event.type === "started") {
      setRunLog([]);
      return;
    }
    if (event.type === "step") {
      setRunLog((prev) => [
        ...prev,
        { id: nanoid(), kind: "step", stepNumber: event.stepNumber },
      ]);
      return;
    }
    if (event.type === "tool-start") {
      setRunLog((prev) => [
        ...prev,
        {
          id: nanoid(),
          kind: "tool-start",
          toolName: event.toolName,
          inputSummary: event.inputSummary,
          stepNumber: event.stepNumber,
        },
      ]);
      return;
    }
    if (event.type === "tool-finish") {
      setRunLog((prev) => [
        ...prev,
        {
          id: nanoid(),
          kind: "tool-finish",
          toolName: event.toolName,
          ok: event.ok,
          summary: event.summary,
          durationMs: event.durationMs,
          stepNumber: event.stepNumber,
        },
      ]);
      return;
    }
  }, []);

  const sendMessage = React.useCallback(async () => {
    if (!trimmedDraft || isSendingRef.current) return;
    isSendingRef.current = true;

    const content = trimmedDraft;
    const userMessage: ChatMessage = {
      id: nanoid(),
      role: "user",
      content,
    };

    const historyForApi = [...messages, userMessage].map(
      ({ role, content: text }) => ({
        role,
        content: text,
      }),
    );

    setMessages((prev) => [...prev, userMessage]);
    setDraft("");
    setIsSending(true);
    setRunLog([]);

    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: historyForApi }),
      });

      if (!response.ok) {
        const data: unknown = await response.json().catch(() => null);
        const message = isChatApiErr(data)
          ? data.error
          : "Unable to complete the request.";
        toast.error(message);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        toast.error("Streaming is not supported in this environment.");
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let sawDone = false;
      let sawError = false;

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const parsed = parseStreamLine(line);
          if (!parsed) continue;

          if (parsed.type === "done") {
            sawDone = true;
            setMessages((prev) => [
              ...prev,
              {
                id: nanoid(),
                role: "assistant",
                content: parsed.message,
                activity: parsed.activity,
              },
            ]);
            continue;
          }

          if (parsed.type === "error") {
            sawError = true;
            toast.error(parsed.message);
            continue;
          }

          appendStreamEvent(parsed);
        }

        if (done) break;
      }

      if (!sawDone && !sawError) {
        toast.error("The assistant response was incomplete. Try again.");
      }
    } catch {
      toast.error("Network error. Check your connection and try again.");
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
      setRunLog([]);
    }
  }, [appendStreamEvent, messages, trimmedDraft]);

  return (
    <div className="flex h-dvh min-h-0 w-full flex-col bg-background">
      <header className="shrink-0 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-muted/70 text-foreground ring-1 ring-border/60">
              <Sparkles className="size-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-foreground">
                Assistant
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {isSending
                  ? "Streaming live tool activity…"
                  : "Mistral + tools (weather, math, read-only SQL)"}
              </p>
            </div>
          </div>
          {isSending ? (
            <Loader2
              className="size-4 shrink-0 animate-spin text-muted-foreground"
              aria-hidden
            />
          ) : null}
        </div>
      </header>

      <section
        className="relative min-h-0 flex-1"
        aria-label="Conversation"
        role="log"
        aria-relevant="additions"
        aria-live="polite"
        aria-busy={isSending}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-8 bg-gradient-to-b from-background to-transparent" />
        <div className="mx-auto flex h-full max-w-3xl flex-col px-4 pb-3 pt-2 sm:px-6">
          <div className="chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain py-6">
            <div className="space-y-5">
              {messages.map((m) => (
                <MessageBubble key={m.id} message={m} />
              ))}
              {isSending ? <RunProgressPanel rows={runLog} /> : null}
              <div ref={scrollAnchorRef} />
            </div>
          </div>

          <div className="shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
            <div className="rounded-2xl border border-border/80 bg-card p-2 shadow-sm ring-1 ring-black/[0.03] dark:ring-white/[0.06]">
              <div className="flex items-end gap-2">
                <label htmlFor="chat-message" className="sr-only">
                  Message
                </label>
                <textarea
                  ref={textareaRef}
                  id="chat-message"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onInput={resizeComposer}
                  placeholder="Message…"
                  rows={1}
                  disabled={isSending}
                  className={cn(
                    "min-h-11 w-full max-h-40 resize-none bg-transparent px-3 py-2.5 text-[15px] leading-[1.375] text-foreground outline-none placeholder:text-muted-foreground/70",
                    "disabled:cursor-not-allowed disabled:opacity-60",
                  )}
                  style={{
                    minHeight: COMPOSER_MIN_HEIGHT_PX,
                    maxHeight: COMPOSER_MAX_HEIGHT_PX,
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    if (e.shiftKey) return;
                    e.preventDefault();
                    void sendMessage();
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="default"
                  className="mb-1 rounded-xl"
                  disabled={!canSend}
                  aria-label="Send message"
                  onClick={() => void sendMessage()}
                >
                  <ArrowUp className="size-4" strokeWidth={2.25} />
                </Button>
              </div>
              <p className="px-3 pb-1 text-[11px] leading-4 text-muted-foreground/80">
                <kbd className="rounded border border-border/70 bg-muted/40 px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                  Enter
                </kbd>{" "}
                to send ·{" "}
                <kbd className="rounded border border-border/70 bg-muted/40 px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                  Shift
                </kbd>
                +
                <kbd className="rounded border border-border/70 bg-muted/40 px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                  Enter
                </kbd>{" "}
                for a new line
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
