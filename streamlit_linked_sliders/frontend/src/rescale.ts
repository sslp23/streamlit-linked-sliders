export interface SliderConfig {
  total: number;
  step: number;
  minValues: number[];
  maxValues: number[];
  locked: boolean[];
}

export interface EffectiveBounds {
  min: number;
  max: number;
}

const EPS = 1e-9;

/**
 * Count decimal places needed to represent a positive finite number cleanly.
 */
export function getDecimalPlaces(num: number): number {
  if (!Number.isFinite(num) || num === 0) {
    return 0;
  }
  const absStr = Math.abs(num).toString().toLowerCase();
  if (absStr.includes("e-")) {
    const [mantissa, expStr] = absStr.split("e-");
    const exp = parseInt(expStr, 10);
    const frac = mantissa.includes(".") ? mantissa.split(".")[1].length : 0;
    return exp + frac;
  }
  if (absStr.includes(".")) {
    return absStr.split(".")[1].length;
  }
  return 0;
}

/**
 * Round a number to a fixed number of decimal places to eliminate IEEE-754 drift.
 */
export function roundToDecimals(value: number, decimals: number): number {
  const factor = Math.pow(10, Math.min(decimals, 12));
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Clamp a value to [min, max].
 */
function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Snap a value to the nearest step multiple inside [min, max].
 */
function snapToStepInBounds(value: number, step: number, min: number, max: number): number {
  if (step <= 0) {
    return clamp(value, min, max);
  }
  const snapped = Math.round(value / step) * step;
  if (snapped >= min - EPS && snapped <= max + EPS) {
    return clamp(snapped, min, max);
  }
  if (snapped < min) {
    const up = Math.ceil((min - EPS) / step) * step;
    return up <= max + EPS ? clamp(up, min, max) : min;
  }
  const down = Math.floor((max + EPS) / step) * step;
  return down >= min - EPS ? clamp(down, min, max) : max;
}

/**
 * Compute the feasible [min, max] range for `activeIndex`, accounting for
 * locked sliders and the min/max bounds of all unlocked peers.
 */
export function getEffectiveBounds(
  values: readonly number[],
  activeIndex: number,
  config: SliderConfig,
): EffectiveBounds {
  const n = values.length;
  if (activeIndex < 0 || activeIndex >= n) {
    return { min: 0, max: 0 };
  }
  if (config.locked[activeIndex]) {
    return { min: values[activeIndex], max: values[activeIndex] };
  }

  let lockedSum = 0;
  let unlockedPeerMinSum = 0;
  let unlockedPeerMaxSum = 0;
  let unlockedPeerCount = 0;

  for (let j = 0; j < n; j++) {
    if (j === activeIndex) continue;
    if (config.locked[j]) {
      lockedSum += values[j];
    } else {
      unlockedPeerCount++;
      unlockedPeerMinSum += config.minValues[j];
      unlockedPeerMaxSum += config.maxValues[j];
    }
  }

  if (unlockedPeerCount === 0) {
    return { min: values[activeIndex], max: values[activeIndex] };
  }

  const minEff = Math.max(
    config.minValues[activeIndex],
    config.total - lockedSum - unlockedPeerMaxSum,
  );
  const maxEff = Math.min(
    config.maxValues[activeIndex],
    config.total - lockedSum - unlockedPeerMinSum,
  );

  if (minEff > maxEff) {
    const mid = clamp(values[activeIndex], config.minValues[activeIndex], config.maxValues[activeIndex]);
    return { min: mid, max: mid };
  }

  return { min: minEff, max: maxEff };
}

/**
 * Proportionally rescale unlocked peers when slider `activeIndex` moves to `targetValue`,
 * respecting per-slider [min, max] bounds via iterative water-filling and preserving
 * the exact `total` after `step` quantization via the Largest Remainder Method.
 */
export function rescale(
  values: readonly number[],
  activeIndex: number,
  targetValue: number,
  config: SliderConfig,
): number[] {
  const n = values.length;
  const result = values.slice();

  if (activeIndex < 0 || activeIndex >= n || config.locked[activeIndex]) {
    return result;
  }

  const unlockedPeers: number[] = [];
  let lockedSum = 0;

  for (let j = 0; j < n; j++) {
    if (j === activeIndex) continue;
    if (config.locked[j]) {
      lockedSum += values[j];
    } else {
      unlockedPeers.push(j);
    }
  }

  if (unlockedPeers.length === 0) {
    return result;
  }

  const decimals = Math.max(
    getDecimalPlaces(config.step),
    getDecimalPlaces(config.total),
    6,
  );

  const bounds = getEffectiveBounds(values, activeIndex, config);
  const clampedTarget = clamp(targetValue, bounds.min, bounds.max);
  const activeValue = snapToStepInBounds(clampedTarget, config.step, bounds.min, bounds.max);
  result[activeIndex] = activeValue;

  // Iterative water-filling over unlocked peers
  let remaining = config.total - activeValue - lockedSum;
  let free = unlockedPeers.slice();

  while (free.length > 0) {
    let currentFreeSum = 0;
    for (const j of free) {
      currentFreeSum += values[j];
    }

    const proposed = new Map<number, number>();
    if (currentFreeSum > EPS) {
      const ratio = remaining / currentFreeSum;
      for (const j of free) {
        proposed.set(j, values[j] * ratio);
      }
    } else {
      // Zero-sum fallback: distribute equally among free peers
      const equalShare = remaining / free.length;
      for (const j of free) {
        proposed.set(j, equalShare);
      }
    }

    const nextFree: number[] = [];
    let clampedAny = false;

    for (const j of free) {
      const p = proposed.get(j)!;
      if (p < config.minValues[j] - EPS) {
        result[j] = config.minValues[j];
        remaining -= result[j];
        clampedAny = true;
      } else if (p > config.maxValues[j] + EPS) {
        result[j] = config.maxValues[j];
        remaining -= result[j];
        clampedAny = true;
      } else {
        result[j] = p;
        nextFree.push(j);
      }
    }

    if (!clampedAny) {
      break;
    }
    free = nextFree;
  }

  // Step quantization + Largest Remainder Method for exact sum conservation
  if (config.step > 0) {
    const exactValues = result.slice();
    for (const j of unlockedPeers) {
      result[j] = snapToStepInBounds(exactValues[j], config.step, config.minValues[j], config.maxValues[j]);
    }

    let currentTotal = 0;
    for (let i = 0; i < n; i++) {
      currentTotal += result[i];
    }

    let diff = config.total - currentTotal;
    let stepsToFix = Math.round(diff / config.step);

    // Guard against pathological loops
    let safety = unlockedPeers.length * 4 + 10;
    while (stepsToFix !== 0 && safety-- > 0) {
      const direction = stepsToFix > 0 ? 1 : -1;
      const delta = direction * config.step;

      // Pick unlocked peer with largest residual in the needed direction that stays in bounds
      let bestIdx = -1;
      let bestScore = -Infinity;

      for (const j of unlockedPeers) {
        const candidate = result[j] + delta;
        if (candidate < config.minValues[j] - EPS || candidate > config.maxValues[j] + EPS) {
          continue;
        }
        // Score: how much exactValues[j] wants to move in `direction`
        const score = (exactValues[j] - result[j]) * direction;
        if (score > bestScore + EPS) {
          bestScore = score;
          bestIdx = j;
        }
      }

      if (bestIdx === -1) {
        break;
      }

      result[bestIdx] = clamp(
        result[bestIdx] + delta,
        config.minValues[bestIdx],
        config.maxValues[bestIdx],
      );
      stepsToFix -= direction;
    }

    // Reconcile any tiny non-step remainder (e.g., if total is not a multiple of step)
    currentTotal = result.reduce((acc, v) => acc + v, 0);
    diff = config.total - currentTotal;
    if (Math.abs(diff) > EPS) {
      for (const j of unlockedPeers) {
        const candidate = result[j] + diff;
        if (candidate >= config.minValues[j] - EPS && candidate <= config.maxValues[j] + EPS) {
          result[j] = clamp(candidate, config.minValues[j], config.maxValues[j]);
          break;
        }
      }
    }
  }

  const outDecimals = Math.max(getDecimalPlaces(config.step), getDecimalPlaces(config.total));
  return result.map((v, i) =>
    clamp(roundToDecimals(v, Math.min(outDecimals + 2, decimals)), config.minValues[i], config.maxValues[i]),
  );
}
