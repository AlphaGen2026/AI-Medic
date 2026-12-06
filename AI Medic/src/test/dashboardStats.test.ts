import { describe, expect, it } from "vitest";
import { summarizeConditions } from "@/lib/dashboardStats";

const labels = { unknown: "Noma'lum", other: "Boshqalar" };
const row = (condition_name: string | null) => ({ condition_name });

describe("summarizeConditions", () => {
  it("counts all eight diagnoses instead of stopping at six visible slices", () => {
    const rows = [
      row("A"), row("A"), row("A"),
      row("B"), row("B"),
      row("C"), row("D"), row("E"),
    ];

    const result = summarizeConditions(rows, labels);

    expect(result.total).toBe(8);
    expect(result.slices).toEqual([
      { name: "A", value: 3 },
      { name: "B", value: 2 },
      { name: "C", value: 1 },
      { name: "D", value: 1 },
      { name: "E", value: 1 },
    ]);
    expect(result.slices.reduce((sum, item) => sum + item.value, 0)).toBe(8);
  });

  it("groups conditions beyond the five leading slices into Boshqalar", () => {
    const rows = ["A", "A", "A", "B", "B", "C", "D", "E", "F", "G", "G"].map(row);
    const result = summarizeConditions(rows, labels);

    expect(result.total).toBe(11);
    expect(result.slices).toHaveLength(6);
    expect(result.slices.at(-1)).toEqual({ name: "Boshqalar", value: 2 });
    expect(result.slices.reduce((sum, item) => sum + item.value, 0)).toBe(11);
  });

  it("uses Noma'lum for blank names and returns zero for an empty history", () => {
    expect(summarizeConditions([row(null), row("  ")], labels)).toEqual({
      total: 2,
      slices: [{ name: "Noma'lum", value: 2 }],
    });
    expect(summarizeConditions([], labels)).toEqual({ total: 0, slices: [] });
  });
});
