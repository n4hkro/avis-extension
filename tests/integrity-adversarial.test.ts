import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import {
  signedBdocFixture,
  unicodePathExtra,
  zipFixture,
} from "./helpers/archive";
import { runEngine } from "./helpers/engine-harness";
import { engineFunctions } from "./helpers/source";

const later = { taskType: "IntDocExamine", taskId: "later-task" };
const runArchive = (body: Uint8Array<ArrayBuffer>, name = "audit.zip") =>
  runEngine({
    tasks: [
      { taskType: "ExamineDoc", files: [{ id: "file-1", name, body }] },
      later,
    ],
  });
function expectBlocked(result: Awaited<ReturnType<typeof runEngine>>) {
  expect(result.downloads).toEqual([]);
  expect(result.requests.some((request) => request.method !== "GET")).toBe(
    false,
  );
  expect(
    result.requests.some((request) => request.path.includes("later-task")),
  ).toBe(false);
  expect(result.report?.summary.outcome).toBe("error");
}

describe("continuous audit: archive path ambiguity", () => {
  it.each([
    "../outside.txt",
    "dir/../../outside.txt",
    "/absolute.txt",
    "C:/absolute.txt",
    "a\\b.txt",
    "null\u0000name.txt",
    "one/./two.txt",
    "one//two.txt",
  ])("rejects unsafe or ambiguous archive path %j", async (name) => {
    expectBlocked(await runArchive(zipFixture([{ name, body: "payload" }])));
  });
  it("does not let a Windows path alias overwrite a signed payload", async () => {
    const body = await signedBdocFixture({
      extraFiles: [
        {
          name: "META-INF/signaturePayload.xml/../document.pdf",
          body: "unsigned replacement",
        },
      ],
    });
    expectBlocked(await runArchive(body, "audit.bdoc"));
  });
  it("accepts nested Unicode payload paths and empty directory entries", async () => {
    const result = await runArchive(
      zipFixture([
        { name: "əlavə/", body: "" },
        { name: "əlavə/通知.txt", body: "payload", method: 8 },
      ]),
    );
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });
  it("rejects a directory entry carrying unsigned payload bytes", async () => {
    expectBlocked(
      await runArchive(
        await signedBdocFixture({
          extraFiles: [{ name: "unsigned.pdf/", body: "unsigned payload" }],
        }),
        "audit.bdoc",
      ),
    );
  });
  it.each([
    ["../outside.txt", "safe.txt"],
    ["C:/outside.txt", "safe.txt"],
    ["folder\\outside.txt", "safe.txt"],
    ["folder/", "file.txt"],
    ["file.txt", "META-INF/signature-hidden.xml"],
  ])(
    "rejects an unsafe or conflicting legacy/Unicode path pair: %s -> %s",
    async (legacyName, unicodeName) => {
      const rawName = new TextEncoder().encode(legacyName);
      expectBlocked(
        await runArchive(
          zipFixture([
            {
              name: legacyName,
              rawName,
              flags: 0,
              extra: unicodePathExtra(rawName, unicodeName),
              body: "payload",
            },
          ]),
        ),
      );
    },
  );
  it("rejects duplicate legacy paths hidden behind different Unicode names", async () => {
    const rawName = new TextEncoder().encode("same.txt");
    expectBlocked(
      await runArchive(
        zipFixture([
          { name: "same.txt", body: "first" },
          {
            name: "same.txt",
            rawName,
            flags: 0,
            extra: unicodePathExtra(rawName, "different.txt"),
            body: "second",
          },
        ]),
      ),
    );
  });
  it("requires signatures for payloads inside a signature-prefixed directory", async () => {
    expectBlocked(
      await runArchive(
        await signedBdocFixture({
          extraFiles: [
            {
              name: "META-INF/signature-uploads/unsigned.xml",
              body: "unsigned payload",
            },
          ],
        }),
        "audit.bdoc",
      ),
    );
  });
});

