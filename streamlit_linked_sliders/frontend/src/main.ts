import { Streamlit, type RenderData, type Theme } from "streamlit-component-lib";
import { LinkedSlidersView, type ComponentOutput, type ComponentProps } from "./render";
import "./styles.css";

function hexToRgba(hex: string, alpha: number): string | null {
  const cleaned = hex.trim().replace(/^#/, "");
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  } else if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return null;
}

function applyTheme(theme: Theme | undefined): void {
  if (!theme) return;
  const style = document.documentElement.style;
  if (theme.primaryColor) {
    style.setProperty("--sls-primary", theme.primaryColor);
  }
  if (theme.backgroundColor) {
    style.setProperty("--sls-bg", theme.backgroundColor);
  }
  if (theme.secondaryBackgroundColor) {
    style.setProperty("--sls-secondary-bg", theme.secondaryBackgroundColor);
  }
  if (theme.textColor) {
    style.setProperty("--sls-text", theme.textColor);
    const muted = hexToRgba(theme.textColor, 0.55);
    const track = hexToRgba(theme.textColor, 0.18);
    const border = hexToRgba(theme.textColor, 0.16);
    if (muted) style.setProperty("--sls-muted", muted);
    if (track) style.setProperty("--sls-track-bg", track);
    if (border) style.setProperty("--sls-border", border);
  }
  if (theme.font) {
    style.setProperty("--sls-font", theme.font);
  }
}

const root = document.getElementById("root")!;

const syncHeight = (): void => {
  requestAnimationFrame(() => {
    const height = document.body.scrollHeight;
    Streamlit.setFrameHeight(height);
  });
};

const view = new LinkedSlidersView(
  root,
  (output: ComponentOutput) => {
    Streamlit.setComponentValue(output);
  },
  syncHeight,
);

let lastSyncSignature = "";

function onRender(event: Event): void {
  const data = (event as CustomEvent<RenderData>).detail;
  applyTheme(data.theme);

  const args = data.args as {
    labels: string[];
    values: number[];
    total: number;
    step: number;
    min_values: number[];
    max_values: number[];
    locked: boolean[];
    allow_lock: boolean;
    format: string;
    unit: string;
    disabled: boolean;
    live_update: boolean;
  };

  const props: ComponentProps = {
    labels: args.labels,
    values: args.values,
    total: args.total,
    step: args.step,
    minValues: args.min_values,
    maxValues: args.max_values,
    locked: args.locked,
    allowLock: args.allow_lock,
    format: args.format,
    unit: args.unit,
    disabled: Boolean(data.disabled || args.disabled),
    liveUpdate: args.live_update,
  };

  const syncSignature = JSON.stringify({
    labels: props.labels,
    values: props.values,
    total: props.total,
    minValues: props.minValues,
    maxValues: props.maxValues,
    locked: props.locked,
  });

  const shouldReset = syncSignature !== lastSyncSignature;
  lastSyncSignature = syncSignature;

  view.update(props, shouldReset);
  syncHeight();
}

Streamlit.events.addEventListener(Streamlit.RENDER_EVENT, onRender);
Streamlit.setComponentReady();
syncHeight();
