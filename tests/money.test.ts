import { describe, expect, it } from "vitest";
import { centsToInput, currencySymbol, formatMoney, parseAmount, splitEvenly } from "@/lib/money";

describe("parseAmount", () => {
  it("reads whole dollars, one decimal and two decimals", () => {
    expect(parseAmount("12")).toBe(1200);
    expect(parseAmount("12.5")).toBe(1250);
    expect(parseAmount("12.50")).toBe(1250);
    expect(parseAmount("0.99")).toBe(99);
    expect(parseAmount(".5")).toBe(50);
  });
  it("accepts a dollar sign, spaces and thousands commas", () => {
    expect(parseAmount("$1,234.56")).toBe(123456);
    expect(parseAmount("  $ 20 ")).toBe(2000);
    expect(parseAmount("1,000")).toBe(100000);
  });
  it("rejects negatives, more than two decimals and nonsense", () => {
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("12.345")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("1,2")).toBeNull();
    expect(parseAmount("12,34.5")).toBeNull();
    expect(parseAmount("1e3")).toBeNull();
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("$")).toBeNull();
    expect(parseAmount(".")).toBeNull();
  });
  it("rejects zero", () => {
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("0.00")).toBeNull();
    expect(parseAmount("$0")).toBeNull();
  });
  it("allows exactly 100,000.00 and rejects anything over", () => {
    expect(parseAmount("100000")).toBe(10_000_000);
    expect(parseAmount("100,000.00")).toBe(10_000_000);
    expect(parseAmount("100000.01")).toBeNull();
    expect(parseAmount("99999999999999999999")).toBeNull();
  });
  it("is exact where floating point is not", () => {
    expect(parseAmount("19.99")).toBe(1999);
    expect(parseAmount("0.1")).toBe(10);
    expect(parseAmount("1.15")).toBe(115);
  });
});

describe("formatMoney", () => {
  it("formats cents in US dollars by default", () => {
    expect(formatMoney(123456)).toBe("$1,234.56");
    expect(formatMoney(4667, "USD")).toBe("$46.67");
    expect(formatMoney(5)).toBe("$0.05");
    expect(formatMoney(0)).toBe("$0.00");
  });
  it("uses the trip's currency", () => {
    expect(formatMoney(12000, "EUR")).toBe("€120.00");
    expect(formatMoney(12000, "BRL")).toContain("120.00");
  });
});

describe("helpers", () => {
  it("writes cents for an input box", () => {
    expect(centsToInput(4220)).toBe("42.20");
    expect(centsToInput(5)).toBe("0.05");
    expect(centsToInput(123456)).toBe("1234.56");
  });
  it("finds the currency symbol", () => {
    expect(currencySymbol("USD")).toBe("$");
    expect(currencySymbol("EUR")).toBe("€");
  });
  it("splits evenly, leftover cents going to the first people, always summing to the amount", () => {
    expect(splitEvenly(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEvenly(10000, 4)).toEqual([2500, 2500, 2500, 2500]);
    expect(splitEvenly(1, 3)).toEqual([1, 0, 0]);
    expect(splitEvenly(100, 1)).toEqual([100]);
    expect(splitEvenly(100, 0)).toEqual([]);
    for (const [amount, n] of [[12345, 7], [99, 9], [10_000_000, 11]]) {
      expect(splitEvenly(amount, n).reduce((a, b) => a + b, 0)).toBe(amount);
    }
  });
});
