import { z } from "zod";
import type { Generate } from "./gemini.ts";
import { assemble, blankDraft, locate } from "./label.ts";
import { CHALLENGE, GUESS, READ } from "./prompts.ts";
import { ChallengeOutput, Conflict, Cover, type Draft, GuessLine, GuessOutput, MissingLine, QuestionDraft, ReadLine, ReadOutput, type Step, type StepStatus, Verdict } from "./schema.ts";
import { countWords, mask } from "./text.ts";

// How long to wait for the main model, then for the backup. All together under the 120 seconds the route allows.
type Waits = [main: number, backup: number];
const FIRST_CALLS: Waits = [25_000, 20_000];
const CHALLENGE_CALL: Waits = [35_000, 30_000];
/** Fewer words than this is "almost empty": nothing worth sending to the AI. */
export const MIN_WORDS = 4;

/** The shape only. Length limits make the format too complex for some models, and Zod checks them here anyway. */
export const toSchema = (s: z.ZodType): object =>
  JSON.parse(JSON.stringify(z.toJSONSchema(s), (k, v) => (["$schema", "minLength", "maxLength", "minItems", "maxItems"].includes(k) ? undefined : v)));

/** Our own clock. The first live run waited over four minutes because the provider's library missed a timeout signal. */
export function within<T>(ms: number, outer: AbortSignal | undefined, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const control = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const stop = () => {
      reject(new Error(outer?.aborted ? "stopped" : "timed out"));
      control.abort();
    };
    const timer = setTimeout(stop, ms);
    outer?.addEventListener("abort", stop, { once: true });
    if (outer?.aborted) stop();
    else work(control.signal).then(resolve, reject);
    control.signal.addEventListener("abort", () => clearTimeout(timer));
  }).finally(() => control.abort());
}

/** Check every element separately, so one bad line does not lose the rest. */
function keepValid<T>(schema: z.ZodType<T>, list: unknown): { good: T[]; bad: number } {
  if (!Array.isArray(list)) throw new Error("not a list");
  const good = list.map((x) => schema.safeParse(x)).filter((r) => r.success).map((r) => r.data);
  return { good, bad: list.length - good.length };
}

type Parsed<T> = { value: T; bad: number };
/** Ask, check the shape, and try the backup model once if anything is broken or late. Then keep the good lines and count the rest. */
async function ask<T>(generate: Generate, call: Omit<Parameters<Generate>[0], "signal" | "backup">, waits: Waits, outer: AbortSignal | undefined, parse: (json: Record<string, unknown>) => Parsed<T>): Promise<Parsed<T>> {
  let best: Parsed<T> | null = null;
  let failure: unknown;
  for (let attempt = 0; attempt < 2 && !outer?.aborted; attempt++) {
    try {
      const got = parse(JSON.parse(await within(waits[attempt], outer, (signal) => generate({ ...call, signal, backup: attempt > 0 }))));
      if (!got.bad) return got;
      if (!best || got.bad < best.bad) best = got;
    } catch (e) {
      failure = e;
    }
  }
  if (best) return best;
  throw failure ?? new Error("timed out");
}

export async function check(message: string, generate: Generate, onStep: (step: Step, status: StepStatus) => void = () => {}, signal?: AbortSignal): Promise<Draft> {
  onStep("prepare", "running");
  if (countWords(message) < MIN_WORDS) {
    onStep("prepare", "done");
    return blankDraft(message, "short", ["This message is too short to check, so we did not send it to the AI. Here are the five things every project needs."]);
  }
  const { masked } = mask(message);
  onStep("prepare", "done");

  const input = JSON.stringify({ message: masked });
  const track = async <T>(step: Step, work: Promise<T>) => {
    onStep(step, "running");
    try {
      const value = await work;
      onStep(step, "done");
      return value;
    } catch (e) {
      onStep(step, "failed");
      throw e;
    }
  };
  const [read, guess] = await Promise.allSettled([
    track("read", ask(generate, { system: READ, input, schema: toSchema(ReadOutput) }, FIRST_CALLS, signal, (j) => {
      const { good, bad } = keepValid(ReadLine, j.lines);
      return { value: good, bad };
    })),
    track("guess", ask(generate, { system: GUESS, input, schema: toSchema(GuessOutput) }, FIRST_CALLS, signal, (j) => {
      const { good, bad } = keepValid(GuessLine, j.guesses);
      return { value: good, bad };
    })),
  ]);
  if (read.status === "rejected") throw read.reason; // no lines means manual mode

  const notices: string[] = [];
  let dropped = read.value.bad;
  if (guess.status === "fulfilled") dropped += guess.value.bad;
  else notices.push("We could not draft the likely assumptions this time. The five basics are still checked, with ready-made questions.");

  onStep("quotes", "running");
  const located = locate(message, read.value.value, guess.status === "fulfilled" ? guess.value.value : []);
  onStep("quotes", "done");

  let challenge: ChallengeOutput | null = null;
  if (located.candidates.length || located.guesses.length) {
    try {
      const work = JSON.stringify({
        message: masked,
        lines: located.candidates.map((c) => ({ id: c.id, text: c.line.text, kind: c.line.kind, area: c.line.area, quotes: c.line.quotes })),
        guesses: located.guesses.map((g) => ({ id: g.id, text: mask(g.text).masked, area: g.area })),
      });
      const result = await track("challenge", ask(generate, { system: CHALLENGE, input: work, schema: toSchema(ChallengeOutput) }, CHALLENGE_CALL, signal, (j) => {
        const parts = {
          verdicts: keepValid(Verdict, j.verdicts),
          conflicts: keepValid(Conflict, j.conflicts),
          covers: keepValid(Cover, j.covers),
          missing: keepValid(MissingLine, j.missing),
          questions: keepValid(QuestionDraft, j.questions),
        };
        const bad = Object.values(parts).reduce((n, p) => n + p.bad, 0);
        return { bad, value: { verdicts: parts.verdicts.good, conflicts: parts.conflicts.good, covers: parts.covers.good, missing: parts.missing.good, questions: parts.questions.good } };
      }));
      challenge = result.value;
      dropped += result.bad;
    } catch {
      notices.push("The second check did not finish, so nothing is marked Confirmed. Read each quote and confirm the lines it proves.");
    }
  } else onStep("challenge", "done");

  if (dropped) notices.unshift(`${dropped} ${dropped === 1 ? "line" : "lines"} came back broken from the AI and ${dropped === 1 ? "was" : "were"} left out.`);
  onStep("label", "running");
  const draft = assemble(message, located, challenge, "ai", notices);
  onStep("label", "done");
  return draft;
}
