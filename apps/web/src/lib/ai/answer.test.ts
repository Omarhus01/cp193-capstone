import { describe, expect, it } from "vitest";
import { parseReply } from "./answer";

const reply = (value: unknown) => JSON.stringify(value);

describe("parseReply", () => {
  it("reads paragraphs and the labels they cite", () => {
    expect(
      parseReply(
        reply({
          answerable: true,
          paragraphs: [
            { text: " Placeholder paragraph one. ", passages: ["P1", "[p2]", " P3 "] },
            { text: "Placeholder paragraph two.", passages: [] },
          ],
        }),
      ),
    ).toEqual({
      kind: "answer",
      paragraphs: [
        { text: "Placeholder paragraph one.", cites: ["P1", "P2", "P3"] },
        { text: "Placeholder paragraph two.", cites: [] },
      ],
    });
  });

  it("drops empty paragraphs", () => {
    const parsed = parseReply(
      reply({ answerable: true, paragraphs: [{ text: "  ", passages: ["P1"] }] }),
    );
    expect(parsed).toEqual({ kind: "answer", paragraphs: [] });
  });

  it("reads the model's own decline", () => {
    expect(parseReply(reply({ answerable: false, paragraphs: [] }))).toEqual({
      kind: "cannotAnswer",
    });
  });

  it("accepts JSON in a code fence", () => {
    const fenced = "```json\n" + reply({ answerable: false, paragraphs: [] }) + "\n```";
    expect(parseReply(fenced)).toEqual({ kind: "cannotAnswer" });
  });

  it("calls anything else malformed", () => {
    for (const text of [
      "Not JSON at all.",
      reply({ answerable: "yes", paragraphs: [] }),
      reply({ answerable: true, paragraphs: [{ text: "x" }] }),
      reply([]),
    ]) {
      expect(parseReply(text)).toEqual({ kind: "malformed" });
    }
  });
});
