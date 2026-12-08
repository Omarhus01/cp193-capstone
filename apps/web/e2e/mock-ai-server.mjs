// A stand-in for Athars and OpenRouter in the e2e tests (playwright.config.ts starts it), so the
// tests never call the real services, whatever keys .env.local holds. The test server's
// ATHARS_API_URL and OPENROUTER_API_URL point here; the app accepts such overrides only on this
// machine (src/lib/ai/config.ts).
//
// - POST /athars answers with the recorded Athars responses (src/lib/ai/fixtures/), whose book
//   text is already replaced with placeholders.
// - POST /openrouter translates a question with a placeholder, or answers with a placeholder
//   paragraph that quotes the fixture verse 1:1 (made-up letters, e2e/fixtures/content.ts) and
//   cites P1 and the last passage it was given: on a section with an approved explanation, one of
//   the explanation's own passages and one of the search's. A question containing [decline] gets the model's decline; one containing
//   [mismatch] gets a quote that doesn't match the verse, which the check step declines.
//
// Run alone: node e2e/mock-ai-server.mjs [port]
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? process.env.MOCK_AI_PORT ?? 3101);
const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../src/lib/ai/fixtures/${name}.json`, import.meta.url), "utf8"));

/** Made-up letters, the fixture text of verse 1:1. */
const FIXTURE_QUOTE = "ابت ثجح";

function athars(body) {
  return fixture(`athars-qawwam-${body.optimize ? "optimized" : "plain"}`);
}

function openRouter(body) {
  const [system, user] = body.messages;
  let content;
  if (system.content.includes("Translate")) {
    content = "[Placeholder translated question]";
  } else {
    const question = /Reader's question: (.*)/.exec(user.content)?.[1] ?? "";
    if (question.includes("[decline]")) {
      content = JSON.stringify({ answerable: false, paragraphs: [] });
    } else {
      const quote = question.includes("[mismatch]") ? "ابت خدذ" : FIXTURE_QUOTE;
      const labels = [...user.content.matchAll(/^\[P(\d+)\]/gm)].map((m) => Number(m[1]));
      const last = `P${Math.max(2, ...labels)}`;
      content = JSON.stringify({
        answerable: true,
        paragraphs: [
          {
            text: `[Placeholder answer] ﴿${quote}﴾ (1:1) [placeholder end]`,
            passages: ["P1", last],
          },
        ],
      });
    }
  }
  const envelope = fixture("openrouter-answer");
  envelope.choices[0].message.content = content;
  return envelope;
}

const routes = { "/athars": athars, "/openrouter": openRouter };

createServer((request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    response.writeHead(200).end("ok");
    return;
  }
  const route = routes[request.url ?? ""];
  if (request.method !== "POST" || !route) {
    response.writeHead(404).end();
    return;
  }
  let raw = "";
  request.on("data", (chunk) => (raw += chunk));
  request.on("end", () => {
    try {
      const result = route(JSON.parse(raw));
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
    } catch (error) {
      response.writeHead(400).end(String(error));
    }
  });
}).listen(port, "127.0.0.1", () => console.log(`mock AI providers on http://127.0.0.1:${port}`));
