import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import {
  type EntrypointName,
  projectRoot,
  readProject,
  runtimeComparison,
} from "../tests/helpers/source.ts";

interface SourceFile {
  fixture: string;
  mode: string;
  bytes: number;
  lines: number;
  sha256: string;
  gitBlob: string;
}

const entrypoints = [
  ["engine", "console.js", "src/entrypoints/console.ts"],
  ["popup", "popup.js", "src/entrypoints/popup/main.ts"],
  ["badges", "tasktype-badges.js", "src/entrypoints/tasktype-badges.ts"],
] as const satisfies readonly (readonly [EntrypointName, string, string])[];

function namedFunctions(code: string, path: string) {
  const source = ts.createSourceFile(
    path,
    code,
    ts.ScriptTarget.ES2022,
    true,
    path.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS,
  );
  const functions: { name: string; line: number }[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name) {
      functions.push({
        name: node.name.text,
        line:
          source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return functions;
}

function main() {
  assert.equal(
    process.argv.length,
    3,
    "Usage: npm run audit:upstream -- <upstream-clone-directory>",
  );
  const clone = resolve(process.argv[2]!);
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", clone, ...args], {
      maxBuffer: 10 * 1024 * 1024,
    });
  const source = JSON.parse(
    readProject("tests/fixtures/upstream/source.json"),
  ) as {
    repository: string;
    commit: string;
    tree: string;
    files: Record<string, SourceFile>;
  };

  // Read Git objects directly: working-tree changes and Windows CRLF do not
  // change the baseline. No fetch, checkout or other mutation is performed.
  const commit = git("rev-parse", "HEAD").toString("utf8").trim();
  assert.equal(
    commit,
    source.commit,
    "Clone HEAD differs from the migration baseline",
  );
  const tree = git("rev-parse", commit + "^{tree}")
    .toString("utf8")
    .trim();
  assert.equal(tree, source.tree, "Upstream tree changed");
  const entries = git("ls-tree", "-rz", "--full-tree", commit)
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .map((entry) => {
      const match = /^(\d+) (\w+) ([a-f0-9]+)\t([\s\S]+)$/.exec(entry);
      assert(match, "Unexpected Git tree entry");
      const [, mode, kind, objectId, path] = match;
      return { mode, kind, objectId, path: path! };
    });
  assert.deepEqual(
    entries.map((entry) => entry.path).sort(),
    Object.keys(source.files).sort(),
    "Upstream file inventory differs; a source file was added or omitted",
  );

  const originals = new Map<string, Buffer>();
  const files = entries.map((entry) => {
    const metadata = source.files[entry.path]!;
    assert.equal(entry.kind, "blob", entry.path);
    assert.equal(entry.mode, metadata.mode, entry.path + " mode changed");
    assert.equal(
      entry.objectId,
      metadata.gitBlob,
      entry.path + " Git blob changed",
    );
    const original = git("cat-file", "blob", entry.objectId!);
    const fixture = readFileSync(
      resolve(projectRoot, "tests/fixtures/upstream", metadata.fixture),
    );
    assert(
      original.equals(fixture),
      entry.path + " fixture differs from GitHub source",
    );
    assert.equal(
      original.byteLength,
      metadata.bytes,
      entry.path + " size changed",
    );
    const sha256 = createHash("sha256").update(original).digest("hex");
    assert.equal(sha256, metadata.sha256, entry.path + " SHA-256 changed");
    const contents = original.toString("utf8");
    const lines = contents
      ? contents.split("\n").length - Number(contents.endsWith("\n"))
      : 0;
    assert.equal(lines, metadata.lines, entry.path + " line count changed");
    originals.set(entry.path, original);
    return { path: entry.path, ...metadata };
  });

  const runtime = entrypoints.map(([name, originalPath, typescriptPath]) => {
    const originalFunctions = namedFunctions(
      originals.get(originalPath)!.toString("utf8"),
      originalPath,
    );
    const migratedFunctions = namedFunctions(
      readProject(typescriptPath),
      typescriptPath,
    );
    return {
      name,
      originalPath,
      typescriptPath,
      // Includes anonymous callbacks, operators, literals, branches and call
      // order, not just the named function inventory below.
      executableRuntime: runtimeComparison(name),
      addedFunctions: migratedFunctions.filter(
        (item) =>
          !originalFunctions.some((original) => original.name === item.name),
      ),
      functions: originalFunctions.map((item) => ({
        name: item.name,
        upstreamLine: item.line,
        typescriptLine:
          migratedFunctions.find((current) => current.name === item.name)
            ?.line ?? null,
      })),
    };
  });
  const popupStylesheetIdentical = readFileSync(
    resolve(projectRoot, "src/entrypoints/popup/style.css"),
  ).equals(originals.get("popup.css")!);

  const reportPath = resolve(projectRoot, "test-results/upstream-audit.json");
  mkdirSync(resolve(projectRoot, "test-results"), { recursive: true });
  writeFileSync(
    reportPath,
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        repository: source.repository,
        clone,
        commit,
        tree,
        files,
        runtime,
        popupStylesheetIdentical,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    JSON.stringify(
      {
        commit,
        tree,
        originalFilesVerified: files.length,
        runtime: runtime.map((item) => ({
          script: item.originalPath,
          namedFunctionsPreserved: item.functions.filter(
            (fn) => fn.typescriptLine !== null,
          ).length,
          executableRuntime: item.executableRuntime,
        })),
        popupStylesheetIdentical,
        report: reportPath,
      },
      null,
      2,
    ),
  );
}

try {
  main();
} catch (error: unknown) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
