from __future__ import annotations

import streamlit as st

from streamlit_linked_sliders import linked_sliders

st.set_page_config(page_title="Streamlit Linked Sliders Demo", layout="centered")

st.title("Streamlit Linked Sliders")
st.caption(
    "A group of sliders that always sum to a fixed total, rescaling unlocked peers "
    "proportionally live while dragging."
)

tab_budget, tab_portfolio, tab_recipe, tab_time = st.tabs(
    ["Monthly Budget (%)", "Portfolio (0.0 – 1.0)", "Recipe Ratios", "Live Update"]
)

with tab_budget:
    st.subheader("Monthly Budget Allocation")
    st.write("Drag any slider or click the lock icon to pin a category.")
    budget = linked_sliders(
        {"Housing": 35, "Food": 20, "Savings": 25, "Transport": 10, "Leisure": 10},
        total=100,
        step=1,
        format="%.0f",
        unit="%",
        key="demo_budget",
    )
    st.bar_chart(budget)
    st.caption(f"Sum: {sum(budget.values()):.1f}%")

with tab_portfolio:
    st.subheader("Portfolio Weights with Min/Max Bounds & Initial Lock")
    st.write("`Cash` starts locked at `0.05` (min `0.05`), and `Stocks` is capped at `0.70`.")
    portfolio = linked_sliders(
        ["Stocks", "Bonds", "Real Estate", "Cash"],
        values=[0.50, 0.30, 0.15, 0.05],
        total=1.0,
        step=0.01,
        min_value={"Cash": 0.05},
        max_value={"Stocks": 0.70},
        locked={"Cash"},
        format="%.2f",
        key="demo_portfolio",
    )
    st.json(portfolio)
    st.caption(f"Sum: {sum(portfolio.values()):.2f}")

with tab_recipe:
    st.subheader("Auto-Normalized Recipe Mix (Total = 500 g)")
    st.write(
        "Initial values `[2, 1, 1]` are automatically normalized to `500 g` "
        "because `auto_normalize=True`."
    )
    recipe = linked_sliders(
        ["Flour", "Water", "Starter"],
        values=[2, 1, 1],
        total=500,
        step=5,
        auto_normalize=True,
        allow_lock=True,
        format="%.0f",
        unit=" g",
        key="demo_recipe",
    )
    st.json(recipe)
    st.caption(f"Total weight: {sum(recipe.values()):.0f} g")

with tab_time:
    st.subheader("Weekly Focus Split (40 Hours) with Live Python Updates")
    live = st.toggle("Enable live_update while dragging", value=True)
    hours = linked_sliders(
        ["Deep Work", "Meetings", "Learning", "Admin"],
        values=[20, 10, 6, 4],
        total=40,
        step=0.5,
        live_update=live,
        format="%.1f",
        unit=" h",
        key="demo_time",
    )
    st.bar_chart(hours)
    st.caption(f"Total hours: {sum(hours.values()):.1f} h")
