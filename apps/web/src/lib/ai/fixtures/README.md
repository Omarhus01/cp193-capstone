# Recorded provider responses

The unit tests for `src/lib/ai` answer every request from these files, so no test calls Athars or OpenRouter.

- `athars-*-optimized.json` and `athars-*-plain.json`: real responses from the Athars search (`POST https://api.athars.ai/gateway/sources`, `sparse: false`), recorded on 2026-12-07 with the optimizer on and off, for two questions: "What does qawwamun mean in An-Nisa 4:34?" and "What is the straight path in Al-Fatiha 1:6?". Ids, books, authors, categories, volumes, pages and scores are as returned. Each passage's `text` and each `hypothetical_passages` entry is replaced with a placeholder, so the repository holds no book text.
- `openrouter-answer.json`: a real response envelope from OpenRouter (`qwen/qwen3-32b`, structured output, reasoning off), recorded on 2026-12-07 with a question unrelated to religion. The tests put their own placeholder answer into `choices[0].message.content`.

The project's rule is that nobody writes religious text into the repository, so no recorded answer text is kept. Tests that need a Quran quote build it from the Tanzil text in `content/`.
