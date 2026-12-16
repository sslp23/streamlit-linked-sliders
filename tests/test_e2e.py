from __future__ import annotations

import json
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import pytest

playwright = pytest.importorskip("playwright.sync_api")


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _wait_for_server(url: str, timeout: float = 25.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Streamlit server did not start at {url} within {timeout}s")


TEST_APP_CODE = """
import json
import streamlit as st
from streamlit_linked_sliders import linked_sliders

res = linked_sliders(
    {"Alpha": 50, "Beta": 30, "Gamma": 20},
    total=100,
    step=1,
    format="%.0f",
    unit="%",
    key="e2e_sliders",
)
st.markdown(f'<div id="py-result">{json.dumps(res)}</div>', unsafe_allow_html=True)
"""


@pytest.mark.e2e
def test_linked_sliders_live_drag_lock_and_keyboard() -> None:
    port = _find_free_port()
    with tempfile.TemporaryDirectory() as tmpdir:
        app_path = Path(tmpdir) / "app.py"
        app_path.write_text(TEST_APP_CODE, encoding="utf-8")

        proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "streamlit",
                "run",
                str(app_path),
                "--server.port",
                str(port),
                "--server.headless",
                "true",
                "--browser.gatherUsageStats",
                "false",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        try:
            url = f"http://127.0.0.1:{port}"
            _wait_for_server(f"{url}/_stcore/health")

            with playwright.sync_playwright() as p:
                browser = p.chromium.launch()
                page = browser.new_page()
                page.goto(url, wait_until="networkidle")

                frame = page.frame_locator(
                    'iframe[title="streamlit_linked_sliders.streamlit_linked_sliders"]'
                )
                alpha_slider = frame.locator('input[aria-label="Alpha"]')
                beta_slider = frame.locator('input[aria-label="Beta"]')
                gamma_slider = frame.locator('input[aria-label="Gamma"]')

                alpha_slider.wait_for(state="visible", timeout=15000)
                assert alpha_slider.input_value() == "50"
                assert beta_slider.input_value() == "30"
                assert gamma_slider.input_value() == "20"

                # 1. Move Alpha to 75 -> Beta should become 15, Gamma should become 10
                alpha_slider.fill("75")
                alpha_slider.dispatch_event("input")
                assert beta_slider.input_value() == "15"
                assert gamma_slider.input_value() == "10"

                # Commit via change event and check Python received the exact total
                alpha_slider.dispatch_event("change")
                page.wait_for_function(
                    """() => {
                        const el = document.getElementById("py-result");
                        return el && el.textContent && JSON.parse(el.textContent).Alpha === 75;
                    }""",
                    timeout=10000,
                )
                py_data = json.loads(page.locator("#py-result").inner_text())
                assert py_data == {"Alpha": 75.0, "Beta": 15.0, "Gamma": 10.0}

                # 2. Lock Gamma at 10, then press Home on Alpha -> Alpha=0, Beta=90, Gamma=10
                frame.locator('button[aria-label="Lock Gamma"]').click()
                alpha_slider.focus()
                alpha_slider.press("Home")

                page.wait_for_function(
                    """() => {
                        const el = document.getElementById("py-result");
                        return el && el.textContent && JSON.parse(el.textContent).Alpha === 0;
                    }""",
                    timeout=10000,
                )
                py_data2 = json.loads(page.locator("#py-result").inner_text())
                assert py_data2 == {"Alpha": 0.0, "Beta": 90.0, "Gamma": 10.0}

                browser.close()
        finally:
            proc.terminate()
            proc.wait(timeout=10)
