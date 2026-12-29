// The only file that knows which AI provider we use.
import { GoogleGenAI } from "@google/genai";

export type Generate = (call: { system: string; input: string; schema: object; signal: AbortSignal }) => Promise<string>;

export const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
let client: GoogleGenAI | undefined;

export const generate: Generate = async ({ system, input, schema, signal }) => {
  if (!process.env.GEMINI_API_KEY) throw new Error("no key");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const result = await client.interactions.create(
    {
      model: MODEL,
      // The API keeps requests for 55 days unless this is false. Our privacy note depends on it.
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
