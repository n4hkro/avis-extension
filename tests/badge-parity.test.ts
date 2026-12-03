import { describe, expect, it } from "vitest";
import {
  type BadgeAction,
  type BadgeFixture,
  runBadges,
} from "./helpers/badge-harness";

async function parity(fixture: BadgeFixture, actions: BadgeAction[] = []) {
  const original = await runBadges(fixture, actions, "upstream");
  const migrated = await runBadges(fixture, actions, "typescript");
  expect(migrated).toEqual(original);
  expect(migrated.final.networkRequests).toBe(0);
  return migrated;
}

const table =
  '<table><tbody><tr data-row-key="ExamineDoc#doc#task#NEW"><td class="ant-table-selection-column"><input type="checkbox"></td><td class="content">Notice title</td></tr></tbody></table>';

describe("read-only task labels preserve all upstream DOM behavior", () => {
  it("skips the selection column and decorates the first content cell", async () => {
    const result = await parity({ html: table });
    expect(result.initial.badges).toEqual([
      {
        text: "examinedoc",
        taskType: "ExamineDoc",
        parent: "content",
        ariaHidden: "true",
      },
    ]);
    expect(result.initial.style).toContain("color:#168247");
    expect(result.initial.api).toEqual({
      configurable: false,
      writable: false,
    });
  });

  it("recognizes an empty checkbox cell without a selection class", async () => {
    const result = await parity({
      html: table.replace(' class="ant-table-selection-column"', ""),
    });
    expect(result.initial.badges[0]?.parent).toBe("content");
  });

  it("handles ARIA row/gridcell markup and excludes role=checkbox", async () => {
    const result = await parity({
      html:
        '<div role="row" data-row-key="OutDocExamine#doc#task#NEW">' +
        '<div role="checkbox"></div><div role="gridcell" class="empty"></div>' +
        '<div role="cell" class="content">Outgoing notice</div></div>',
    });
    expect(result.initial.badges[0]).toMatchObject({
      parent: "content",
      text: "outdocexamine",
    });
  });

  it("falls back to the row itself for non-table containers", async () => {
    const result = await parity({
      html: '<div class="fallback" data-row-key="AdminDocReview#doc#task#NEW">Admin notice</div>',
    });
    expect(result.initial.badges[0]?.parent).toBe("fallback");
  });

  it("decorates a row only once when a descendant also exposes the same key", async () => {
    const result = await parity({
      html: table.replace(
        "Notice title",
        '<span data-row-key="ExamineDoc#doc#task#NEW">Notice title</span>',
      ),
    });
    expect(result.initial.badges).toHaveLength(1);
  });

  it.each(["data-row-key", "rowKey", "recordKey"])(
    "reads React props field %s",
    async (property) => {
      const result = await parity({
        html: table.replace(' data-row-key="ExamineDoc#doc#task#NEW"', ""),
        reactKeys: [
          {
            selector: "tr",
            kind: "props",
            property,
            key: "IntDocExamine#doc#task#NEW",
          },
        ],
      });
      expect(result.initial.badges[0]?.text).toBe("intdocexamine");
    },
  );

  it.each([false, true])(
    "reads React fiber ancestors (pendingProps=%s)",
    async (pending) => {
      const result = await parity({
        html: table.replace(' data-row-key="ExamineDoc#doc#task#NEW"', ""),
        reactKeys: [
          {
            selector: "tr",
            kind: "fiber",
            depth: 5,
            pending,
            key: "AdminDocReview#doc#task#NEW",
          },
        ],
      });
      expect(result.initial.badges[0]?.text).toBe("admindocreview");
    },
  );

  it("does not search beyond the upstream fiber depth limit", async () => {
    const result = await parity({
      html: table.replace(' data-row-key="ExamineDoc#doc#task#NEW"', ""),
      reactKeys: [
        {
          selector: "tr",
          kind: "fiber",
          depth: 6,
          key: "ExamineDoc#doc#task#NEW",
        },
      ],
    });
    expect(result.initial.badges).toEqual([]);
  });

  it.each(["invalid#key", "1BadType#doc#task#NEW", "<bad>#doc#task#NEW"])(
    "ignores malformed row key %s",
    async (key) => {
      const result = await parity({
        html: table.replace(
          "ExamineDoc#doc#task#NEW",
          key.replace("<", "&lt;").replace(">", "&gt;"),
        ),
      });
      expect(result.initial.badges).toEqual([]);
    },
  );

  it("also labels well-formed future task types as visual information", async () => {
    const result = await parity({
      html: table.replace("ExamineDoc#", "FutureTask#"),
    });
    expect(result.initial.badges[0]?.text).toBe("futuretask");
  });

  it("keeps one API instance, stylesheet and badge on reinjection", async () => {
    const result = await parity({ html: table }, [
      { type: "inject" },
      { type: "inject" },
    ]);
    expect(result.final.badges).toHaveLength(1);
    expect(result.final.styles).toBe(1);
    expect(result.final.html).toBe(result.initial.html);
  });

  it("updates the existing label after a React row-key mutation", async () => {
    const result = await parity({ html: table }, [
      { type: "key", selector: "tr", value: "OutDocExamine#doc#task#NEW" },
    ]);
    expect(result.final.badges).toHaveLength(1);
    expect(result.final.badges[0]?.text).toBe("outdocexamine");
  });

  it("labels rows added after the initial scan", async () => {
    const result = await parity({ html: table }, [
      {
        type: "append",
        selector: "tbody",
        html: '<tr data-row-key="IntDocExamine#doc2#task2#NEW"><td>Internal notice</td></tr>',
      },
    ]);
    expect(result.final.badges).toHaveLength(2);
  });

  it("disconnects the observer and supports an explicit rescan on reinjection", async () => {
    const appended = {
      type: "append" as const,
      selector: "tbody",
      html: '<tr data-row-key="IntDocExamine#doc2#task2#NEW"><td>Internal notice</td></tr>',
    };
    const disconnected = await parity({ html: table }, [
      { type: "disconnect" },
      appended,
    ]);
    expect(disconnected.final.badges).toHaveLength(1);
    const rescanned = await parity({ html: table }, [
      { type: "disconnect" },
      appended,
      { type: "inject" },
    ]);
    expect(rescanned.final.badges).toHaveLength(2);
  });
});
