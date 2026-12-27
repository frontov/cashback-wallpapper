function formatRate(entry) {
  const upper = String(entry.percent).replace('.', ',');
  if (!(entry.minPercent > 0 && entry.minPercent < entry.percent)) return upper;
  return `${String(entry.minPercent).replace('.', ',')}–${upper}`;
}

function parseRateInput(value, allowRange) {
  const parts = value.trim().split(/\s*[-–—]\s*/u);
  if (parts.length > (allowRange ? 2 : 1)) return null;
  const rates = parts.map(parsePercentValue);
  if (rates.some((rate) => !rate)) return null;
  const percent = Math.max(...rates);
  const lower = Math.min(...rates);
  return { percent, minPercent: lower < percent ? lower : undefined };
}
function parsePercentValue(value) {
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0 || n > 100) return null;
  return Math.round(n * 100) / 100;
}

export { parseRateInput, formatRate };
