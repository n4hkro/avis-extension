import { describe, expect, it } from "vitest";
import { fixtureResponse, runEngine } from "./helpers/engine-harness";

const contracts = [
  {
    taskType: "AdminDocReview",
    status: "/api/order/public/v1/tasks/exec/review/number-task-1",
    read: "PUT /api/order/public/v1/tasks/review/complete/number-task-1",
  },
  {
    taskType: "ExamineDoc",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    read: "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead",
  },
  {
    taskType: "IntDocExamine",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
    read: "POST /api/internal/public/v1/tasks/acquaintce/task-1/markAsRead",
  },
  {
    taskType: "OutDocExamine",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
    read: "POST /api/outgoing/public/v1/tasks/acquaintance/task-1/markAsRead",
  },
];

describe.each(contracts)(
  "one notification at a time: $taskType",
  (contract) => {
    it("waits for a delayed read after all downloads before touching the next notice", async () => {
      const events: string[] = [];
      let readRequested = false;
      let readPolls = 0;
      const result = await runEngine({
        tasks: [
          {
            taskType: contract.taskType,
            neverConfirmRead: true,
            files: [
              { id: "first-file", name: "first.pdf" },
              { id: "second-file", name: "second.pdf" },
            ],
          },
          {
            taskType: "ExamineDoc",
            taskId: "next-task",
            documentId: "next-document",
            files: [{ id: "next-file", name: "next.pdf" }],
          },
        ],
        preparePage(window) {
          const fetch = window.fetch;
          const post = window.postMessage;
          window.postMessage = (message) => {
            if (message.request?.type === "download/wait")
              events.push("download-complete");
            post(message, "*");
          };
          window.fetch = async (...args) => {
            const url = new URL(String(args[0]));
            const key = `${args[1]?.method ?? "GET"} ${url.pathname}`;
            if (/next-task|next-document|next-file/.test(url.href))
              events.push("next-notice");
            const response = await fetch(...args);
            if (key === contract.read) {
              readRequested = true;
              events.push("read-request");
            }
            if (readRequested && key === `GET ${contract.status}`) {
              const isRead = ++readPolls >= 11;
              events.push(isRead ? "read-confirmed" : "read-pending");
              return fixtureResponse({
                json: {
                  downloaded: true,
                  isRead,
                  task: { status: isRead ? "READ" : "IN_PROGRESS" },
                },
              });
            }
            return response;
          };
        },
      });

      expect(result.report?.results.map((task) => task.status)).toEqual([
        "READ_MARKED",
        "READ_MARKED",
      ]);
      expect(result.report?.results[0]?.readConfirmation?.attempts).toBe(11);
      expect(events.slice(0, 3)).toEqual([
        "download-complete",
        "download-complete",
        "read-request",
      ]);
      expect(events.indexOf("next-notice")).toBeGreaterThan(
        events.indexOf("read-confirmed"),
      );
      expect(events.filter((event) => event === "read-request")).toHaveLength(
        1,
      );
      expect(result.report?.summary.outcome).toBe("success");
    });

    it("finishes an unconfirmed notice with an error and continues the queue", async () => {
      const result = await runEngine({
        tasks: [
          { taskType: contract.taskType, neverConfirmRead: true },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
      });
      expect(result.report?.results.map((task) => task.status)).toEqual([
        "SERVER_READ_UNCONFIRMED",
        "READ_MARKED",
      ]);
      expect(result.report?.results[0]?.readConfirmation?.attempts).toBe(
        result.report?.config.SERVER_READ_POLL_ATTEMPTS,
      );
      expect(result.report?.summary).toMatchObject({
        completedWithErrors: true,
        taskErrors: 1,
        readMarkedTotal: 1,
        haltedOnTask: null,
      });
      const firstRead = result.requests.filter(
        (request) => `${request.method} ${request.path}` === contract.read,
      );
      expect(firstRead).toHaveLength(1);
    });

    it("ends a slow confirmation at the time budget and still processes the next notice", async () => {
      let readRequested = false;
      const result = await runEngine({
        tasks: [
          { taskType: contract.taskType, neverConfirmRead: true },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
        preparePage(window) {
          const fetch = window.fetch;
          const clock = (window as Window & { Date: DateConstructor }).Date;
          const now = clock.now();
          window.fetch = async (...args) => {
            const path = new URL(String(args[0])).pathname;
            const key = `${args[1]?.method ?? "GET"} ${path}`;
            const response = await fetch(...args);
            if (key === contract.read) readRequested = true;
            if (readRequested && key === `GET ${contract.status}`)
              clock.now = () => now + 60_000;
            return response;
          };
        },
      });
      expect(result.report?.results.map((task) => task.status)).toEqual([
        "SERVER_READ_UNCONFIRMED",
        "READ_MARKED",
      ]);
      expect(result.report?.results[0]?.readConfirmation?.attempts).toBe(1);
      expect(result.report?.summary.haltedOnTask).toBeNull();
    });
  },
);
