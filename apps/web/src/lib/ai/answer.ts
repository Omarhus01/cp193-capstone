import "server-only";
import { z } from "zod";
import type { DraftParagraph } from "@/lib/domain/qa";

const replySchema = z.object({
  answerable: z.boolean(),
  paragraphs: z.array(z.object({ text: z.string(), passages: z.array(z.string()) })),
});

export type ParsedReply =
  | { kind: "answer"; paragraphs: DraftParagraph[] }
  | { kind: "cannotAnswer" }
  | { kind: "malformed" };

/**
 * The model's reply as paragraphs with the labels they cite. Nothing is judged here: an empty
 * answer or an unknown label is the check step's to decline (lib/services/ask/check.ts).
 */
export function parseReply(text: string): ParsedReply {
  let json: unknown;
  try {
    json = JSON.parse(withoutCodeFence(text));
  } catch {
    return { kind: "malformed" };
  }
  const reply = replySchema.safeParse(json);
  if (!reply.success) {
    return { kind: "malformed" };
  }
  if (!reply.data.answerable) {
    return { kind: "cannotAnswer" };
  }
  return {
    kind: "answer",
    paragraphs: reply.data.paragraphs
      .map((p) => ({ text: p.text.trim(), cites: p.passages.map(normalizeLabel) }))
      .filter((p) => p.text !== ""),
  };
}

/** "[p2]" and " P2 " are the label P2. */
function normalizeLabel(label: string): string {
  return label.replace(/[[\]\s]/g, "").toUpperCase();
}

/** Some providers wrap JSON in a ```json fence even when asked for JSON. */
function withoutCodeFence(text: string): string {
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(text.trim());
  return fenced ? fenced[1] : text;
}
