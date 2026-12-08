import "server-only";
import { z } from "zod";
import file from "../../../../../docs/translation/korean-terms.json";

/**
 * The Korean term decisions (docs/translation/korean-terms.json), which the owner keeps in step
 * with the Translation Quality Log. Every Korean answer's prompt carries all of them, so a decision
 * added to the file reaches the next answers. The file is read when the site is built.
 */
const termSchema = z.strictObject({
  arabic: z.string().min(1),
  context: z.string().min(1),
  use: z.string().min(1),
  never: z.array(z.string().min(1)),
  reason: z.string().min(1),
});

export type KoreanTerm = z.infer<typeof termSchema>;

export const KOREAN_TERMS: readonly KoreanTerm[] = z
  .object({ terms: z.array(termSchema).min(1) })
  .parse(file).terms;

/** One line of the prompt for a term decision. */
export function termLine({ arabic, context, use, never, reason }: KoreanTerm): string {
  const avoid = never.length > 0 ? `; never ${never.join(", ")}` : "";
  return `- ${arabic} (${context}): write ${use}${avoid}. ${reason}`;
}
