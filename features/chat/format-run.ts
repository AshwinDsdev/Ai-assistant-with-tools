const TOOL_LABEL: Record<string, string> = {
  get_current_weather: "Weather",
  calculate_expression: "Calculator",
  run_db_select: "Database",
};

export function labelForToolName(toolName: string): string {
  return TOOL_LABEL[toolName] ?? toolName;
}

function truncate(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function summarizeToolInput(toolName: string, input: unknown): string {
  if (!input || typeof input !== "object") {
    return "";
  }
  const record = input as Record<string, unknown>;
  if (toolName === "get_current_weather") {
    const location = record.location;
    return typeof location === "string" ? truncate(location, 80) : "";
  }
  if (toolName === "calculate_expression") {
    const expression = record.expression;
    return typeof expression === "string" ? truncate(expression, 120) : "";
  }
  if (toolName === "run_db_select") {
    const sql = record.sql;
    return typeof sql === "string" ? truncate(sql.replace(/\s+/g, " "), 160) : "";
  }
  return truncate(JSON.stringify(input), 200);
}

type WeatherOut = {
  location?: string;
  temperatureC?: number;
  condition?: string;
};

type CalcOut = {
  value?: number;
  expression?: string;
};

type DbOut = {
  rowCount?: number;
};

export function summarizeToolOutput(toolName: string, output: unknown): string {
  if (!output || typeof output !== "object") {
    return "Done.";
  }
  if (toolName === "get_current_weather") {
    const o = output as WeatherOut;
    const place = typeof o.location === "string" ? o.location : "Location";
    const temp =
      typeof o.temperatureC === "number" ? `${o.temperatureC}°C` : "—";
    const cond =
      typeof o.condition === "string" ? o.condition : "conditions unknown";
    return `${place} · ${temp} · ${cond}`;
  }
  if (toolName === "calculate_expression") {
    const o = output as CalcOut;
    const v = typeof o.value === "number" ? String(o.value) : "—";
    return `Result = ${v}`;
  }
  if (toolName === "run_db_select") {
    const o = output as DbOut;
    const n = typeof o.rowCount === "number" ? o.rowCount : 0;
    return `${n} row${n === 1 ? "" : "s"} returned`;
  }
  return truncate(JSON.stringify(output), 240);
}

export function summarizeError(error: unknown): string {
  if (error instanceof Error) return truncate(error.message, 240);
  if (typeof error === "string") return truncate(error, 240);
  return "Tool failed.";
}

export type RunActivityItem =
  | {
      kind: "model";
      step: number;
      finishReason: string;
    }
  | {
      kind: "tool";
      step: number;
      toolName: string;
      inputLine: string;
      resultLine: string;
      ok: boolean;
    };

type StepLike = {
  stepNumber: number;
  finishReason: string;
  toolCalls: ReadonlyArray<{
    toolCallId: string;
    toolName: string;
    input: unknown;
  }>;
  toolResults: ReadonlyArray<{
    toolCallId: string;
    toolName: string;
    output: unknown;
  }>;
};

export function buildActivityFromSteps(steps: readonly StepLike[]): RunActivityItem[] {
  const out: RunActivityItem[] = [];

  for (const step of steps) {
    out.push({
      kind: "model",
      step: step.stepNumber,
      finishReason: step.finishReason,
    });

      const resultsById = new Map(
        step.toolResults.map((tr) => [tr.toolCallId, tr]),
      );

      for (const call of step.toolCalls) {
        const tr = resultsById.get(call.toolCallId);
        const inputLine = summarizeToolInput(call.toolName, call.input);
        const resultLine = tr
          ? summarizeToolOutput(tr.toolName, tr.output)
          : "No result recorded.";
        out.push({
          kind: "tool",
          step: step.stepNumber,
          toolName: call.toolName,
          inputLine,
          resultLine,
          ok: tr !== undefined,
        });
      }
  }

  return out;
}
