import { round } from "./equipment";

export type Plates = { size: number; count: number }[];
const valid = (n: number, min: number, max: number) =>
  Number.isFinite(n) && n >= min && n <= max && n === round(n);

export function parsePlates(raw: string) {
  const sizes = [...new Set(raw.trim().split(/[\s,，、]+/).map(Number))].sort((a, b) => b - a);
  return sizes.length && sizes.length <= 16 && sizes.every(n => valid(n, 0.25, 200)) ? sizes : null;
}

export function loadedTotal(bar: number, side: Plates) {
  return round(bar + 2 * side.reduce((sum, plate) => sum + plate.size * plate.count, 0));
}

// Minimum plate count for one side, with no upward rounding. Integer hundredths
// avoid drift with fractional plates and handle nonstandard gym combinations.
export function platePlan(target: number, bar: number, sizes: number[]) {
  if (!valid(target, 0, 2205) || !valid(bar, 0, 300) || target < bar || !sizes.length || sizes.length > 16 ||
      !sizes.every(n => valid(n, 0.25, 200))) return null;
  const units = [...new Set(sizes.map(n => Math.round(n * 100)))].sort((a, b) => b - a);
  const limit = Math.floor((Math.round(target * 100) - Math.round(bar * 100)) / 2);
  const least = new Int32Array(limit + 1).fill(limit + 1);
  const last = new Int32Array(limit + 1);
  least[0] = 0;
  for (const unit of units) for (let n = unit; n <= limit; n++) {
    if (least[n - unit] + 1 < least[n]) {
      least[n] = least[n - unit] + 1;
      last[n] = unit;
    }
  }
  let n = limit;
  while (n && !last[n]) n--;
  const counts = new Map<number, number>();
  while (n > 0) {
    const size = last[n];
    counts.set(size, (counts.get(size) ?? 0) + 1);
    n -= size;
  }
  const side = units.filter(unit => counts.has(unit)).map(unit => ({ size: unit / 100, count: counts.get(unit)! }));
  const total = loadedTotal(bar, side);
  return { side, total, exact: total === target };
}
