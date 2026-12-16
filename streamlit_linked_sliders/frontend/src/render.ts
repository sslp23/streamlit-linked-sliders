import { formatValue } from "./format";
import { getEffectiveBounds, rescale, type SliderConfig } from "./rescale";

export interface ComponentProps {
  labels: string[];
  values: number[];
  total: number;
  step: number;
  minValues: number[];
  maxValues: number[];
  locked: boolean[];
  allowLock: boolean;
  format: string;
  unit: string;
  disabled: boolean;
  liveUpdate: boolean;
}

export interface ComponentOutput {
  values: number[];
  locked: boolean[];
}

interface RowRefs {
  row: HTMLDivElement;
  labelEl: HTMLLabelElement;
  valueEl: HTMLSpanElement;
  lockBtn: HTMLButtonElement | null;
  input: HTMLInputElement;
}

const LOCKED_SVG = `<svg class="sls-lock-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.2" y="7.2" width="9.6" height="6.8" rx="1.6"/><path d="M5.2 7.2V5.1a2.8 2.8 0 0 1 5.6 0v2.1"/></svg>`;
const UNLOCKED_SVG = `<svg class="sls-lock-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.2" y="7.2" width="9.6" height="6.8" rx="1.6"/><path d="M5.2 7.2V5.1a2.8 2.8 0 0 1 5.3-1.2"/></svg>`;

export class LinkedSlidersView {
  private readonly root: HTMLElement;
  private readonly onCommit: (output: ComponentOutput) => void;
  private readonly onResize: () => void;

  private container: HTMLDivElement | null = null;
  private rows: RowRefs[] = [];
  private structureKey = "";

  private props: ComponentProps | null = null;
  private values: number[] = [];
  private locked: boolean[] = [];

  private liveTimer: number | null = null;

  constructor(
    root: HTMLElement,
    onCommit: (output: ComponentOutput) => void,
    onResize: () => void,
  ) {
    this.root = root;
    this.onCommit = onCommit;
    this.onResize = onResize;
  }

  public update(props: ComponentProps, resetValues: boolean): void {
    this.props = props;
    if (resetValues || this.values.length !== props.labels.length) {
      this.values = props.values.slice();
      this.locked = props.locked.slice();
    }

    const nextKey = `${props.allowLock}|${props.labels.join("\u0000")}`;
    if (nextKey !== this.structureKey) {
      this.structureKey = nextKey;
      this.buildDOM(props);
      this.onResize();
    }

    this.syncDOM();
  }

  private getConfig(): SliderConfig {
    const p = this.props!;
    return {
      total: p.total,
      step: p.step,
      minValues: p.minValues,
      maxValues: p.maxValues,
      locked: this.locked,
    };
  }

  private buildDOM(props: ComponentProps): void {
    this.root.innerHTML = "";
    this.rows = [];

    const container = document.createElement("div");
    container.className = "sls-container";
    container.setAttribute("role", "group");
    container.setAttribute("aria-label", "Linked sliders");

    props.labels.forEach((label, index) => {
      const row = document.createElement("div");
      row.className = "sls-row";

      const header = document.createElement("div");
      header.className = "sls-header";

      const labelGroup = document.createElement("div");
      labelGroup.className = "sls-label-group";

      let lockBtn: HTMLButtonElement | null = null;
      if (props.allowLock) {
        lockBtn = document.createElement("button");
        lockBtn.type = "button";
        lockBtn.className = "sls-lock-btn";
        lockBtn.addEventListener("click", () => this.handleLockToggle(index));
        labelGroup.appendChild(lockBtn);
      }

      const inputId = `sls-input-${index}`;
      const labelEl = document.createElement("label");
      labelEl.className = "sls-label";
      labelEl.htmlFor = inputId;
      labelEl.textContent = label;
      labelGroup.appendChild(labelEl);

      const valueEl = document.createElement("span");
      valueEl.className = "sls-value";

      header.appendChild(labelGroup);
      header.appendChild(valueEl);

      const sliderWrap = document.createElement("div");
      sliderWrap.className = "sls-slider-wrap";

      const input = document.createElement("input");
      input.type = "range";
      input.id = inputId;
      input.className = "sls-range";
      input.setAttribute("aria-label", label);

      input.addEventListener("input", () => this.handleInput(index));
      input.addEventListener("change", () => this.handleChange(index));
      input.addEventListener("keydown", (e) => this.handleKeyDown(index, e));

      sliderWrap.appendChild(input);
      row.appendChild(header);
      row.appendChild(sliderWrap);
      container.appendChild(row);

      this.rows.push({ row, labelEl, valueEl, lockBtn, input });
    });

    this.container = container;
    this.root.appendChild(container);
  }

