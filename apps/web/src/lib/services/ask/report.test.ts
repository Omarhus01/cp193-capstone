import { describe, expect, it, vi } from "vitest";

// The real defaults talk to Supabase; these tests pass their own dependencies to createReport.
vi.mock("@/lib/data/auth", () => ({ getActionUserId: vi.fn() }));
vi.mock("@/lib/data/question-log", () => ({ reportQuestion: vi.fn() }));

const { createReport } = await import("./report");
const { REPORT_MAX } = await import("./types");

function setup({ userId = "user-1" as string | null, saves = true } = {}) {
  const saved: [number, string][] = [];
  const report = createReport({
    userId: async () => userId,
    save: async (id, note) => {
      saved.push([id, note]);
      return saves;
    },
  });
  return { report, saved };
}

describe("reporting a problem with an answer", () => {
  it("saves the trimmed note on the answer's row", async () => {
    const { report, saved } = setup();
    expect(await report({ logId: "42", note: "  [Placeholder note.]  " })).toEqual({
      kind: "saved",
    });
    expect(saved).toEqual([[42, "[Placeholder note.]"]]);
  });

  it("refuses a reader who isn't logged in, without saving anything", async () => {
    const { report, saved } = setup({ userId: null });
    expect(await report({ logId: "42", note: "[note]" })).toEqual({
      kind: "invalid",
      problem: "notLoggedIn",
    });
    expect(saved).toEqual([]);
  });

  it("refuses an empty or too long note, or a row that isn't a number", async () => {
    const { report, saved } = setup();
    expect(await report({ logId: "42", note: "   " })).toEqual({
      kind: "invalid",
      problem: "empty",
    });
    expect(await report({ logId: "42", note: "x".repeat(REPORT_MAX + 1) })).toEqual({
      kind: "invalid",
      problem: "tooLong",
    });
    for (const logId of ["", "abc", "-1", "0", "1.5"]) {
      expect(await report({ logId, note: "[note]" })).toEqual({
        kind: "invalid",
        problem: "badRequest",
      });
    }
    expect(saved).toEqual([]);
  });

  it("says so when the note couldn't be saved: not the reader's answer, or the database failed", async () => {
    expect(await setup({ saves: false }).report({ logId: "42", note: "[note]" })).toEqual({
      kind: "failed",
    });
    const failing = createReport({
      userId: async () => "user-1",
      save: async () => {
        throw new Error("database down");
      },
    });
    expect(await failing({ logId: "42", note: "[note]" })).toEqual({ kind: "failed" });
  });
});
