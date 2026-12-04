import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runEngine } from "./helpers/engine-harness";
import { projectRoot, readProject, runtimeComparison } from "./helpers/source";

describe("runtime launch contract and upstream reference", () => {
  it("returns an explicit launch rejection for setup failure", async () => {
    const result = await runEngine({
      token: "invalid",
      tasks: [{ taskType: "ExamineDoc" }],
    });
    expect(result.launch).toMatchObject({
      started: false,
      error: expect.stringContaining("JWT tapılmadı"),
    });
    expect(result.running).toBe(false);
    expect(result.requests).toEqual([]);
  });

  it("refuses a concurrent launch without clearing the running flag", async () => {
    const result = await runEngine({ alreadyRunning: true });
    expect(result.launch).toMatchObject({ started: false });
    expect(result.running).toBe(true);
  });

  it("records deliberate fixes separately from the immutable upstream snapshot", () => {
    for (const name of ["engine", "popup", "badges"] as const) {
      const comparison = runtimeComparison(name);
      expect(comparison.upstreamSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(comparison.currentSha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it("ships typed runtime entrypoints without unchecked TypeScript suppression", () => {
    const directory = resolve(projectRoot, "public");
    const files = existsSync(directory)
      ? readdirSync(directory, { recursive: true }).map(String)
      : [];
    expect(files.filter((file) => /\.(?:js|jsx|mjs|cjs)$/.test(file))).toEqual(
      [],
    );
    for (const file of [
      "src/entrypoints/console.ts",
      "src/entrypoints/popup/main.ts",
      "src/entrypoints/tasktype-badges.ts",
      "src/entrypoints/download-bridge.ts",
    ]) {
      expect(readProject(file)).not.toMatch(
        /@ts-(?:nocheck|ignore)|\bas\s+any\b|:\s*any\b/,
      );
    }
  });
});
