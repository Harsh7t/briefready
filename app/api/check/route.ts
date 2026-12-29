import { generate } from "../../../lib/gemini.ts";
import { check } from "../../../lib/pipeline.ts";
import { type CheckEvent, MAX_CHARS } from "../../../lib/schema.ts";

export const maxDuration = 120;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const message = body && typeof body === "object" && "message" in body ? body.message : null;
  if (typeof message !== "string" || !message.trim()) return Response.json({ error: "empty" }, { status: 400 });
  if (message.length > MAX_CHARS) return Response.json({ error: "too long" }, { status: 413 });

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
