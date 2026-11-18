import { describe, expect, it } from "vitest";
import {
  BODY_MAX,
  FILTERS,
  FILTER_LABEL,
  STATUS_LABEL,
  bodyProblem,
  filterSuggestions,
  isUnseen,
  quickAction,
  newestFirst,
  statusCounts,
} from "@/lib/suggestions";

const s = (id: string, status: "new" | "planned" | "done" | "resolved" | "declined", at: string) => ({ id, status, created_at: at });

describe("labels", () => {
  it("uses the plan's chip wording, with declined reading 'Not now'", () => {
    expect(STATUS_LABEL).toEqual({ new: "New", planned: "Planned", done: "Done", resolved: "Resolved", declined: "Not now" });
    expect(FILTERS).toEqual(["all", "new", "planned", "done", "resolved", "declined"]);
    expect(FILTER_LABEL.all).toBe("All");
  });
});

describe("bodyProblem", () => {
  it("needs 5 to 1,000 characters, ignoring surrounding spaces", () => {
    expect(bodyProblem("")).toMatch(/at least 5/);
    expect(bodyProblem("    hi    ")).toMatch(/at least 5/);
    expect(bodyProblem("12345")).toBeNull();
    expect(bodyProblem("x".repeat(BODY_MAX))).toBeNull();
    expect(bodyProblem("x".repeat(BODY_MAX + 1))).toMatch(/1,000/);
  });
});

describe("inbox helpers", () => {
  const list = [s("a", "new", "2026-11-14"), s("b", "done", "2026-11-12"), s("c", "new", "2026-11-16"), s("d", "declined", "2026-11-10"), s("e", "planned", "2026-11-15")];
  it("counts each status and the total", () => {
    expect(statusCounts(list)).toEqual({ all: 5, new: 2, planned: 1, done: 1, resolved: 0, declined: 1 });
    expect(statusCounts([])).toEqual({ all: 0, new: 0, planned: 0, done: 0, resolved: 0, declined: 0 });
  });
  it("filters by status, with All showing everything", () => {
    expect(filterSuggestions(list, "new").map((x) => x.id)).toEqual(["a", "c"]);
    expect(filterSuggestions(list, "all")).toHaveLength(5);
    expect(filterSuggestions(list, "done").map((x) => x.id)).toEqual(["b"]);
  });
  it("sorts newest first without changing the input", () => {
    expect(newestFirst(list).map((x) => x.id)).toEqual(["c", "e", "a", "b", "d"]);
    expect(list[0].id).toBe("a");
  });
});

describe("quick buttons", () => {
  it("Done! saves done with the reply 'Done!' when the reply is empty", () => {
    expect(quickAction("done", "")).toEqual({ status: "done", note: "Done!" });
    expect(quickAction("done", "   ")).toEqual({ status: "done", note: "Done!" });
  });
  it("Done! keeps a reply the admin typed", () => {
    expect(quickAction("done", " Shipped on Friday ")).toEqual({ status: "done", note: "Shipped on Friday" });
  });
  it("Resolved leaves the reply exactly as it is, empty stays empty", () => {
    expect(quickAction("resolved", "")).toEqual({ status: "resolved", note: null });
    expect(quickAction("resolved", "You can already do this from Plans")).toEqual({
      status: "resolved",
      note: "You can already do this from Plans",
    });
  });
});

describe("isUnseen", () => {
  it("is true only for a New suggestion no admin has opened", () => {
    expect(isUnseen({ status: "new", seen_at: null })).toBe(true);
    expect(isUnseen({ status: "new", seen_at: "2026-11-17T10:00:00Z" })).toBe(false);
    expect(isUnseen({ status: "planned", seen_at: null })).toBe(false);
  });
});
