from __future__ import annotations

import pytest

from streamlit_linked_sliders._math import validate_and_prepare


def test_even_distribution_default() -> None:
    cfg = validate_and_prepare(["A", "B", "C"], total=100.0, step=0.1)
    assert cfg.labels == ["A", "B", "C"]
    assert pytest.approx(sum(cfg.values), abs=1e-6) == 100.0
    assert sorted(cfg.values) == [33.3, 33.3, 33.4]


def test_mapping_input_and_auto_normalize_true() -> None:
    cfg = validate_and_prepare({"Housing": 1, "Food": 1, "Savings": 2}, total=100.0)
    assert cfg.labels == ["Housing", "Food", "Savings"]
    assert cfg.values == [25.0, 25.0, 50.0]


def test_auto_normalize_false_raises_on_mismatch() -> None:
    with pytest.raises(ValueError, match="auto_normalize=True"):
        validate_and_prepare(
            ["A", "B", "C"],
            values=[10, 10, 10],
            total=100.0,
            auto_normalize=False,
        )


def test_auto_normalize_false_accepts_exact_sum() -> None:
    cfg = validate_and_prepare(
        ["A", "B", "C"],
        values=[50, 30, 20],
        total=100.0,
        auto_normalize=False,
    )
    assert cfg.values == [50.0, 30.0, 20.0]


def test_auto_normalize_false_raises_on_out_of_bounds() -> None:
    with pytest.raises(ValueError, match="outside"):
        validate_and_prepare(
            ["A", "B"],
            values=[90, 10],
            min_value={"B": 20},
            total=100.0,
            auto_normalize=False,
        )


def test_auto_normalize_true_respects_min_max_bounds() -> None:
    cfg = validate_and_prepare(
        ["A", "B", "C"],
        values=[90, 5, 5],
        min_value={"B": 20},
        max_value={"A": 60},
        total=100.0,
        step=1.0,
        auto_normalize=True,
    )
    assert pytest.approx(sum(cfg.values), abs=1e-6) == 100.0
    assert cfg.values[0] <= 60.0
    assert cfg.values[1] >= 20.0


def test_total_one_default_step() -> None:
    cfg = validate_and_prepare(["X", "Y"], total=1.0)
    assert cfg.step == 0.01
    assert cfg.values == [0.5, 0.5]


def test_locked_variants() -> None:
    cfg_set = validate_and_prepare(["A", "B", "C"], locked={"B"})
    assert cfg_set.locked == [False, True, False]

    cfg_map = validate_and_prepare(["A", "B", "C"], locked={"A": True, "C": False})
    assert cfg_map.locked == [True, False, False]

    cfg_seq = validate_and_prepare(["A", "B", "C"], locked=[False, False, True])
    assert cfg_seq.locked == [False, False, True]


def test_validation_errors() -> None:
    with pytest.raises(ValueError, match="at least one"):
        validate_and_prepare([])

    with pytest.raises(ValueError, match="duplicate"):
        validate_and_prepare(["A", "A"])

    with pytest.raises(ValueError, match="greater than 0"):
        validate_and_prepare(["A", "B"], total=0)

    with pytest.raises(ValueError, match="exceeds"):
        validate_and_prepare(["A", "B"], total=100, min_value=60)

    with pytest.raises(ValueError, match="less than"):
        validate_and_prepare(["A", "B"], total=100, max_value=40)

    with pytest.raises(ValueError, match="not both"):
        validate_and_prepare({"A": 50, "B": 50}, values=[50, 50])

    with pytest.raises(ValueError, match="unknown label"):
        validate_and_prepare(["A", "B"], locked={"Z"})
