import { z } from "zod";

const serverEnvSchema = z.object({
  MISTRAL_API_KEY: z.string().min(1),
  MISTRAL_MODEL: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema> & {
  MISTRAL_MODEL: string;
};

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("Server environment is invalid. Set MISTRAL_API_KEY.");
  }

  return {
    MISTRAL_API_KEY: parsed.data.MISTRAL_API_KEY,
    MISTRAL_MODEL: parsed.data.MISTRAL_MODEL ?? "mistral-small-latest",
  };
}