describe("continuous audit: XML identity and resource bounds", () => {
  it.each([
    {
      name: "oversized",
      transformXml: (xml: string) =>
        xml.replace(
          "</Signature>",
          "<Object>" + "x".repeat(2 * 1024 * 1024) + "</Object></Signature>",
        ),
    },
    {
      name: "DTD",
      transformXml: (xml: string) =>
        '<!DOCTYPE Signature [<!ENTITY extra "payload">]>' + xml,
    },
    {
      name: "deep",
      transformXml: (xml: string) =>
        xml.replace(
          "</Signature>",
          "<Object>".repeat(70) + "</Object>".repeat(70) + "</Signature>",
        ),
    },
    {
      name: "many elements",
      transformXml: (xml: string) =>
        xml.replace(
          "</Signature>",
          "<Object>" + "<Extra/>".repeat(20_001) + "</Object></Signature>",
        ),
    },
    {
      name: "duplicate ID",
      transformXml: (xml: string) =>
        xml.replace(
          "</Signature>",
          '<Object Id="same"></Object><Object ID="same"></Object></Signature>',
        ),
    },
  ])(
    "rejects a cryptographically intact signature with unsupported XML structure: $name",
    async ({ transformXml }) => {
      expectBlocked(
        await runArchive(
          await signedBdocFixture({ transformXml }),
          "unsupported-xml.bdoc",
        ),
      );
    },
  );
  it("rejects ambiguous duplicate XML ID targets instead of choosing the first", () => {
    const dom = new JSDOM();
    try {
      const xml = new dom.window.DOMParser().parseFromString(
        '<Root><Signed Id="duplicate">one</Signed><Unsigned ID="duplicate">two</Unsigned></Root>',
        "application/xml",
      );
      const find = new Function(
        engineFunctions("findById") + ";return findById;",
      )() as (xml: Document, id: string) => Element | null;
      expect(() => find(xml, "duplicate")).toThrow(/ID/);
    } finally {
      dom.window.close();
    }
  });
  it("bounds the signature XML before invoking DOMParser", async () => {
    const dom = new JSDOM();
    let parseCalls = 0;
    class Parser {
      parseFromString(xml: string, type: DOMParserSupportedType) {
        ++parseCalls;
        return new dom.window.DOMParser().parseFromString(xml, type);
      }
    }
    try {
      const verify = new Function(
        "DOMParser",
        "CONFIG",
        engineFunctions("singleXmlChild", "verifyBdocSignature") +
          ";return verifyBdocSignature;",
      )(Parser, { MAX_SIGNATURE_XML_BYTES: 1024 }) as (
        files: Map<string, Uint8Array<ArrayBuffer>>,
      ) => Promise<{ verified: boolean }>;
      const result = await verify(
        new Map([
          [
            "META-INF/signatures0.xml",
            new TextEncoder().encode("<Root>" + "x".repeat(2048) + "</Root>"),
          ],
        ]),
      );
      expect(result.verified).toBe(false);
      expect(parseCalls).toBe(0);
    } finally {
      dom.window.close();
    }
  });
  it("rejects an XML DTD before parsing entity declarations", async () => {
    const dom = new JSDOM();
    let parseCalls = 0;
    class Parser {
      parseFromString(xml: string, type: DOMParserSupportedType) {
        ++parseCalls;
        return new dom.window.DOMParser().parseFromString(xml, type);
      }
    }
    try {
      const verify = new Function(
        "DOMParser",
        "CONFIG",
        engineFunctions("singleXmlChild", "verifyBdocSignature") +
          ";return verifyBdocSignature;",
      )(Parser, { MAX_SIGNATURE_XML_BYTES: 2048 }) as (
        files: Map<string, Uint8Array<ArrayBuffer>>,
      ) => Promise<{ verified: boolean }>;
      const result = await verify(
        new Map([
          [
            "META-INF/signatures0.xml",
            new TextEncoder().encode(
              '<!DOCTYPE Root [<!ENTITY a "expanded">]><Root>&a;</Root>',
            ),
          ],
        ]),
      );
      expect(result.verified).toBe(false);
      expect(parseCalls).toBe(0);
    } finally {
      dom.window.close();
    }
  });
});
