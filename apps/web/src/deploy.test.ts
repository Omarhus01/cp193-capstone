import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The deployed site (Vercel) holds public variables: the two Supabase ones, and the optional
// feedback form link (docs/deploy.md, ADR 0017). It also holds the two AI providers' keys, which are
// server-only and read in one file (ADR 0030). The service role key bypasses row level security, so
// it is used only by tooling run by the owner (scripts/seed-content.mts) and by local tests, never by
// the app itself.

/** Read only by src/lib/ai/config.ts, which can't be imported into browser code. */
const SERVER_ONLY = [
  "ATHARS_API_URL",
  "ATHARS_SOURCES_API_KEY",
  "OPENROUTER_API_KEY",
  "OPENROUTER_API_URL",
];
const AI_CONFIG = path.join("lib", "ai", "config.ts");

const SRC = fileURLToPath(new URL(".", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) {
      return sourceFiles(file);
    }
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [file] : [];
  });
}

describe("the deployed app", () => {
  it("never reads the service role key", () => {
    const offenders = sourceFiles(SRC).filter((file) =>
      /SERVICE_ROLE|service_role|sb_secret_/.test(readFileSync(file, "utf8")),
    );
    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([]);
  });

  const readsByFile = sourceFiles(SRC).map((file) => ({
    file: path.relative(SRC, file),
    source: readFileSync(file, "utf8"),
    variables: [...readFileSync(file, "utf8").matchAll(/process\.env\.([A-Z0-9_]+)/g)].map(
      (m) => m[1],
    ),
  }));

  it("reads only the public variables and the AI providers' server-only ones", () => {
    const variables = new Set(readsByFile.flatMap((f) => f.variables));
    expect([...variables].sort()).toEqual(
      [
        "NEXT_PUBLIC_FEEDBACK_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "NEXT_PUBLIC_SUPABASE_URL",
        ...SERVER_ONLY,
      ].sort(),
    );
  });

  it("reads the AI keys only in lib/ai/config.ts, which is server-only", () => {
    const readers = readsByFile
      .filter((f) => f.variables.some((v) => SERVER_ONLY.includes(v)))
      .map((f) => f.file);
    expect(readers).toEqual([AI_CONFIG]);
    const config = readsByFile.find((f) => f.file === AI_CONFIG);
    expect(config?.source).toMatch(/^import "server-only";$/m);
  });

  it("marks every file in lib/ai as server-only", () => {
    const aiFiles = readsByFile.filter((f) => f.file.startsWith(path.join("lib", "ai") + path.sep));
    expect(aiFiles.length).toBeGreaterThan(0);
    expect(
      aiFiles.filter((f) => !/^import "server-only";$/m.test(f.source)).map((f) => f.file),
    ).toEqual([]);
  });
});

describe("the keep-alive workflow (.github/workflows/keep-alive.yml)", () => {
  const workflow = readFileSync(
    new URL("../../../.github/workflows/keep-alive.yml", import.meta.url),
    "utf8",
  );

  it("runs every day and has a manual run button", () => {
    expect(workflow).toMatch(/^on:\n {2}schedule:\n {4}- cron: "[^"]+"\n {2}workflow_dispatch:/m);
  });

  it("uses only the public URL and key, and no other permissions", () => {
    const secrets = new Set([...workflow.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]));
    expect([...secrets].sort()).toEqual(["SUPABASE_ANON_KEY", "SUPABASE_URL"]);
    expect(workflow).not.toMatch(/service_role|SERVICE_ROLE|sb_secret_/i);
    expect(workflow).toMatch(/^permissions: \{\}$/m);
  });

  it("makes one read-only request to a public table", () => {
    expect(workflow.match(/\bcurl\b/g)).toHaveLength(1);
    // A GET: no other method and no request body.
    expect(workflow).not.toMatch(/\s(-X|--request|-d|--data[\w-]*|-F|--form)\s/);
    expect(workflow).toContain('/rest/v1/surah?select=number&limit=1"');
  });
});
