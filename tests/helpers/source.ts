import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
export type EntrypointName = "engine" | "popup" | "badges";

const entrypoints = {
  engine: "src/entrypoints/console.ts",
  popup: "src/entrypoints/popup/main.ts",
  badges: "src/entrypoints/tasktype-badges.ts",
} as const;

const upstreamFiles = {
  engine: "console.js.txt",
  popup: "popup.js.txt",
  badges: "tasktype-badges.js.txt",
} as const;

export function readProject(path: string): string {
  return readFileSync(resolve(projectRoot, path), "utf8");
}

export function upstreamCode(name: EntrypointName): string {
  return readProject("tests/fixtures/upstream/" + upstreamFiles[name]);
}

/** Compile types away and unwrap only WXT's build-time entrypoint declaration. */
export function entrypointCode(name: EntrypointName): string {
  const js = ts.transpileModule(readProject(entrypoints[name]), {
    fileName: entrypoints[name],
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      verbatimModuleSyntax: true,
    },
  }).outputText;
  const source = ts.createSourceFile(
    entrypoints[name] + ".js",
    js,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.JS,
  );

  const wrapper = source.statements.find(ts.isExportAssignment);
  let statements: readonly ts.Statement[] = source.statements;
  if (wrapper) {
    if (!ts.isCallExpression(wrapper.expression)) {
      throw new Error("Expected a WXT entrypoint call.");
    }
    const main = wrapper.expression.arguments[0];
    if (!main || !ts.isArrowFunction(main) || !ts.isBlock(main.body)) {
      throw new Error("Expected a WXT main function with a block body.");
    }
    if (name === "engine") {
      const returned = main.body.statements[0];
      if (
        main.body.statements.length !== 1 ||
        !returned ||
        !ts.isReturnStatement(returned) ||
        !returned.expression
      ) {
        throw new Error(
          "The engine entrypoint must return the original injected Promise.",
        );
      }
      return returned.expression.getText(source) + ";";
    }
    statements = main.body.statements;
  }

  return statements
    .filter(
      (node) =>
        !ts.isImportDeclaration(node) &&
        !ts.isExportDeclaration(node) &&
        !ts.isExportAssignment(node),
    )
    .map((node) => node.getText(source))
    .join("\n");
}

/**
 * Compare executable syntax, including declarations, operators, literal values,
 * async modifiers, call order and variable binding kinds. Only redundant
 * parentheses and trivia are ignored; no statement or branch is excluded.
 */
export function runtimeStructure(code: string): string {
  const source = ts.createSourceFile(
    "runtime.js",
    code,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.JS,
  );
  const visit = (node: ts.Node): unknown => {
    if (ts.isParenthesizedExpression(node)) return visit(node.expression);
    const children: unknown[] = [];
    ts.forEachChild(node, (child) => {
      children.push(visit(child));
    });
    let value: string | number | undefined;
    if (
      ts.isIdentifier(node) ||
      ts.isStringLiteralLike(node) ||
      ts.isNumericLiteral(node) ||
      ts.isRegularExpressionLiteral(node)
    ) {
      value = node.text;
    } else if (ts.isVariableDeclarationList(node)) {
      value = node.flags & (ts.NodeFlags.Const | ts.NodeFlags.Let);
    }
    return [ts.SyntaxKind[node.kind], value ?? null, children];
  };
  return JSON.stringify(visit(source));
}

export function assertSameRuntime(name: EntrypointName): string {
  let originalSource = upstreamCode(name);
  if (name === "engine") {
    // The explicit bug fix wires the popup's existing task selection/limit
    // into CONFIG. Normalize only those two original hard-coded defaults so
    // the remaining engine syntax is still compared in full.
    const previous = "    TASK_TYPE_FILTERS: null,\n    MAX_TASKS: 0,";
    const corrected =
      "    TASK_TYPE_FILTERS: extensionOptions?.taskTypes ?? null,\n" +
      "    MAX_TASKS: extensionOptions?.maxTasks ?? 0,";
    if (originalSource.split(previous).length !== 2) {
      throw new Error("Expected one upstream task-filter default block.");
    }
    originalSource = originalSource.replace(previous, corrected);
  }
  const original = runtimeStructure(originalSource);
  const migrated = runtimeStructure(entrypointCode(name));
  if (original !== migrated) {
    let offset = 0;
    while (offset < original.length && original[offset] === migrated[offset]) {
      offset++;
    }
    throw new Error(
      name +
        " executable syntax differs at " +
        offset +
        "\nUpstream: " +
        original.slice(Math.max(0, offset - 100), offset + 180) +
        "\nMigrated: " +
        migrated.slice(Math.max(0, offset - 100), offset + 180),
    );
  }
  return createHash("sha256").update(original).digest("hex");
}
