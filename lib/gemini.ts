// The only file that knows which AI provider we use.
import { GoogleGenAI } from "@google/genai";

export type Generate = (call: { system: string; input: string; schema: object; signal: AbortSignal; backup?: boolean }) => Promise<string>;

export const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
/** Used for the second try. Each model has its own free limit, so this also helps when the main one is used up. */
export const BACKUP = process.env.GEMINI_BACKUP_MODEL || "gemini-3.1-flash-lite";
let client: GoogleGenAI | undefined;

export const generate: Generate = async ({ system, input, schema, signal, backup }) => {
  if (!process.env.GEMINI_API_KEY) throw new Error("no key");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const result = await client.interactions.create(
    {
      model: backup ? BACKUP : MODEL,
      // Do not ask the API to keep the conversation. On the free plan Google may still keep and review it, and the page says so.
      store: false,
      system_instruction: system,
      input,
      response_format: { type: "text", mime_type: "application/json", schema },
      generation_config: { thinking_level: "low", max_output_tokens: 12000 },
    },
    { signal, retries: { strategy: "none" } },
  );
  return result.output_text ?? "";
};
