/**
 * Format a numeric value using a Python-style printf format string (e.g. "%.1f", "%d", "%.0f%%")
 * and an optional unit suffix.
 */
export function formatValue(value: number, format: string, unit: string): string {
  const safeValue = Object.is(value, -0) ? 0 : value;
  const specRegex = /%(?!%)([+\- 0#]*)(\d*)(?:\.(\d+))?([dfegDFEG])/;
  const match = specRegex.exec(format);

  let formatted: string;
  if (!match) {
    formatted = String(safeValue);
  } else {
    const [, flags, widthStr, precisionStr, spec] = match;
    const lowerSpec = spec.toLowerCase();
    let numStr: string;

    if (lowerSpec === "d") {
      numStr = Math.round(safeValue).toString();
    } else if (lowerSpec === "f") {
      const precision = precisionStr !== undefined ? parseInt(precisionStr, 10) : 6;
      numStr = safeValue.toFixed(precision);
    } else if (lowerSpec === "e") {
      const precision = precisionStr !== undefined ? parseInt(precisionStr, 10) : 6;
      numStr = safeValue.toExponential(precision);
      if (spec === "E") numStr = numStr.toUpperCase();
    } else {
      const precision = precisionStr !== undefined ? Math.max(1, parseInt(precisionStr, 10)) : 6;
      numStr = Number(safeValue.toPrecision(precision)).toString();
      if (spec === "G") numStr = numStr.toUpperCase();
    }

    if (flags.includes("+") && safeValue >= 0 && !numStr.startsWith("-")) {
      numStr = `+${numStr}`;
    } else if (flags.includes(" ") && safeValue >= 0 && !numStr.startsWith("-")) {
      numStr = ` ${numStr}`;
    }

    const width = widthStr ? parseInt(widthStr, 10) : 0;
    if (width > numStr.length) {
      const padChar = flags.includes("0") && !flags.includes("-") ? "0" : " ";
      if (flags.includes("-")) {
        numStr = numStr.padEnd(width, " ");
      } else {
        numStr = numStr.padStart(width, padChar);
      }
    }

    formatted = format.replace(specRegex, numStr).replace(/%%/g, "%");
  }

  return unit ? `${formatted}${unit}` : formatted;
}
