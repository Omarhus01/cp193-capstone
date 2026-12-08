// A stand-in for Athars and OpenRouter in the e2e tests (playwright.config.ts starts it), so the
// tests never call the real services, whatever keys .env.local holds. The test server's
// ATHARS_API_URL and OPENROUTER_API_URL point here; the app accepts such overrides only on this
// machine (src/lib/ai/config.ts).
//
// - POST /athars answers with the recorded Athars responses (src/lib/ai/fixtures/), whose book
//   text is already replaced with placeholders.
// - POST /openrouter reads a question (ADR 0033): a placeholder English for a Korean one, and the
//   fixture verse 2:3 as a verse it names when it contains [named]. Or it answers with a
//   placeholder paragraph that quotes the fixture verse 1:1 (made-up letters,
//   e2e/fixtures/content.ts) and cites P1 and the last passage it was given: on a section with an
//   approved explanation, one of the explanation's own passages and one of the search's. The
//   paragraph is in Korean when the rules ask for Korean, says which verses it was given and how
//   many earlier answers came with the question ("[history: 1]"), and names verse 2:3 when the
//   question contains [other-verse]. A question containing [decline] gets the model's decline; one
//   containing [mismatch] gets a quote that doesn't match the verse, which the check step declines.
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

const HANGUL = /[가-힯]/;

/** The read step: the question in English, and the verses it names. */
function read(question) {
  return JSON.stringify({
    english: HANGUL.test(question) ? "[Placeholder translated question]" : question,
    verses: question.includes("[named]") ? ["2:3"] : [],
  });
}

function answer(body) {
  const [system] = body.messages;
  const user = body.messages[body.messages.length - 1];
  const question = /Reader's question: (.*)/.exec(user.content)?.[1] ?? "";
  if (question.includes("[decline]")) {
    return JSON.stringify({ answerable: false, paragraphs: [] });
  }
  const quote = question.includes("[mismatch]") ? "ابت خدذ" : FIXTURE_QUOTE;
  const labels = [...user.content.matchAll(/^\[P(\d+)\]/gm)].map((m) => Number(m[1]));
  const last = `P${Math.max(2, ...labels)}`;
  const korean = system.content.includes("Write the answer in Korean");
  const verses = /^Verses: (?:Quran )?(.*?)(?: \(Tanzil text\))?$/m.exec(user.content)?.[1] ?? "";
  const history = body.messages.filter((m) => m.role === "assistant").length;
  const other = question.includes("[other-verse]") ? " See also (2:3)." : "";
  const opening = korean ? "[자리표시 답변]" : "[Placeholder answer]";
  return JSON.stringify({
    answerable: true,
    paragraphs: [
      {
        text: `${opening} ﴿${quote}﴾ (1:1) [verses: ${verses}] [history: ${history}]${other} [placeholder end]`,
        passages: ["P1", last],
      },
    ],
  });
}

function openRouter(body) {
  const [system] = body.messages;
  let content;
  if (body.response_format?.json_schema?.name === "read") {
    content = read(body.messages[body.messages.length - 1].content);
  } else if (system.content.includes("Translate")) {
    content = "[Placeholder translated question]";
  } else {
    content = answer(body);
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
