import { afterEach, expect, it, vi } from "vitest";

const generate = vi.hoisted(() => vi.fn(async () => { throw new Error("503"); }));
vi.mock("../lib/gemini.ts", () => ({ generate }));
const { POST } = await import("../app/api/check/route.ts");
const post = async (country: string) =>
  (await POST(new Request("http://x/api/check", { method: "POST", headers: { "x-vercel-ip-country": country }, body: JSON.stringify({ message: "I want a small website for my shop." }) }))).text();
afterEach(() => generate.mockClear());

it("never sends text to the AI from a region where Google's free plan is not allowed", async () => {
  const text = await post("DE");
  expect(generate).not.toHaveBeenCalled();
  expect(JSON.parse(text).draft.mode).toBe("manual");
});
it("uses the AI elsewhere", async () => {
  await post("IN");
  expect(generate).toHaveBeenCalled();
});
