// The whole path in a real browser. The AI's answers are fixed here, in the test only, by
// running the real pipeline on saved AI output and returning it in place of /api/check.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { EXAMPLE } from "../lib/example.ts";
import type { Generate } from "../lib/gemini.ts";
import { check } from "../lib/pipeline.ts";
import { CHALLENGE, GUESS, READ } from "../lib/prompts.ts";
import { BAKERY, challenge, guesses, read } from "../test/fixtures/bakery.ts";

const fixed = (fail?: string): Generate => async ({ system }) => {
  if (system === fail) throw new Error("down");
  return JSON.stringify(system === READ ? { lines: read } : system === GUESS ? { guesses } : challenge);
};
async function stub(page: Page, generate: Generate) {
  await page.route("**/api/check", async (route) => {
    const draft = await check(route.request().postDataJSON().message, generate);
    await route.fulfill({ contentType: "application/x-ndjson", body: JSON.stringify({ type: "result", draft }) + "\n" });
  });
}
async function paste(page: Page, text = BAKERY) {
  await page.goto("/");
  await page.getByLabel("Paste one client message").fill(text);
  await page.getByRole("button", { name: "Check this message" }).click();
}
const heading = (page: Page, name: string) => page.getByRole("heading", { name });
const accessible = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("paste to copied brief", async ({ page, context, baseURL }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(baseURL!).origin });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await stub(page, fixed());
  await page.goto("/");
  await noSideScroll(page);
  await page.getByRole("button", { name: "Try the hackathon example" }).click();
  await expect(page.getByLabel("Paste one client message")).toHaveValue(EXAMPLE);
  await page.screenshot({ path: `test-results/shots/${info.project.name}-1-paste.png` });
  await paste(page);

  for (const h of ["Confirmed, 6", "Unclear, 5", "Missing, 4", "Held back, 8"]) await expect(heading(page, h)).toBeVisible();
  await page.getByRole("button", { name: /^Photos from the client/ }).click();
  await expect(page.locator("mark.on")).toHaveText("I’ll send the photos");
  await expect(page.locator("mark.on")).toBeInViewport();
  await noSideScroll(page);
  await page.waitForFunction(() => document.getAnimations().length === 0, undefined, { timeout: 5000 }); // let the highlighter finish
  await page.screenshot({ path: `test-results/shots/${info.project.name}-2-review.png`, fullPage: true });

  await page.getByRole("button", { name: "See the 8 questions" }).click();
  await noSideScroll(page);
  await page.getByRole("button", { name: "Copy all 5" }).click();
  const sent = await page.evaluate(() => navigator.clipboard.readText());
  expect(sent).toContain("1. You mention “just one page”");
  expect(sent).toContain("5. Once the menu");
  await page.screenshot({ path: `test-results/shots/${info.project.name}-3-questions.png`, fullPage: true });

  const reply = "One page is fine, put our story on it. For orders just a WhatsApp button is enough.";
  await page.getByRole("button", { name: "Record the answer" }).first().click();
  await expect(page.getByRole("button", { name: "Confirm this line" })).toBeDisabled();
  await page.getByLabel("Paste the client’s reply").fill("maybe one page");
  await expect(page.getByText("They said “maybe”")).toBeVisible();
  await page.getByLabel("Paste the client’s reply").fill(reply);
  await page.getByLabel("What did they decide?").fill("One page, with the family story on it");
  await page.screenshot({ path: `test-results/shots/${info.project.name}-4-answer.png` });
  await page.getByRole("button", { name: "Confirm this line" }).click();
  await expect(page.getByText("1 held-back guess discarded")).toBeVisible();
  await page.getByRole("button", { name: "Record the answer" }).first().click();
  await page.getByRole("button", { name: "Use the same reply as before" }).click();
  await page.getByLabel("What did they decide?").fill("WhatsApp order button");
  await page.getByRole("button", { name: "Confirm this line" }).click();
  await page.getByRole("button", { name: /^Review/ }).click();
  for (const h of ["Confirmed, 8", "Unclear, 3", "Missing, 4", "Held back, 6"]) await expect(heading(page, h)).toBeVisible();

  await page.getByRole("button", { name: "Brief", exact: true }).click();
  await noSideScroll(page);
  await page.getByRole("button", { name: "Copy brief and checklist" }).click();
  const brief = await page.evaluate(() => navigator.clipboard.readText());
  expect(brief).toContain("[ ] WhatsApp order button");
  expect(brief).toContain("What counts as finished: To be confirmed");
  expect(brief).not.toContain("Five separate pages");
  await page.screenshot({ path: `test-results/shots/${info.project.name}-5-brief.png`, fullPage: true });

  // Editing in the brief drops the line until it is confirmed again.
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("New wording for “Menu”").fill("Menu with prices");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("You changed the wording.")).toBeVisible();
  await page.getByRole("button", { name: "Confirm, the words prove it" }).click();
  await expect(page.locator("aside")).toContainText("Menu with prices");

  await page.reload(); // drafts survive a refresh
  await expect(heading(page, "Confirmed, 8")).toBeVisible();
  expect(errors).toEqual([]);
});

