from __future__ import annotations

import os
from collections.abc import Callable, Mapping, Sequence
from collections.abc import Set as AbstractSet
from pathlib import Path
from typing import Any

import streamlit.components.v1 as components

from ._math import validate_and_prepare

__all__ = ["linked_sliders", "__version__"]
__version__ = "0.1.0"

_DEV_MODE = os.environ.get("STREAMLIT_LINKED_SLIDERS_DEV", "").lower() in ("1", "true", "yes")

if _DEV_MODE:
    _component_func = components.declare_component(
        "streamlit_linked_sliders",
        url=os.environ.get("STREAMLIT_LINKED_SLIDERS_DEV_URL", "http://localhost:3001"),
    )
else:
    _build_dir = Path(__file__).resolve().parent / "frontend" / "dist"
    _component_func = components.declare_component(
        "streamlit_linked_sliders",
        path=str(_build_dir),
    )


def linked_sliders(
    labels: Sequence[str] | Mapping[str, float],
    *,
    total: float = 100.0,
    values: Sequence[float] | None = None,
    auto_normalize: bool = True,
    step: float | None = None,
    min_value: float | Sequence[float] | Mapping[str, float] = 0.0,
    max_value: float | Sequence[float] | Mapping[str, float] | None = None,
    locked: Sequence[bool] | Mapping[str, bool] | AbstractSet[str] | None = None,
    allow_lock: bool = True,
    format: str = "%.1f",
    unit: str = "",
    disabled: bool = False,
    live_update: bool = False,
    on_change: Callable[[], None] | None = None,
    key: str | None = None,
) -> dict[str, float]:
    """Render a group of linked sliders whose values always sum to ``total``.

    Moving one slider rescales all unlocked peers proportionally, live while dragging.

    Parameters
    ----------
    labels:
        Either a sequence of slider labels (e.g. ``["Stocks", "Bonds", "Cash"]``)
        or a mapping of ``{label: initial_value}``.
    total:
        Fixed target sum for all sliders. Defaults to ``100.0``.
    values:
        Optional initial values matching ``labels``. Omit if ``labels`` is a mapping
        or to distribute ``total`` evenly.
    auto_normalize:
        If ``True`` (default), proportionally normalize initial ``values`` when they
        do not sum to ``total`` (or fall outside bounds). If ``False``, raise
        ``ValueError`` instead.
    step:
        Slider step increment. Inferred from ``total`` when ``None``.
    min_value:
        Minimum value per slider: a single number, a sequence matching ``labels``,
        or a ``{label: min}`` mapping. Defaults to ``0.0``.
    max_value:
        Maximum value per slider: a single number, a sequence matching ``labels``,
        or a ``{label: max}`` mapping. Defaults to ``total``.
    locked:
        Initial lock state per slider: a sequence of bools, a ``{label: bool}``
        mapping, or a set of locked label names.
    allow_lock:
        Show per-slider lock toggle buttons. Defaults to ``True``.
    format:
        Python printf-style format string for the value readout (e.g. ``"%.1f"``,
        ``"%.0f%%"``, ``"%.2f"``). Defaults to ``"%.1f"``.
    unit:
        Optional unit suffix appended after the formatted value (e.g. ``"%"``).
    disabled:
        Disable all sliders and lock buttons. Defaults to ``False``.
    live_update:
        If ``True``, emit throttled updates to Python while dragging. Defaults to
        ``False`` (updates Python on release while still rescaling live in the UI).
    on_change:
        Optional callback invoked when the component value changes (supported on
        Streamlit versions with ``on_change`` for custom components).
    key:
        Optional Streamlit widget key.

    Returns
    -------
    dict[str, float]
        Mapping of ``{label: current_value}`` summing to ``total``.
    """
    cfg = validate_and_prepare(
        labels,
        total=total,
        values=values,
        auto_normalize=auto_normalize,
        step=step,
        min_value=min_value,
        max_value=max_value,
        locked=locked,
    )

    kwargs: dict[str, Any] = {
        "labels": cfg.labels,
        "values": cfg.values,
        "total": cfg.total,
        "step": cfg.step,
        "min_values": cfg.min_values,
        "max_values": cfg.max_values,
        "locked": cfg.locked,
        "allow_lock": bool(allow_lock),
        "format": str(format),
        "unit": str(unit),
        "disabled": bool(disabled),
        "live_update": bool(live_update),
        "default": {"values": cfg.values, "locked": cfg.locked},
        "key": key,
    }
    if on_change is not None:
        kwargs["on_change"] = on_change

    raw_out = _component_func(**kwargs)

    if isinstance(raw_out, dict) and isinstance(raw_out.get("values"), list):
        out_values = raw_out["values"]
        if len(out_values) == len(cfg.labels):
            return {label: float(val) for label, val in zip(cfg.labels, out_values)}

    return {label: float(val) for label, val in zip(cfg.labels, cfg.values)}
