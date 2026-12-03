import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { createContext, Script } from "node:vm";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { assertSameRuntime, projectRoot, readProject } from "./helpers/source";

describe("upstream runtime preservation", () => {
  it.each(["engine", "popup", "badges"] as const)(
    "preserves executable nodes of %s apart from the wired task settings",
    (name) => {
      expect(assertSameRuntime(name)).toMatch(/^[a-f0-9]{64}$/);
    },
  );

  it("keeps the original popup stylesheet byte-for-byte", () => {
    expect(readProject("src/entrypoints/popup/style.css")).toBe(
      readProject("tests/fixtures/upstream/popup.css"),
    );
  });

  it("returns the engine Promise through WXT so Chrome waits for the original completion", async () => {
    const emitted = ts.transpileModule(
      readProject("src/entrypoints/console.ts"),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
        },
      },
    ).outputText;
    const source = ts.createSourceFile(
      "entrypoint.js",
      emitted,
      ts.ScriptTarget.ES2022,
      true,
    );
    const exported = source.statements.find(ts.isExportAssignment);
    expect(exported).toBeDefined();
    const context = createContext({
      window: { __AVIS_EXTENSION_RUNNING__: true },
      console: { warn: () => {} },
      defineUnlistedScript: (main: () => unknown) => ({ main }),
    });
    const result: unknown = new Script(
      "(" + exported!.expression.getText(source) + ").main()",
    ).runInContext(context, { timeout: 1000 });
    expect(typeof (result as PromiseLike<unknown> | undefined)?.then).toBe(
      "function",
    );
    await result;
  });

  it("keeps the popup markup, controls and text apart from build asset references", () => {
    const original = new JSDOM(
      readProject("tests/fixtures/upstream/popup.html"),
    );
    const migrated = new JSDOM(readProject("src/entrypoints/popup/index.html"));
    try {
      for (const document of [
        original.window.document,
        migrated.window.document,
      ]) {
        document.querySelector("link")?.remove();
        document.querySelector("script")?.remove();
      }
      expect(migrated.window.document.documentElement.outerHTML).toBe(
        original.window.document.documentElement.outerHTML,
      );
    } finally {
      original.window.close();
      migrated.window.close();
    }
  });

  it("ships no handwritten JavaScript runtime or unchecked TypeScript escape hatch", () => {
    const publicDirectory = resolve(projectRoot, "public");
    const publicFiles = existsSync(publicDirectory)
      ? readdirSync(publicDirectory, { recursive: true }).map(String)
      : [];
    expect(
      publicFiles.filter((name) => /\.(?:js|jsx|mjs|cjs)$/.test(name)),
    ).toEqual([]);
    for (const file of [
      "src/entrypoints/console.ts",
      "src/entrypoints/popup/main.ts",
      "src/entrypoints/tasktype-badges.ts",
      "src/features/task-processing/engine-types.ts",
    ]) {
      expect(readProject(file)).not.toMatch(
        /@ts-(?:nocheck|ignore)|\bas\s+any\b|:\s*any\b/,
      );
    }
  });
});