test("no accessibility violations on any screen", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await accessible(page);
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/check", async (route) => {
    await held;
    await route.fulfill({ body: JSON.stringify({ type: "result", draft: await check(BAKERY, fixed()) }) + "\n" });
  });
  await paste(page);
  await expect(heading(page, "Checking the message")).toBeVisible();
  await page.screenshot({ path: `test-results/shots/${info.project.name}-0-checking.png` });
  await accessible(page);
  release();
  await page.getByRole("button", { name: "Cart with order tracking" }).click();
  await page.getByRole("button", { name: /^How ordering works/ }).click();
  await accessible(page);
  await page.getByRole("button", { name: "Go to this question" }).click();
  await expect(page.getByLabel("Paste the client’s reply")).toBeFocused();
  await expect(page.getByLabel("Paste the client’s reply")).toBeInViewport();
  await accessible(page);
  await page.getByRole("button", { name: "Brief", exact: true }).click();
  await accessible(page);
});

test("the form works when 3D is not available", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/");
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByLabel("Paste one client message").fill("I need a modern shop for my studio.");
  await expect(page.getByRole("button", { name: "Check this message" })).toBeEnabled();
  expect(errors).toEqual([]);
});

test("the story scrolls to the brief and back to the form", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Paste a message" }).click();
  await expect(page.getByLabel("Paste one client message")).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test("the client's words are shown as text, never as HTML", async ({ page }) => {
  await page.route("**/api/check", (r) => r.abort());
  await paste(page, "<img src=x onerror=alert(1)> I need a website with a blog please");
  await expect(page.getByRole("region", { name: "Client’s message" })).toContainText("<img src=x");
  expect(await page.locator("main img").count()).toBe(0);
});

test("over 8,000 characters is refused, not cut", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Paste one client message").fill("a ".repeat(4100));
  await expect(page.getByText("200 characters over the 8,000 limit")).toBeVisible();
  await expect(page.getByRole("button", { name: "Check this message" })).toBeDisabled();
  expect(await page.getByLabel("Paste one client message").inputValue()).toHaveLength(8200);
});

test("an almost empty message gets the five basics", async ({ page }) => {
  await paste(page, "need website"); // no stub: the real server must answer without the AI
  await expect(heading(page, "Missing, 5")).toBeVisible();
  await expect(page.getByText("too short to check")).toBeVisible();
});

for (const [name, reply] of [
  ["down", (r) => r.abort()],
  ["unavailable", (r) => r.fulfill({ body: '{"type":"unavailable"}\n' })],
  ["over the limit", (r) => r.fulfill({ status: 429, body: "" })],
] as [string, (r: import("@playwright/test").Route) => Promise<void>][])
  test(`manual mode when the AI is ${name}`, async ({ page }) => {
    await page.route("**/api/check", reply);
    await paste(page, "I need a modern website with a contact form for my studio");
    await expect(page.getByText(name === "over the limit" ? "several checks" : "not available right now")).toBeVisible();
    await expect(page.locator("mark.vague")).toHaveText("modern");
    await page.getByLabel("What the client said they need").fill("Contact form");
    await page.getByLabel("Their exact words").fill("contact page");
    await page.getByRole("button", { name: "Add line" }).click();
    await expect(page.getByText("Those words are not in the message")).toBeVisible();
    await page.getByLabel("Their exact words").fill("a contact form");
    await page.getByRole("button", { name: "Add line" }).click();
    await page.getByRole("button", { name: /^Contact form/ }).click();
    await page.getByRole("button", { name: "Confirm, the words prove it" }).click();
    await expect(heading(page, "Confirmed, 1")).toBeVisible();
    await page.getByRole("button", { name: "Brief", exact: true }).click();
    await expect(page.locator("aside")).toContainText("Contact form");
  });

test("Guess fails: basics and questions still there", async ({ page }) => {
  await stub(page, fixed(GUESS));
  await paste(page);
  await expect(page.getByText("could not draft the likely assumptions")).toBeVisible();
  await expect(heading(page, "Held back, 0")).toBeVisible();
});

test("Challenge fails: nothing is confirmed", async ({ page }) => {
  await stub(page, fixed(CHALLENGE));
  await paste(page);
  await expect(heading(page, "Confirmed, 0")).toBeVisible();
  await page.getByRole("button", { name: "Menu “our menu”" }).click();
  await expect(page.getByText("Not checked.")).toBeVisible();
});

test("works with the keyboard alone", async ({ page }, info) => {
  test.skip(info.project.name === "phone");
  await stub(page, fixed());
  await page.goto("/");
  await page.getByLabel("Paste one client message").focus();
  await page.keyboard.insertText(BAKERY);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(heading(page, "Confirmed, 6")).toBeVisible();
  const line = page.getByRole("button", { name: /^Menu/ });
  for (let i = 0; i < 25 && !(await line.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("mark.on")).toHaveText("our menu");
});
