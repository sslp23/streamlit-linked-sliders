from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from collections.abc import Set as AbstractSet
from dataclasses import dataclass

EPS = 1e-9


@dataclass(frozen=True)
class ValidatedConfig:
    labels: list[str]
    values: list[float]
    total: float
    step: float
    min_values: list[float]
    max_values: list[float]
    locked: list[bool]


def _get_decimal_places(num: float) -> int:
    if not math.isfinite(num) or num == 0:
        return 0
    s = f"{abs(num):.12g}".lower()
    if "e-" in s:
        mantissa, exp_str = s.split("e-")
        exp = int(exp_str)
        frac = len(mantissa.split(".")[1]) if "." in mantissa else 0
        return exp + frac
    if "." in s:
        return len(s.split(".")[1])
    return 0


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _snap_in_bounds(value: float, step: float, lo: float, hi: float) -> float:
    if step <= 0:
        return _clamp(value, lo, hi)
    snapped = round(value / step) * step
    if lo - EPS <= snapped <= hi + EPS:
        return _clamp(snapped, lo, hi)
    if snapped < lo:
        up = math.ceil((lo - EPS) / step) * step
        return _clamp(up, lo, hi) if up <= hi + EPS else lo
    down = math.floor((hi + EPS) / step) * step
    return _clamp(down, lo, hi) if down >= lo - EPS else hi


def _normalize_values_to_total(
    raw_values: Sequence[float],
    total: float,
    min_values: Sequence[float],
    max_values: Sequence[float],
    step: float,
) -> list[float]:
    n = len(raw_values)
    result = [float(v) for v in raw_values]
    free = list(range(n))
    remaining = total

    # Iterative water-filling respecting [min_i, max_i]
    while free:
        free_sum = sum(max(0.0, raw_values[i]) for i in free)
        proposed: dict[int, float] = {}
        if free_sum > EPS:
            ratio = remaining / free_sum
            for i in free:
                proposed[i] = max(0.0, raw_values[i]) * ratio
        else:
            share = remaining / len(free)
            for i in free:
                proposed[i] = share

        next_free: list[int] = []
        clamped_any = False
        for i in free:
            p = proposed[i]
            if p < min_values[i] - EPS:
                result[i] = min_values[i]
                remaining -= result[i]
                clamped_any = True
            elif p > max_values[i] + EPS:
                result[i] = max_values[i]
                remaining -= result[i]
                clamped_any = True
            else:
                result[i] = p
                next_free.append(i)

        if not clamped_any:
            break
        free = next_free

    # Step quantization + Largest Remainder Method
    if step > 0:
        exact = list(result)
        for i in range(n):
            result[i] = _snap_in_bounds(exact[i], step, min_values[i], max_values[i])

        diff = total - sum(result)
        steps_to_fix = round(diff / step)
        safety = n * 4 + 10
        while steps_to_fix != 0 and safety > 0:
            safety -= 1
            direction = 1 if steps_to_fix > 0 else -1
            delta = direction * step
            best_idx = -1
            best_score = -math.inf
            for i in range(n):
                candidate = result[i] + delta
                if candidate < min_values[i] - EPS or candidate > max_values[i] + EPS:
                    continue
                score = (exact[i] - result[i]) * direction
                if score > best_score + EPS:
                    best_score = score
                    best_idx = i
            if best_idx == -1:
                break
            result[best_idx] = _clamp(
                result[best_idx] + delta, min_values[best_idx], max_values[best_idx]
            )
            steps_to_fix -= direction

        # Reconcile any tiny non-step remainder
        diff = total - sum(result)
        if abs(diff) > EPS:
            for i in range(n):
                candidate = result[i] + diff
                if min_values[i] - EPS <= candidate <= max_values[i] + EPS:
                    result[i] = _clamp(candidate, min_values[i], max_values[i])
                    break

    decimals = min(max(_get_decimal_places(step), _get_decimal_places(total)) + 2, 10)
    return [_clamp(round(v, decimals), min_values[i], max_values[i]) for i, v in enumerate(result)]


def _resolve_bound(
    bound: float | Sequence[float] | Mapping[str, float] | None,
    labels: Sequence[str],
    default_scalar: float,
    name: str,
) -> list[float]:
    n = len(labels)
    if bound is None:
        return [float(default_scalar)] * n
    if isinstance(bound, (int, float)) and not isinstance(bound, bool):
        val = float(bound)
        if not math.isfinite(val):
            raise ValueError(f"`{name}` must be a finite number.")
        return [val] * n
    if isinstance(bound, Mapping):
        unknown = set(bound.keys()) - set(labels)
        if unknown:
            raise ValueError(f"`{name}` contains unknown label(s): {sorted(unknown)}")
        out = [float(bound.get(label, default_scalar)) for label in labels]
    elif isinstance(bound, Sequence) and not isinstance(bound, (str, bytes)):
        if len(bound) != n:
            raise ValueError(
                f"`{name}` length ({len(bound)}) must match number of labels ({n})."
            )
        out = [float(v) for v in bound]
    else:
        raise TypeError(f"`{name}` must be a number, sequence of numbers, or mapping.")

    if any(not math.isfinite(v) for v in out):
        raise ValueError(f"All values in `{name}` must be finite numbers.")
    return out