  private syncDOM(): void {
    const p = this.props;
    if (!p || !this.container) return;

    const config = this.getConfig();
    const unlockedCount = this.locked.filter((isLocked) => !isLocked).length;

    this.rows.forEach((refs, i) => {
      const val = this.values[i];
      const isLocked = this.locked[i];
      const bounds = getEffectiveBounds(this.values, i, config);
      const isImmobilized = !isLocked && Math.abs(bounds.max - bounds.min) <= 1e-9;
      const isDisabled = p.disabled || isLocked || isImmobilized;

      refs.row.classList.toggle("is-locked", isLocked);
      refs.row.classList.toggle("is-immobilized", isImmobilized);
      refs.row.classList.toggle("is-disabled", p.disabled);

      const formatted = formatValue(val, p.format, p.unit);
      refs.valueEl.textContent = formatted;

      // Range min/max span [minValues[i], maxValues[i]] (or [0, total] fallback)
      const trackMin = p.minValues[i];
      const trackMax = p.maxValues[i];
      const span = trackMax - trackMin;
      const fillPct = span > 0 ? Math.max(0, Math.min(100, ((val - trackMin) / span) * 100)) : 0;

      refs.input.min = String(trackMin);
      refs.input.max = String(trackMax);
      refs.input.step = p.step > 0 ? String(p.step) : "any";
      refs.input.value = String(val);
      refs.input.disabled = isDisabled;
      refs.input.style.setProperty("--fill-pct", `${fillPct}%`);
      refs.input.setAttribute("aria-valuemin", String(bounds.min));
      refs.input.setAttribute("aria-valuemax", String(bounds.max));
      refs.input.setAttribute("aria-valuenow", String(val));
      refs.input.setAttribute("aria-valuetext", formatted);

      if (refs.lockBtn) {
        refs.lockBtn.setAttribute("aria-pressed", String(isLocked));
        refs.lockBtn.setAttribute(
          "aria-label",
          isLocked ? `Unlock ${p.labels[i]}` : `Lock ${p.labels[i]}`,
        );
        refs.lockBtn.title = isLocked ? "Unlock slider" : "Lock slider";
        refs.lockBtn.innerHTML = isLocked ? LOCKED_SVG : UNLOCKED_SVG;
        // Allow unlocking always (unless globally disabled); prevent locking the very last unlocked slider
        refs.lockBtn.disabled = p.disabled || (!isLocked && unlockedCount <= 1);
      }
    });
  }

  private handleInput(index: number): void {
    const p = this.props;
    if (!p || p.disabled || this.locked[index]) return;

    const raw = parseFloat(this.rows[index].input.value);
    if (!Number.isFinite(raw)) return;

    const next = rescale(this.values, index, raw, this.getConfig());
    this.values = next;
    this.syncDOM();

    if (p.liveUpdate) {
      this.scheduleLiveCommit();
    }
  }

  private handleChange(index: number): void {
    const p = this.props;
    if (!p || p.disabled || this.locked[index]) return;

    const raw = parseFloat(this.rows[index].input.value);
    if (Number.isFinite(raw)) {
      this.values = rescale(this.values, index, raw, this.getConfig());
      this.syncDOM();
    }

    this.commitNow();
  }

  private handleKeyDown(index: number, event: KeyboardEvent): void {
    const p = this.props;
    if (!p || p.disabled || this.locked[index]) return;

    const config = this.getConfig();
    const bounds = getEffectiveBounds(this.values, index, config);
    const bigStep = (p.step > 0 ? p.step : p.total / 100) * 10;

    let target: number | null = null;
    if (event.key === "Home") {
      target = bounds.min;
    } else if (event.key === "End") {
      target = bounds.max;
    } else if (event.key === "PageUp") {
      target = this.values[index] + bigStep;
    } else if (event.key === "PageDown") {
      target = this.values[index] - bigStep;
    }

    if (target !== null) {
      event.preventDefault();
      this.values = rescale(this.values, index, target, config);
      this.syncDOM();
      this.commitNow();
    }
  }

  private handleLockToggle(index: number): void {
    const p = this.props;
    if (!p || p.disabled) return;

    const unlockedCount = this.locked.filter((isLocked) => !isLocked).length;
    if (!this.locked[index] && unlockedCount <= 1) {
      return;
    }

    this.locked[index] = !this.locked[index];
    this.syncDOM();
    this.commitNow();
  }

  private scheduleLiveCommit(): void {
    if (this.liveTimer !== null) return;
    this.liveTimer = window.setTimeout(() => {
      this.liveTimer = null;
      this.commitNow();
    }, 100);
  }

  private commitNow(): void {
    if (this.liveTimer !== null) {
      window.clearTimeout(this.liveTimer);
      this.liveTimer = null;
    }
    this.onCommit({
      values: this.values.slice(),
      locked: this.locked.slice(),
    });
  }
}
