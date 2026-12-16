import { describe, expect, it } from "vitest";
import { formatValue } from "../src/format";
import { getEffectiveBounds, rescale, type SliderConfig } from "../src/rescale";

function sum(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0);
}

describe("rescale", () => {
  it("rescales unlocked peers proportionally on a standard 100-total group", () => {
    const config: SliderConfig = {
      total: 100,
      step: 1,
      minValues: [0, 0, 0],
      maxValues: [100, 100, 100],
      locked: [false, false, false],
    };
    const next = rescale([50, 30, 20], 0, 75, config);
    expect(next).toEqual([75, 15, 10]);
    expect(sum(next)).toBeCloseTo(100, 6);
  });

  it("handles zero-sum unlocked peers by distributing equally", () => {
    const config: SliderConfig = {
      total: 100,
      step: 1,
      minValues: [0, 0, 0],
      maxValues: [100, 100, 100],
      locked: [false, false, false],
    };
    const next = rescale([100, 0, 0], 0, 40, config);
    expect(next).toEqual([40, 30, 30]);
    expect(sum(next)).toBeCloseTo(100, 6);
  });

  it("preserves exact total with step quantization using Largest Remainder Method", () => {
    const config: SliderConfig = {
      total: 100,
      step: 0.1,
      minValues: [0, 0, 0],
      maxValues: [100, 100, 100],
      locked: [false, false, false],
    };
    // 100 -> 0 leaves 100 split across 2 peers, or 3 peers from [100, 0, 0, 0] -> 0
    const next = rescale([100, 0, 0, 0], 0, 0, {
      total: 100,
      step: 0.1,
      minValues: [0, 0, 0, 0],
      maxValues: [100, 100, 100, 100],
      locked: [false, false, false, false],
    });
    expect(sum(next)).toBeCloseTo(100, 6);
    expect(next[0]).toBe(0);
    // 33.3 + 33.3 + 33.4 = 100.0
    expect(next.slice(1).sort((a, b) => a - b)).toEqual([33.3, 33.3, 33.4]);

    const next2 = rescale([40, 30, 30], 0, 10, config);
    expect(sum(next2)).toBeCloseTo(100, 6);
    expect(next2).toEqual([10, 45, 45]);
  });

  it("respects locked sliders and only rescales unlocked peers", () => {
    const config: SliderConfig = {
      total: 100,
      step: 1,
      minValues: [0, 0, 0, 0],
      maxValues: [100, 100, 100, 100],
      locked: [false, true, false, false],
    };
    const next = rescale([20, 40, 20, 20], 0, 50, config);
    expect(next[1]).toBe(40);
    expect(next).toEqual([50, 40, 5, 5]);
    expect(sum(next)).toBeCloseTo(100, 6);
  });

  it("immobilizes slider when all other sliders are locked", () => {
    const config: SliderConfig = {
      total: 100,
      step: 1,
      minValues: [0, 0, 0],
      maxValues: [100, 100, 100],
      locked: [false, true, true],
    };
    expect(getEffectiveBounds([50, 30, 20], 0, config)).toEqual({ min: 50, max: 50 });
    expect(rescale([50, 30, 20], 0, 80, config)).toEqual([50, 30, 20]);
  });

  it("applies iterative water-filling when peers hit min or max bounds", () => {
    const config: SliderConfig = {
      total: 100,
      step: 1,
      minValues: [0, 20, 0],
      maxValues: [100, 50, 100],
      locked: [false, false, false],
    };
    // Moving slider 0 from 40 to 80 leaves 20 for peers 1 & 2.
    // Peer 1 has min 20, so peer 1 clamps to 20 and peer 2 gets 0.
    const next = rescale([40, 30, 30], 0, 80, config);
    expect(next).toEqual([80, 20, 0]);
    expect(sum(next)).toBeCloseTo(100, 6);

    // Moving slider 0 to 90 should clamp slider 0 to max_eff = 80 (since peer 1 min is 20)
    const clamped = rescale([40, 30, 30], 0, 95, config);
    expect(clamped).toEqual([80, 20, 0]);
    expect(sum(clamped)).toBeCloseTo(100, 6);
  });

  it("works accurately with total = 1.0 and step = 0.01", () => {
    const config: SliderConfig = {
      total: 1.0,
      step: 0.01,
      minValues: [0, 0, 0],
      maxValues: [1, 1, 1],
      locked: [false, false, false],
    };
    const next = rescale([0.5, 0.25, 0.25], 0, 0.7, config);
    expect(next).toEqual([0.7, 0.15, 0.15]);
    expect(sum(next)).toBeCloseTo(1.0, 6);
  });

  it("preserves sum and bounds invariants across 1,000 randomized moves", () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const config: SliderConfig = {
      total: 100,
      step: 0.5,
      minValues: [5, 10, 0, 5, 0],
      maxValues: [60, 50, 70, 40, 80],
      locked: [false, false, false, false, false],
    };

    let values = [20, 20, 20, 20, 20];

    for (let iter = 0; iter < 1000; iter++) {
      // Randomly toggle a lock occasionally (never lock more than 3)
      if (iter % 25 === 0) {
        const lockIdx = Math.floor(rand() * values.length);
        const lockedCount = config.locked.filter(Boolean).length;
        if (config.locked[lockIdx] || lockedCount < 3) {
          config.locked[lockIdx] = !config.locked[lockIdx];
        }
      }

      const activeIdx = Math.floor(rand() * values.length);
      const target = rand() * 100;
      const prevLockedValues = values.map((v, i) => (config.locked[i] ? v : null));

      values = rescale(values, activeIdx, target, config);

      expect(sum(values)).toBeCloseTo(config.total, 5);
      for (let i = 0; i < values.length; i++) {
        expect(values[i]).toBeGreaterThanOrEqual(config.minValues[i] - 1e-6);
        expect(values[i]).toBeLessThanOrEqual(config.maxValues[i] + 1e-6);
        if (prevLockedValues[i] !== null) {
          expect(values[i]).toBeCloseTo(prevLockedValues[i]!, 6);
        }
      }
    }
  });
});

describe("formatValue", () => {
  it("formats floats, integers, escaped percent, and unit", () => {
    expect(formatValue(33.333, "%.1f", "%")).toBe("33.3%");
    expect(formatValue(33.333, "%.0f%%", "")).toBe("33%");
    expect(formatValue(0.25, "%.2f", "")).toBe("0.25");
    expect(formatValue(42.6, "%d", " pts")).toBe("43 pts");
    expect(formatValue(-0, "%.1f", "%")).toBe("0.0%");
  });
});
