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
      return (
        "(" +
        main.getText(source) +
        ")(); window.__AVIS_EXTENSION_LAUNCH__(window.__AVIS_EXTENSION_CONFIG__);"
      );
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

/** Record deliberate runtime differences without freezing legacy bugs. */
export function runtimeComparison(name: EntrypointName) {
  const original = runtimeStructure(upstreamCode(name));
  const current = runtimeStructure(entrypointCode(name));
  return {
    identical: original === current,
    upstreamSha256: createHash("sha256").update(original).digest("hex"),
    currentSha256: createHash("sha256").update(current).digest("hex"),
  };
}

/** Exercise production helpers without allocating oversized files or waiting a minute. */
export function engineFunctions(...names: string[]): string {
  const source = ts.createSourceFile(
    "engine.js",
    entrypointCode("engine"),
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.JS,
  );
  const declarations = new Map<string, string>();
  const visit = (node: ts.Node) => {
    if (
      ts.isFunctionDeclaration(node) &&
      node.name &&
      names.includes(node.name.text)
    )
      declarations.set(node.name.text, node.getText(source));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names
    .map((name) => {
      const code = declarations.get(name);
      if (!code) throw new Error("Missing engine function: " + name);
      return code;
    })
    .join("\n");
}
