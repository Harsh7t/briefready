import { generate } from "../../../lib/gemini.ts";
import { blankDraft } from "../../../lib/label.ts";
import { check } from "../../../lib/pipeline.ts";
import { type CheckEvent, MAX_CHARS } from "../../../lib/schema.ts";

export const maxDuration = 120;

// Google's terms allow only its paid plan for visitors in the EEA, Switzerland and the UK. We use the free plan, so they get
// the version without AI. Vercel sets this header. https://ai.google.dev/gemini-api/terms
const PAID_ONLY = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB".split(" "));

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const message = body && typeof body === "object" && "message" in body ? body.message : null;
  if (typeof message !== "string" || !message.trim()) return Response.json({ error: "empty" }, { status: 400 });
  if (message.length > MAX_CHARS) return Response.json({ error: "too long" }, { status: 413 });

  if (PAID_ONLY.has(request.headers.get("x-vercel-ip-country") ?? "")) {
    const draft = blankDraft(message, "manual", ["The AI check is not offered in your region, so this text was not sent to it. You can still mark what the client said and build the brief yourself."]);
    return new Response(JSON.stringify({ type: "result", draft } satisfies CheckEvent) + "\n", { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (e: CheckEvent | { type: "unavailable" }) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {} // the visitor left
      };
      try {
        send({ type: "result", draft: await check(message, generate, (step, status) => send({ type: "step", step, status }), request.signal) });
      } catch (e) {
        // Only the kind of error is logged. Never the message, and never the provider's error text, which may repeat it.
        console.error("check failed", e instanceof Error ? e.name : "unknown", (e as { statusCode?: number })?.statusCode ?? "");
        send({ type: "unavailable" });
      }
      try {
        controller.close();
      } catch {}
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