def _resolve_locked(
    locked: Sequence[bool] | Mapping[str, bool] | AbstractSet[str] | None,
    labels: Sequence[str],
) -> list[bool]:
    n = len(labels)
    if locked is None:
        return [False] * n
    if isinstance(locked, Mapping):
        unknown = set(locked.keys()) - set(labels)
        if unknown:
            raise ValueError(f"`locked` contains unknown label(s): {sorted(unknown)}")
        return [bool(locked.get(label, False)) for label in labels]
    if isinstance(locked, AbstractSet):
        unknown = set(locked) - set(labels)
        if unknown:
            raise ValueError(f"`locked` contains unknown label(s): {sorted(unknown)}")
        return [label in locked for label in labels]
    if isinstance(locked, Sequence) and not isinstance(locked, (str, bytes)):
        if len(locked) != n:
            raise ValueError(
                f"`locked` length ({len(locked)}) must match number of labels ({n})."
            )
        return [bool(v) for v in locked]
    raise TypeError("`locked` must be a sequence of bools, a mapping, or a set of labels.")


def validate_and_prepare(
    labels: Sequence[str] | Mapping[str, float],
    *,
    total: float = 100.0,
    values: Sequence[float] | None = None,
    auto_normalize: bool = True,
    step: float | None = None,
    min_value: float | Sequence[float] | Mapping[str, float] = 0.0,
    max_value: float | Sequence[float] | Mapping[str, float] | None = None,
    locked: Sequence[bool] | Mapping[str, bool] | AbstractSet[str] | None = None,
) -> ValidatedConfig:
    if not isinstance(total, (int, float)) or isinstance(total, bool) or not math.isfinite(total):
        raise ValueError("`total` must be a finite positive number.")
    total_f = float(total)
    if total_f <= 0:
        raise ValueError("`total` must be greater than 0.")

    if isinstance(labels, Mapping):
        if values is not None:
            raise ValueError(
                "Pass initial values either via a mapping in `labels` or via `values`, not both."
            )
        label_list = list(labels.keys())
        raw_values: list[float] | None = [float(v) for v in labels.values()]
    elif isinstance(labels, Sequence) and not isinstance(labels, (str, bytes)):
        label_list = list(labels)
        raw_values = [float(v) for v in values] if values is not None else None
    else:
        raise TypeError("`labels` must be a sequence of strings or a mapping of label -> value.")

    if len(label_list) == 0:
        raise ValueError("`labels` must contain at least one label.")
    if any(not isinstance(lbl, str) or not lbl.strip() for lbl in label_list):
        raise ValueError("Every label must be a non-empty string.")
    if len(set(label_list)) != len(label_list):
        raise ValueError("`labels` must not contain duplicate names.")

    n = len(label_list)
    if raw_values is not None:
        if len(raw_values) != n:
            raise ValueError(
                f"`values` length ({len(raw_values)}) must match number of labels ({n})."
            )
        if any(not math.isfinite(v) for v in raw_values):
            raise ValueError("All initial `values` must be finite numbers.")

    min_values = _resolve_bound(min_value, label_list, 0.0, "min_value")
    max_values = _resolve_bound(max_value, label_list, total_f, "max_value")

    for lbl, lo, hi in zip(label_list, min_values, max_values):
        if lo > hi + EPS:
            raise ValueError(f"`min_value` ({lo}) cannot exceed `max_value` ({hi}) for '{lbl}'.")

    if sum(min_values) > total_f + 1e-6:
        raise ValueError(
            f"Sum of `min_value` ({sum(min_values):g}) exceeds `total` ({total_f:g})."
        )
    if sum(max_values) < total_f - 1e-6:
        raise ValueError(
            f"Sum of `max_value` ({sum(max_values):g}) is less than `total` ({total_f:g})."
        )

    if step is None:
        if total_f <= 1.0:
            step_f = 0.01
        elif total_f >= 10.0 and abs(total_f - round(total_f)) < EPS:
            step_f = 1.0
        else:
            step_f = total_f / 100.0
    else:
        if not isinstance(step, (int, float)) or isinstance(step, bool) or not math.isfinite(step):
            raise ValueError("`step` must be a finite positive number.")
        step_f = float(step)
        if step_f <= 0:
            raise ValueError("`step` must be greater than 0.")

    locked_list = _resolve_locked(locked, label_list)

    if raw_values is None:
        final_values = _normalize_values_to_total(
            [total_f / n] * n, total_f, min_values, max_values, step_f
        )
    else:
        val_sum = sum(raw_values)
        tol = max(1e-6, step_f * 1e-3)
        out_of_bounds = any(
            v < lo - 1e-6 or v > hi + 1e-6
            for v, lo, hi in zip(raw_values, min_values, max_values)
        )
        sum_mismatch = abs(val_sum - total_f) > tol

        if not auto_normalize:
            if out_of_bounds:
                raise ValueError(
                    "One or more initial `values` fall outside `[min_value, max_value]` "
                    "(pass `auto_normalize=True` to adjust automatically)."
                )
            if sum_mismatch:
                raise ValueError(
                    f"Initial `values` sum to {val_sum:g}, expected `total` ({total_f:g}). "
                    "Pass `auto_normalize=True` to rescale automatically."
                )
            final_values = [
                _clamp(v, lo, hi) for v, lo, hi in zip(raw_values, min_values, max_values)
            ]
        elif sum_mismatch or out_of_bounds:
            final_values = _normalize_values_to_total(
                raw_values, total_f, min_values, max_values, step_f
            )
        else:
            final_values = [
                _clamp(v, lo, hi) for v, lo, hi in zip(raw_values, min_values, max_values)
            ]

    return ValidatedConfig(
        labels=label_list,
        values=final_values,
        total=total_f,
        step=step_f,
        min_values=min_values,
        max_values=max_values,
        locked=locked_list,
    )
