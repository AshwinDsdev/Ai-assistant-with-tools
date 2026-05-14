import { createMistral } from "@ai-sdk/mistral";
import { streamText, stepCountIs, type ModelMessage } from "ai";
import { z } from "zod";

import { createAssistantTools } from "@/features/chat/assistant-tools";
import {
  buildActivityFromSteps,
  summarizeError,
  summarizeToolInput,
  summarizeToolOutput,
} from "@/features/chat/format-run";
import { ASSISTANT_SYSTEM_PROMPT } from "@/features/chat/system-prompt";
import { encodeStreamLine, type ChatStreamEvent } from "@/features/chat/stream-protocol";
import { getServerEnv } from "@/lib/env";

export const runtime = "nodejs";

const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(12000),
      }),
    )
    .min(1)
    .max(40),
});

function toModelMessages(
  messages: z.infer<typeof chatRequestSchema>["messages"],
): ModelMessage[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

export async function POST(request: Request) {
  const json: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  let env: ReturnType<typeof getServerEnv>;
  try {
    env = getServerEnv();
  } catch {
    return Response.json(
      { error: "Server is not configured with MISTRAL_API_KEY." },
      { status: 503 },
    );
  }

  const mistral = createMistral({ apiKey: env.MISTRAL_API_KEY });
  const tools = createAssistantTools();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (event: ChatStreamEvent) => {
        controller.enqueue(encoder.encode(encodeStreamLine(event)));
      };

      try {
        write({ type: "started" });

        const result = streamText({
          model: mistral(env.MISTRAL_MODEL),
          system: ASSISTANT_SYSTEM_PROMPT,
          messages: toModelMessages(parsed.data.messages),
          tools,
          toolChoice: "auto",
          stopWhen: stepCountIs(10),
          temperature: 0.2,
          experimental_onStepStart: ({ stepNumber }) => {
            write({ type: "step", stepNumber });
          },
          experimental_onToolCallStart: ({ toolCall, stepNumber }) => {
            write({
              type: "tool-start",
              stepNumber,
              toolName: toolCall.toolName,
              inputSummary: summarizeToolInput(
                toolCall.toolName,
                toolCall.input,
              ),
            });
          },
          experimental_onToolCallFinish: ({
            toolCall,
            stepNumber,
            success,
            output,
            error,
            durationMs,
          }) => {
            write({
              type: "tool-finish",
              stepNumber,
              toolName: toolCall.toolName,
              ok: success,
              summary: success
                ? summarizeToolOutput(toolCall.toolName, output)
                : summarizeError(error),
              durationMs,
            });
          },
          onFinish: (event) => {
            const message = event.text.trim();
            const activity = buildActivityFromSteps(event.steps);
            if (message.length === 0) {
              write({
                type: "error",
                message: "The model returned an empty response.",
              });
              return;
            }
            write({
              type: "done",
              message,
              activity,
              finishReason: event.finishReason,
            });
          },
        });

        await result.consumeStream();
      } catch {
        write({
          type: "error",
          message: "Unable to complete the request. Try again.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
