import type { RunActivityItem } from "@/features/chat/format-run";

export type ChatStreamEvent =
  | { type: "started" }
  | { type: "step"; stepNumber: number }
  | {
      type: "tool-start";
      stepNumber: number | undefined;
      toolName: string;
      inputSummary: string;
    }
  | {
      type: "tool-finish";
      stepNumber: number | undefined;
      toolName: string;
      ok: boolean;
      summary: string;
      durationMs: number | undefined;
    }
  | {
      type: "done";
      message: string;
      activity: RunActivityItem[];
      finishReason: string | undefined;
    }
  | { type: "error"; message: string };

export function encodeStreamLine(event: ChatStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

export function parseStreamLine(line: string): ChatStreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as ChatStreamEvent;
  } catch {
    return null;
  }
}
