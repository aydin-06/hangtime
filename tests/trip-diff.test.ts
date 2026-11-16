import { describe, expect, it } from "vitest";
import { changedFields, describeChange, showValue, type TripFields } from "@/lib/trip-diff";
import type { TripItem } from "@/lib/types";

const trip: TripFields = { name: "Rio", destination: "Rio de Janeiro", start_date: "2027-03-21", end_date: "2027-03-28", timezone: "America/Sao_Paulo", summary: null };
const item = (over: Partial<TripItem> = {}): TripItem => ({
  id: "i1", trip_id: "t", kind: "lodging", title: "Casa Leblon", body: null, location: "Leblon", url: null,
  starts_at: "2027-03-21T15:00:00", ends_at: null, idea_id: null, sort: 0, updated_by: null, updated_at: "", ...over,
});

describe("describeChange", () => {
  it("shows only trip fields that differ from now, old and new side by side", () => {
    const v = describeChange({ target: "trip", action: "update", payload: { name: "Rio 2027", destination: "Rio de Janeiro", end_date: "2027-03-29" } }, { trip, item: null });
    expect(v.kind).toBe("trip");
    expect(v.changes).toEqual([
      { label: "Name", before: "Rio", after: "Rio 2027" },
      { label: "End date", before: "Sun Mar 28, 2027", after: "Mon Mar 29, 2027" },
    ]);
  });

  it("describes a new item with its fields and no 'before'", () => {
    const v = describeChange({ target: "item", action: "create", payload: { kind: "itinerary", title: "Beach day", location: "Ipanema", starts_at: "2027-03-22T00:00:00", body: "" } }, { trip, item: null });
    expect(v.heading).toBe("Add to Itinerary: Beach day");
    expect(v.changes).toEqual([
      { label: "Title", before: null, after: "Beach day" },
      { label: "Where", before: null, after: "Ipanema" },
      { label: "Starts", before: null, after: "Mon Mar 22" }, // midnight = no set time
    ]);
  });

  it("compares an update against the item's CURRENT values", () => {
    const req = { target: "item" as const, action: "update" as const, payload: { title: "Casa Leblon", location: "Ipanema", starts_at: "2027-03-21T16:30:00" } };
    const before = describeChange(req, { trip, item: item() });
    expect(before.changes.map((c) => c.label)).toEqual(["Where", "Starts"]); // the title already matches
    // another approved edit changed the location in the meantime
    const after = describeChange(req, { trip, item: item({ location: "Ipanema" }) });
    expect(after.changes.map((c) => c.label)).toEqual(["Starts"]);
    expect(after.changes[0]).toEqual({ label: "Starts", before: "Sun Mar 21, 3:00 PM", after: "Sun Mar 21, 4:30 PM" });
  });

  it("shows the item being removed for a delete", () => {
    const v = describeChange({ target: "item", action: "delete", payload: {} }, { trip, item: item({ body: "Door code in the chat" }) });
    expect(v.kind).toBe("delete");
    expect(v.heading).toBe("Remove from Where we're staying: Casa Leblon");
    expect(v.changes.map((c) => c.label)).toEqual(["Title", "Where", "Starts", "Notes"]);
    expect(v.changes.every((c) => c.after === null)).toBe(true);
  });

  it("flags an update or delete whose item is gone", () => {
    expect(describeChange({ target: "item", action: "update", payload: { title: "x" } }, { trip, item: null }).gone).toBe(true);
    expect(describeChange({ target: "item", action: "delete", payload: {} }, { trip, item: null }).gone).toBe(true);
  });
});

describe("showValue", () => {
  it("treats empty values as null and keeps trip times unconverted", () => {
    expect(showValue("title", "")).toBeNull();
    expect(showValue("url", null)).toBeNull();
    expect(showValue("starts_at", "2027-03-21T19:30:00")).toBe("Sun Mar 21, 7:30 PM");
    expect(showValue("kind", "info")).toBe("Good to know");
  });
});

describe("changedFields", () => {
  it("returns only what changed, with empty strings as null", () => {
    const original = { title: "A", body: "old", url: null as string | null };
    expect(changedFields(original, { title: "A", body: "new", url: "" })).toEqual({ body: "new" });
    expect(changedFields(original, { title: "A", body: "", url: null })).toEqual({ body: null });
    expect(changedFields(original, { title: "A", body: "old", url: null })).toEqual({});
  });
});
