import { describe, expect, it } from "vitest";
import {
  BODY_MAX,
  FILTERS,
  FILTER_LABEL,
  STATUS_LABEL,
  bodyProblem,
  filterSuggestions,
  newestFirst,
  statusCounts,
} from "@/lib/suggestions";

const s = (id: string, status: "new" | "planned" | "done" | "declined", at: string) => ({ id, status, created_at: at });

describe("labels", () => {
  it("uses the plan's chip wording, with declined reading 'Not now'", () => {
    expect(STATUS_LABEL).toEqual({ new: "New", planned: "Planned", done: "Done", declined: "Not now" });
    expect(FILTERS).toEqual(["all", "new", "planned", "done", "declined"]);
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
    expect(statusCounts(list)).toEqual({ all: 5, new: 2, planned: 1, done: 1, declined: 1 });
    expect(statusCounts([])).toEqual({ all: 0, new: 0, planned: 0, done: 0, declined: 0 });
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
