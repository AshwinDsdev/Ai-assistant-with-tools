import { tool } from "ai";
import { z } from "zod";

import { evaluateArithmetic } from "@/lib/calculator/evaluate-arithmetic";
import { runReadOnlySelect } from "@/lib/db/app-database";
import { fetchCurrentWeather } from "@/lib/weather/open-meteo";

export function createAssistantTools() {
  return {
    get_current_weather: tool({
      description:
        "Gets the current weather (temperature, feels-like, humidity, wind, short condition) for a city or place name.",
      inputSchema: z.object({
        location: z
          .string()
          .min(1)
          .describe('City or place name, e.g. "Tokyo" or "New York".'),
      }),
      execute: async ({ location }, { abortSignal }) => {
        console.log(`[Tool Called] get_current_weather | Location: ${location}`);
        return await fetchCurrentWeather(location, abortSignal);
      },
    }),
    calculate_expression: tool({
      description:
        "Evaluates a basic arithmetic expression using +, -, *, /, parentheses, and decimal numbers only.",
      inputSchema: z.object({
        expression: z
          .string()
          .min(1)
          .describe('Arithmetic expression, e.g. "((12 + 4) * 2) / 8".'),
      }),
      execute: async ({ expression }) => {
        console.log(`[Tool Called] calculate_expression | Expression: ${expression}`);
        const value = evaluateArithmetic(expression);
        return { value, expression };
      },
    }),
    run_db_select: tool({
      description:
        "Runs one read-only SELECT query against the local demo SQLite database. Prefer querying the notes table.",
      inputSchema: z.object({
        sql: z
          .string()
          .min(1)
          .max(4000)
          .describe(
            'Single SELECT statement, e.g. SELECT id, title, body FROM notes LIMIT 10',
          ),
      }),
      execute: async ({ sql }) => {
        console.log(`[Tool Called] run_db_select | SQL: ${sql}`);
        const { rows } = runReadOnlySelect(sql);
        return { rows, rowCount: rows.length };
      },
    }),
  };
}
