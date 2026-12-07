import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { runEngine } from "./helpers/engine-harness";

const ansiRtf = Buffer.concat([
  Buffer.from("{\\rtf1\\ansi\\ansicpg1252 Caf", "ascii"),
  Buffer.from([0xe9]),
  Buffer.from("}", "ascii"),
]);

describe("RTF byte and truncation boundaries", () => {
  it.each(["letter.rtf", "letter.doc"])(
    "preserves a complete ANSI RTF stored as %s",
    async (name) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "rtf", name, body: Uint8Array.from(ansiRtf) }],
          },
        ],
      });
      expect(result.report?.summary.readMarkedTotal).toBe(1);
      expect(result.report?.results[0]?.files[0]?.sha256).toBe(
        createHash("sha256").update(ansiRtf).digest("hex"),
      );
    },
  );

  it.each([
    "{\\rtf1\\ansi Truncated",
    "{\\rtf1\\ansi {Unclosed child}",
    "{\\rtf1\\ansi Complete}unexpected data",
    "{\\rtf1\\ansi \\'zz}",
    "{\\rtf1\\ansi \\bin20 short}",
    "{\\rtf1\\ansi \\bin-1 invalid}",
    "not an RTF document",
  ])(
    "rejects malformed RTF, keeping the next notification usable: %s",
    async (body) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "bad", name: "letter.rtf", body }],
          },
          {
            taskType: "ExamineDoc",
            taskId: "next-task",
            files: [{ id: "next", name: "next.pdf" }],
          },
        ],
      });
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      expect(result.report?.results[0]?.error).toBeTruthy();
      expect(result.report?.results[1]?.status).toBe("READ_MARKED");
      expect(result.downloads.map((f) => f.name)).toEqual(["next.pdf"]);
      expect(
        result.requests
          .filter((r) => r.method !== "GET")
          .every((r) => r.path.includes("next-task")),
      ).toBe(true);
    },
  );

  it.each([
    "{\\rtf1\\ansi Escaped \\{braces\\} and \\'e9}",
    "{\\rtf1\\ansi {\\*\\fixture\\bin4 {}\\x}Visible text}",
    "{\\rtf1\\ansi A document about <h1>Unauthorized</h1> responses.}",
    "{\\rtf1\\ansi Unicode \\u233? and {\\b nested text}.}\r\n",
  ])(
    "accepts complete RTF groups, escapes and binary spans: %s",
    async (body) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "rtf", name: "letter.rtf", body }],
          },
        ],
      });
      expect(result.report?.summary.readMarkedTotal).toBe(1);
    },
  );

  it("does not let an RTF alias override a required PDF format", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "rtf", name: "letter.rtf", body: "{\\rtf1 Letter}" }],
          attachments: [
            { fileId: "rtf", name: "letter.rtf" },
            { fileId: "rtf", fileName: "letter.pdf" },
          ],
        },
      ],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(0);
    expect(result.downloads).toEqual([]);
  });
});
