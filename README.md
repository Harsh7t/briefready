# BriefReady

Paste a client's message. See what they confirmed, what is unclear and what is missing. Get the questions to send back, and copy an editable brief.

Built by team **syntaxerror** for the CodeOfDuty Hackathon, Round 2.

**Live:** https://briefready-three-woad.vercel.app

**Status, 30 December 2026:** the workflow is built and the site is online. The AI works on the live link, using light Gemini models on the free plan. So far it has only been tried on a handful of made-up messages. The evaluation has not been run.

![The home page: a form beside a 3D machine carrying the client's words](docs/home.png)

A real check of the hackathon example on 30 December 2026. The AI's wording changes a little on every run.

![Review: the client's message with 6 confirmed lines, 8 unclear, 4 missing, and 9 assumptions held back](docs/review.png)

![Questions: the contradiction between "Just one page" and "The Rules page" becomes the second question](docs/questions.png)

## The idea: the Assumption Diff

A missing decision leaves no words to quote. It only shows up in what a builder would have to assume. So one AI call assumes everything on purpose, and we subtract what the client actually said. What is left is held back from the brief and turned into questions.

**AI proposes a label. Checks can only lower it. Only a person can raise it.**

## Set up

Needs Node 22.18 or later, and Google Chrome for the browser tests.

```bash
npm install
cp .env.example .env.local   # then add a Gemini key; a free one works
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Tests the code that decides things, and the pipeline with a stand-in for the AI |
| `npm run check` | Builds, then runs unit tests, type check, and desktop and phone browser tests at the same time |
| `BASE_URL=https://… npx playwright test` | Runs the browser tests against a deployed site |
| `npm run eval -- tuning` | Runs BriefReady and the baseline on a message set. See [eval/README.md](eval/README.md) |

## How it works

| Step | Who | What | File |
|---|---|---|---|
| Prepare | Code | Checks length. Masks emails and phone numbers with same-length text | `lib/text.ts` |
| Read | AI | Lists what the client stated, each with an exact quote | `lib/prompts.ts` |
| Guess | AI, at the same time | Drafts the full build, assumptions included | `lib/prompts.ts` |
| Find the quote | Code | Finds each quote's position. Only whitespace and quote-mark differences are allowed | `lib/text.ts` |
| Challenge | AI | Does each quote prove its line? What conflicts? Which line covers each guess? Drafts questions | `lib/prompts.ts` |
| Label and rank | Code | Verifies every link, lowers labels, subtracts, orders the questions | `lib/label.ts` |

`lib/pipeline.ts` runs the steps, `lib/draft.ts` holds everything a person can do to the result, and `components/` is the screen.

### Main decisions

- **Four checks for Confirmed.** The words exist, they are firm (no "maybe" or "if" in the sentence, and a "no" stays an exclusion), they prove the line, and nothing conflicts. An answer the AI leaves out counts as a failed check.
- **A guess is removed only if exactly one Confirmed line covers it** and the two share a real word. Any doubt holds it back.
- **A line without real words becomes a guess.** If the AI "quotes" something that is not in the message, it is held back like any other assumption.
- **Five basics are always checked by code:** pages, features, content, deadline, finish.
- **Question order is a fixed rule:** changes what is built, then can delay the launch, then decides when it is done. Within a group, the question that settles more open items goes first. Budget, hosting, contact inbox and style go with the quote.
- **Recording an answer uses no AI.** A person confirms each line, and the client's words and date stay with it.
- **No database and no accounts.** One pasted message does not need them.

### When things fail

| Problem | What happens |
|---|---|
| Fewer than four words | No AI call. The five basics with starter questions |
| Over 8,000 characters | Refused with a clear message, never cut |
| The main model is overloaded, slow, or returns broken output | One more try on a backup model |
| Output is still broken | Bad lines are left out and counted on screen |
| Read fails, the AI is down, slow or over quota | Manual mode: vague words marked, add lines from the client's words, blank brief |
| Guess fails | The five basics with ready-made questions |
| Challenge fails | Nothing is Confirmed. Quoted lines show as Unclear, "Not checked" |

## Privacy and security

- Message text is not stored or logged on our server. Drafts are kept in the visitor's own browser.
- Common email and phone formats are masked before the AI call. This does not catch every private detail, so the page asks people to remove anything confidential.
- We use Google's free plan. On it, [Google's terms](https://ai.google.dev/gemini-api/terms) allow people to read what is sent and let Google use it to improve its products. The page says so before anyone pastes, and asks for made-up or cleaned messages. We send `store: false`, which does not change those terms.
- The same terms allow only the paid plan for visitors in the EEA, Switzerland and the UK. Those visitors get the version without AI, and their text is not sent.
- The message is treated as data and shown as plain text. The AI has no tools or links, and a hostile message still needs words that pass the checks.
- The key stays on the server.
- Each visitor gets 5 checks a minute, by IP address, set as a Vercel firewall rule. People on one shared connection share those 5. Over the limit, the page offers the version without AI.

## Evaluation

Not run yet. No results are claimed. The method is in [eval/README.md](eval/README.md): two people mark each message before any AI sees it, and judges compare BriefReady with a one-prompt baseline without knowing which is which.

## User feedback

None collected yet.

## Known limits

- The free plan allows a limited number of AI calls a minute, and each check uses three or more. When several people use it at once, some will get the version without AI.
- English only, one message at a time.
- Hedge words lower every quote in the same sentence. "I need a menu and maybe a blog" makes the menu Unclear too. We prefer a false alarm, which costs one click.
- If the same words appear twice, the first place is highlighted.
- It cannot tell whether a client means what they wrote. A brief is not a contract.

## What we used

- **AI model in the product:** Google Gemini (`gemini-3.5-flash-lite`, with `gemini-3.1-flash-lite` as the backup), on the free plan, through `@google/genai`
- **Libraries:** Next.js, React, Zod, anime.js and three.js (both MIT). For development: TypeScript, Vitest, Playwright, axe-core
- **Fonts:** Barlow and Charis SIL, SIL Open Font License, served from our own site
- **Visual inspiration:** the dark, instrument-like style of animejs.com. The 3D machine is our own model
- **Hosting:** Vercel, on the free Hobby plan
- **Templates or earlier code:** none
- **AI assistance:** Claude (Anthropic), through Claude Code, wrote most of the code, tests and documentation in this repository, directed by the team

## Who did what

Each member writes their own entry about work they actually did.

- **Harshit Kumar Sengar** (team lead, backend): to be written
- **Yury Trochin** (AI, evaluation): to be written
- **Akshat Prasad** (frontend): to be written
- **Alisha Rawat** (design, research): to be written
