import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { projectRoot, readProject } from "./helpers/source";

interface SourceFile {
  fixture: string;
  mode: string;
  bytes: number;
  lines: number;
  sha256: string;
  gitBlob: string;
}

const source = JSON.parse(
  readProject("tests/fixtures/upstream/source.json"),
) as {
  repository: string;
  commit: string;
  tree: string;
  files: Record<string, SourceFile>;
};
const fixtures = resolve(projectRoot, "tests/fixtures/upstream");

function gitObjectId(kind: "blob" | "tree", body: Buffer): string {
  return createHash("sha1")
    .update(Buffer.from(`${kind} ${body.length}\0`))
    .update(body)
    .digest("hex");
}

describe("upstream source provenance", () => {
  it.each(Object.entries(source.files))(
    "retains the exact Git blob and recorded metadata for %s",
    (_path, file) => {
      const contents = readFileSync(resolve(fixtures, file.fixture));
      const text = contents.toString("utf8");
      const lines = text
        ? text.split("\n").length - Number(text.endsWith("\n"))
        : 0;

      expect(file.mode).toBe("100644");
      expect(contents.byteLength).toBe(file.bytes);
      expect(lines).toBe(file.lines);
      expect(createHash("sha256").update(contents).digest("hex")).toBe(
        file.sha256,
      );
      expect(gitObjectId("blob", contents)).toBe(file.gitBlob);
    },
  );

  it("reconstructs the entire pinned upstream Git tree without a clone or network", () => {
    expect(source.repository).toBe("https://github.com/orkhust/avis");
    expect(source.commit).toBe("007fc23e0ccd9bace41eac28702508fc90a41ac3");
    expect(source.tree).toBe("4c928451004621200246b72ddd2ff1e773a11bf7");
    const names = Object.keys(source.files).sort();
    expect(names).toEqual([
      "README-EXTENSION.md",
      "console.js",
      "manifest.json",
      "popup.css",
      "popup.html",
      "popup.js",
      "tasktype-badges.js",
      "temp.json",
    ]);
    expect(readdirSync(fixtures).sort()).toEqual(
      [
        "source.json",
        ...Object.values(source.files).map((file) => file.fixture),
      ].sort(),
    );

    const tree = Buffer.concat(
      names.map((name) => {
        const file = source.files[name]!;
        const contents = readFileSync(resolve(fixtures, file.fixture));
        return Buffer.concat([
          Buffer.from(`${file.mode} ${name}\0`),
          Buffer.from(gitObjectId("blob", contents), "hex"),
        ]);
      }),
    );
    expect(gitObjectId("tree", tree)).toBe(source.tree);
  });
});
