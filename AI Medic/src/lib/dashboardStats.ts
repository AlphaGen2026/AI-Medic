export interface DiagnosisConditionRow {
  condition_name: string | null;
}

export interface ConditionSlice {
  name: string;
  value: number;
}

interface ConditionLabels {
  unknown: string;
  other: string;
}

/** Count every diagnosis, then keep the chart readable by grouping the tail. */
export function summarizeConditions(
  rows: DiagnosisConditionRow[],
  labels: ConditionLabels,
  maxSlices = 6,
): { total: number; slices: ConditionSlice[] } {
  const counts = new Map<string, number>();

  rows.forEach((row) => {
    const name = row.condition_name?.trim() || labels.unknown;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  });

  const sorted = [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const visibleCount = Math.max(1, maxSlices - 1);
  const visible = sorted.slice(0, sorted.length > maxSlices ? visibleCount : maxSlices);
  const remainder = sorted.slice(visible.length);
  const otherValue = remainder.reduce((sum, item) => sum + item.value, 0);

  if (otherValue > 0) visible.push({ name: labels.other, value: otherValue });
  return { total: rows.length, slices: visible };
}
