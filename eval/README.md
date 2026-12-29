# Evaluation

People write the messages, mark them and judge the results. Scripts only run the systems and count.

`tuning/` may be used to improve the prompts. `unseen/` stays closed to Yury, and to any AI assistant, until the prompts are frozen.

## 1. Collect: `messages.csv`
One client message per row. Include hard cases: refusals, "maybe", conflicts, exclusions, missing owners, mixed deadlines, one-line requests. Remove names, emails and phone numbers.

## 2. Mark: `marks.csv`
Two people mark each message **separately, before seeing any AI output**. One row per item:

| column | what to write |
|---|---|
| marker | your name |
| kind | `stated`, `unclear`, `conflict` or `missing` |
| item | the requirement or decision, in a few words |
| quote | the client's exact words (blank for `missing`) |

`missing` means a decision that would change the price, the work or the handover, and that the message does not mention. Then agree on one final list and save it with marker `agreed`. Only `agreed` rows are scored.

## 3. Run
```bash
npm run eval -- tuning
```
Runs BriefReady and the one-prompt baseline on every message, with the same model. It writes `results/` and two sheets to judge. The systems appear as A and B in random order, so the judge does not know which is which. `key.json` holds the answer: do not open it while judging.

## 4. Judge
- `judge_found.csv`: does list A, and list B, contain this item? Write `y` or `n`.
- `judge_confirmed.csv`: do the quoted words, on their own, prove this line? Write `y` or `n`.

## 5. Score
```bash
npm run score -- tuning
```
Prints counts, including misses. Unjudged rows are reported, never guessed.
