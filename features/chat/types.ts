import type { RunActivityItem } from "@/features/chat/format-run";

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  activity?: RunActivityItem[];
};
