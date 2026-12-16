# streamlit-linked-sliders

A generic [Streamlit](https://streamlit.io/) custom component for a group of sliders that **always sum to a fixed total**, rescaling unlocked sliders proportionally **live while dragging**.

Unlike session-state callback workarounds that only rebalance after you release a slider, `streamlit-linked-sliders` updates every slider smoothly at 60fps in the browser and commits exact totals back to Python.

## Features

- **Live proportional rescaling** while dragging, with zero sum drift
- **Any total** (`100`, `1.0`, or any positive number) and configurable `step`
- **Per-slider lock buttons** to pin individual sliders while redistributing across unlocked peers
- **Optional per-slider `min_value` and `max_value`** enforced via iterative water-filling
- **Exact sum conservation** after step quantization (Largest Remainder Method)
- **`auto_normalize` control** — automatically normalize initial values (`True` by default) or raise a `ValueError` (`False`)
- **Automatic light, dark, and custom Streamlit theme support**
- **Keyboard accessible** (`Arrow` keys, `PageUp`/`PageDown`, `Home`/`End`, focusable lock toggles)

## Installation

```bash
pip install streamlit-linked-sliders
```

## Quickstart

```python
import streamlit as st
from streamlit_linked_sliders import linked_sliders

allocation = linked_sliders(
    {"Housing": 40, "Food": 25, "Savings": 20, "Leisure": 15},
    total=100,
    step=1,
    format="%.0f",
    unit="%",
    key="monthly_budget",
)

st.write(allocation)
```

## Examples

### Normalized Weights (`total=1.0`) with Bounds and Initial Locks

```python
weights = linked_sliders(
    ["Stocks", "Bonds", "Real Estate", "Cash"],
    values=[0.50, 0.30, 0.15, 0.05],
    total=1.0,
    step=0.01,
    min_value={"Cash": 0.05},
    max_value={"Stocks": 0.70},
    locked={"Cash"},
    format="%.2f",
    key="portfolio_weights",
)
```

### Strict Initial Sum Validation (`auto_normalize=False`)

```python
# Raises ValueError because 40 + 40 != 100
linked_sliders(
    ["Option A", "Option B"],
    values=[40, 40],
    total=100,
    auto_normalize=False,
)
```

## API Reference

```python
linked_sliders(
    labels,
    *,
    total=100.0,
    values=None,
    auto_normalize=True,
    step=None,
    min_value=0.0,
    max_value=None,
    locked=None,
    allow_lock=True,
    format="%.1f",
    unit="",
    disabled=False,
    live_update=False,
    on_change=None,
    key=None,
) -> dict[str, float]
```

| Parameter | Type | Default | Description |
|---|---|---|---|
| `labels` | `Sequence[str] \| Mapping[str, float]` | *required* | Slider labels, or a `{label: initial_value}` mapping. |
| `total` | `float` | `100.0` | Fixed target sum for all sliders (`> 0`). |
| `values` | `Sequence[float] \| None` | `None` | Optional initial values matching `labels`. Evenly distributed when omitted. |
| `auto_normalize` | `bool` | `True` | Proportionally normalize initial `values` to `total` if mismatched; raise `ValueError` when `False`. |
| `step` | `float \| None` | `None` | Step increment (inferred from `total` when `None`). |
| `min_value` | `float \| Sequence[float] \| Mapping[str, float]` | `0.0` | Per-slider minimum bound. |
| `max_value` | `float \| Sequence[float] \| Mapping[str, float] \| None` | `None` | Per-slider maximum bound (defaults to `total`). |
| `locked` | `Sequence[bool] \| Mapping[str, bool] \| Set[str] \| None` | `None` | Initial lock state per slider. |
| `allow_lock` | `bool` | `True` | Show per-slider lock toggle buttons. |
| `format` | `str` | `"%.1f"` | Python printf-style format string for the value readout. |
| `unit` | `str` | `""` | Optional suffix appended to the formatted value (e.g. `"%"`). |
| `disabled` | `bool` | `False` | Disable all sliders and lock toggles. |
| `live_update` | `bool` | `False` | Emit throttled updates to Python while dragging instead of only on release. |
| `on_change` | `Callable[[], None] \| None` | `None` | Optional callback invoked when the value changes. |
| `key` | `str \| None` | `None` | Optional Streamlit widget key. |

## Local Development

```bash
# 1. Install frontend dependencies and build static assets
npm --prefix streamlit_linked_sliders/frontend install
npm --prefix streamlit_linked_sliders/frontend run build

# 2. Install Python package in editable mode with dev tools
uv sync --extra dev

# 3. Run unit tests
npm --prefix streamlit_linked_sliders/frontend test
uv run pytest tests/test_api.py

# 4. Run the demo app
uv run streamlit run examples/demo.py
```

## License

MIT
