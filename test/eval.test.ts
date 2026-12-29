import { expect, it } from "vitest";
import { parseCsv, toCsv } from "../eval/csv.ts";
import { score } from "../eval/score.ts";

it("CSV survives commas, quotes and line breaks", () => {
  const rows = [{ a: 'He said "one, page"', b: "two\nlines" }];
  expect(parseCsv(toCsv(rows, ["a", "b"]))).toEqual(rows);
});
it("un-blinds the judges' answers and never counts blanks", () => {
  const key = { m1: { A: "baseline", B: "briefready" } };
  const t = score([{ message_id: "m1", kind: "missing", in_A: "n", in_B: "Y" }, { message_id: "m1", kind: "missing", in_A: "", in_B: "y" }], [{ message_id: "m1", system: "B", proved: "n" }], key);
  expect(t.get("briefready: missing found")).toEqual({ yes: 2, no: 0, blank: 0 });
  expect(t.get("baseline: missing found")).toEqual({ yes: 0, no: 1, blank: 1 });
  expect(t.get("briefready: confirmed lines proved")).toEqual({ yes: 0, no: 1, blank: 0 });
});
