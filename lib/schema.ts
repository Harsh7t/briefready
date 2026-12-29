// One definition of a brief line, shared by the AI calls, the server and the screen.
import { z } from "zod";

export const MAX_CHARS = 8000;

export const AREAS = ["project", "pages", "features", "content", "deadline", "finish", "contact", "budget", "hosting", "style", "other"] as const;
export const Area = z.enum(AREAS);
export type Area = z.infer<typeof Area>;

// ---- What each AI call must return. Every item is validated on its own. ----
export const ReadLine = z.object({
  text: z.string().min(1).max(200).describe("Short plain statement of what the client said"),
  quotes: z.array(z.string().min(1).max(400)).min(1).max(3).describe("Exact words copied from the message"),
  area: Area,
  kind: z.enum(["include", "exclude"]).describe("exclude when the client says they do not want it"),
});
export const ReadOutput = z.object({ lines: z.array(ReadLine).max(40) });

export const GuessLine = z.object({
  text: z.string().min(1).max(200).describe("One specific thing the builder would deliver or assume"),
  area: Area,
});
export const GuessOutput = z.object({ guesses: z.array(GuessLine).max(24) });

export const Verdict = z.object({ lineId: z.string(), proves: z.boolean(), reason: z.string().max(300) });
export const Conflict = z.object({ lineIds: z.array(z.string()).min(2), title: z.string().min(1).max(120) });
export const Cover = z.object({ guessId: z.string(), lineId: z.string().nullable() });
export const MissingLine = z.object({ id: z.string(), text: z.string().min(1).max(160), area: Area });
export const QuestionDraft = z.object({
  text: z.string().min(1).max(500),
  area: Area,
  lineIds: z.array(z.string()),
  missingIds: z.array(z.string()),
  guessIds: z.array(z.string()),
});
export const ChallengeOutput = z.object({
  verdicts: z.array(Verdict),
  conflicts: z.array(Conflict),
  covers: z.array(Cover),
  missing: z.array(MissingLine).max(12),
  questions: z.array(QuestionDraft).max(14),
});
export type ReadLine = z.infer<typeof ReadLine>;
export type GuessLine = z.infer<typeof GuessLine>;
export type ChallengeOutput = z.infer<typeof ChallengeOutput>;

// ---- What the screen works with. ----
export const Span = z.object({ start: z.number(), end: z.number() });
export type Span = z.infer<typeof Span>;

export const Item = z.object({
  id: z.string(),
  area: Area,
  kind: z.enum(["include", "exclude"]),
  text: z.string(),
  label: z.enum(["confirmed", "unclear", "missing"]),
  spans: z.array(Span), // positions in the original message
  reasons: z.array(z.string()), // why it is not confirmed
  origin: z.enum(["message", "reply", "edit"]),
  byUser: z.boolean(), // a person set the current label
  answer: z.object({ text: z.string(), date: z.string() }).nullable(), // client's reply, kept with the line
  questionId: z.string().nullable(),
});
export type Item = z.infer<typeof Item>;

export const Guess = z.object({ id: z.string(), text: z.string(), area: Area, questionId: z.string() });
export type Guess = z.infer<typeof Guess>;

export const Question = z.object({
  id: z.string(),
  text: z.string(),
  area: Area,
  withQuote: z.boolean(), // raise with the price rather than send first
  removed: z.boolean(),
});
export type Question = z.infer<typeof Question>;

export const Draft = z.object({
  message: z.string(),
  mode: z.enum(["ai", "short", "manual"]),
  notices: z.array(z.string()),
  items: z.array(Item),
  guesses: z.array(Guess),
  questions: z.array(Question),
});
export type Draft = z.infer<typeof Draft>;

export const STEPS = ["prepare", "read", "guess", "quotes", "challenge", "label"] as const;
export type Step = (typeof STEPS)[number];
export type StepStatus = "running" | "done" | "failed";
/** One line of the streamed response from /api/check. */
export type CheckEvent = { type: "step"; step: Step; status: StepStatus } | { type: "result"; draft: Draft };
