import { describe, expect, it } from "vitest";
import { type BadgeFixture, runBadges } from "./helpers/badge-harness";

const fixture: BadgeFixture = {
  html: "<table><tbody><tr><td>Original title</td></tr></tbody></table>",
  reactKeys: [
    {
      selector: "tr",
      kind: "props",
      property: "rowKey",
      key: "ExamineDoc#doc#task#NEW",
    },
  ],
};
describe("current audit: recycled React row labels (24)", () => {
  it("updates on a React key change accompanied only by a character-data mutation", async () => {
    const result = await runBadges(fixture, [
      {
        type: "react-key",
        selector: "tr",
        value: "OutDocExamine#new-doc#new-task#NEW",
      },
      { type: "text", selector: "td", value: "Changed title" },
    ]);
    expect(result.initial.badges[0]?.taskType).toBe("ExamineDoc");
    expect(result.final.badges[0]?.taskType).toBe("OutDocExamine");
  });
  it("rescans pure JS props changes with no DOM mutation", async () => {
    const result = await runBadges(fixture, [
      {
        type: "react-key",
        selector: "tr",
        value: "IntDocExamine#new-doc#new-task#NEW",
      },
      { type: "tick" },
    ]);
    expect(result.final.badges[0]?.taskType).toBe("IntDocExamine");
    expect(result.final.networkRequests).toBe(0);
  });
  it("stops its observer and periodic scan when disconnected", async () => {
    const result = await runBadges(fixture, [
      { type: "disconnect" },
      {
        type: "react-key",
        selector: "tr",
        value: "OutDocExamine#new-doc#new-task#NEW",
      },
      { type: "text", selector: "td", value: "Changed title" },
      { type: "tick" },
    ]);
    expect(result.final.badges[0]?.taskType).toBe("ExamineDoc");
  });
});
