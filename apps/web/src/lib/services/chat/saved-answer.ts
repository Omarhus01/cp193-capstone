import { z } from "zod";
import type { AnswerParagraphView } from "@/lib/services/ask/types";

// A saved answer (messages.sources) as the database returns it: checked before it is shown, since
// a reader could have written their own row. A row that doesn't fit shows as declined.

const segment = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string() }),
  z.object({
    kind: z.literal("quran"),
    textAr: z.string(),
    ref: z.string(),
    href: z.string().startsWith("/surah/").optional(),
  }),
  z.object({
    kind: z.literal("verse"),
    ref: z.string(),
    surah: z.number().int(),
    ayah: z.number().int(),
    href: z.string().startsWith("/surah/").optional(),
  }),
]);

const source = z.object({
  number: z.number().int(),
  quoting: z.string().nullable(),
  passage: z
    .object({
      id: z.string(),
      source: z.object({ id: z.string() }).loose(),
      url: z
        .string()
        .regex(/^https?:\/\//)
        .nullable(),
    })
    .loose(),
});

const savedAnswer = z.object({
  paragraphs: z
    .array(z.object({ segments: z.array(segment), sources: z.array(source) }))
    .min(1),
});

/** The answer's paragraphs, or null when the saved value isn't one. */
export function parseSavedAnswer(value: unknown): AnswerParagraphView[] | null {
  const parsed = savedAnswer.safeParse(value);
  return parsed.success ? (parsed.data.paragraphs as AnswerParagraphView[]) : null;
}

/** What is saved for an answer. */
export function savedAnswerOf(paragraphs: readonly AnswerParagraphView[]): unknown {
  return { paragraphs };
}
