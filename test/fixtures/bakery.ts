// The deck's running example (slides 2, 5, 7, 8, 9) with FIXED AI output, written by hand for this test.
// It is never used by the app. The example button sends the message through the real pipeline.
import type { ChallengeOutput, GuessLine, ReadLine } from "../../lib/schema.ts";

export const read: ReadLine[] = [
  { text: "Website for a bakery", quotes: ["website for my bakery"], area: "project", kind: "include" },
  { text: "One page", quotes: ["Just one page"], area: "pages", kind: "include" },
  { text: "Menu", quotes: ["our menu"], area: "features", kind: "include" },
  { text: "Contact form", quotes: ["a contact form"], area: "features", kind: "include" },
  { text: "An About page", quotes: ["The About page"], area: "pages", kind: "include" },
  { text: "Family story", quotes: ["tell our family story"], area: "features", kind: "include" },
  { text: "How ordering works", quotes: ["maybe through WhatsApp"], area: "features", kind: "include" },
  { text: "Online payments, for now", quotes: ["No online payments for now"], area: "features", kind: "exclude" },
  { text: "Photos from the client", quotes: ["I'll send the photos"], area: "content", kind: "include" },
  { text: "Launch date", quotes: ["before we open next month"], area: "deadline", kind: "include" },
  { text: "Style", quotes: ["clean, modern", "simple"], area: "style", kind: "include" },
  { text: "Budget", quotes: ["affordable"], area: "budget", kind: "include" },
];

export const guesses: GuessLine[] = [
  { text: "Website for a bakery", area: "project" },
  { text: "Menu section", area: "features" },
  { text: "Contact form", area: "features" },
  { text: "Family story section", area: "features" },
  { text: "Photos supplied by the client", area: "content" },
  { text: "No online payments", area: "features" },
  { text: "Five separate pages", area: "pages" },
  { text: "Cart with order tracking", area: "features" },
  { text: "Client writes all menu text", area: "content" },
  { text: "Admin panel to edit the menu", area: "content" },
  { text: "Delivery in two weeks", area: "deadline" },
  { text: "Two rounds of changes", area: "finish" },
  { text: "Hosting and domain included", area: "hosting" },
  { text: "Contact messages sent by email", area: "contact" },
];

export const challenge: ChallengeOutput = {
  verdicts: Array.from({ length: 12 }, (_, i) => ({ lineId: `L${i + 1}`, proves: true, reason: "" })),
  conflicts: [{ lineIds: ["L2", "L5"], title: "One page or several" }],
  covers: ["L1", "L3", "L4", "L6", "L9", "L8", null, null, null, null, null, null, null, null].map((lineId, i) => ({ guessId: `G${i + 1}`, lineId })),
  missing: [
    { id: "a", text: "Who provides text and prices", area: "content" },
    { id: "b", text: "Where contact messages go", area: "contact" },
    { id: "c", text: "Domain and hosting", area: "hosting" },
    { id: "d", text: "What counts as finished", area: "finish" },
  ],
  questions: [
    { text: "Can you send two or three sites whose look you like?", area: "style", lineIds: ["L11"], missingIds: [], guessIds: [] },
    { text: "What budget do you have in mind, and should it include a domain and hosting?", area: "budget", lineIds: ["L12"], missingIds: ["c"], guessIds: ["G13"] },
    { text: "What date do you open, and when should the site be live?", area: "deadline", lineIds: ["L10"], missingIds: [], guessIds: ["G11"] },
    { text: "Should ordering be a button that opens WhatsApp, or choosing items on the site?", area: "features", lineIds: ["L7"], missingIds: [], guessIds: ["G8"] },
    { text: "You mention “just one page” and also “the About page”. Should your story be a section on one page, or its own page?", area: "pages", lineIds: ["L2", "L5"], missingIds: [], guessIds: ["G7"] },
    { text: "Thanks for sending the photos. Who will write the menu, prices and story, and who will update the menu later?", area: "content", lineIds: [], missingIds: ["a"], guessIds: ["G9", "G10"] },
    { text: "Once the menu, contact form and ordering work on your phone, can we call it finished? How many rounds of changes should I include?", area: "finish", lineIds: [], missingIds: ["d"], guessIds: ["G12"] },
    { text: "Where should messages from the contact form go?", area: "contact", lineIds: [], missingIds: ["b"], guessIds: ["G14"] },
  ],
};

export const BAKERY =
  "Hi! I need a clean, modern website for my bakery. Just one page, with our menu and a contact form. The About page should tell our family story. Customers should be able to order easily, maybe through WhatsApp. No online payments for now. I’ll send the photos. It has to be live before we open next month. Keep it simple and affordable!";
