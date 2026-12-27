const FONT_STACK =
  'system-ui, -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
function fontString(weight, size) {
  return `${weight} ${Math.max(1, size)}px ${FONT_STACK}`;
}

function setFont(g, weight, size) {
  g.font = fontString(weight, size);
}

function measureText(g, text, weight, size) {
  setFont(g, weight, size);
  return g.measureText(text).width;
}

function ellipsizeText(g, text, maxWidth) {
  const value = String(text || '');
  if (!value) return '';
  if (g.measureText(value).width <= maxWidth) return value;
  const ellipsis = '…';
  if (g.measureText(ellipsis).width > maxWidth) return '';
  let low = 0;
  let high = value.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (g.measureText(value.slice(0, mid).trimEnd() + ellipsis).width <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return value.slice(0, Math.max(1, low)).trimEnd() + ellipsis;
}

function fitText(g, text, maxWidth) {
  return ellipsizeText(g, String(text || ''), Math.max(1, maxWidth));
}
function roundedRectPath(g, x, y, width, height, radius) {
  const r = Math.min(Math.max(0, radius), width / 2, height / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + width - r, y);
  g.quadraticCurveTo(x + width, y, x + width, y + r);
  g.lineTo(x + width, y + height - r);
  g.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  g.lineTo(x + r, y + height);
  g.quadraticCurveTo(x, y + height, x, y + height - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function fillRoundedRect(g, x, y, width, height, radius, fillStyle) {
  g.save();
  roundedRectPath(g, x, y, width, height, radius);
  g.fillStyle = fillStyle;
  g.fill();
  g.restore();
}
function measurePercent(g, value, size) {
  const number = value;
  const symbol = '%';
  const symSize = size * 0.67;
  const numberWidth = measureText(g, number, 600, size);
  const symbolWidth = measureText(g, symbol, 500, symSize);
  return numberWidth + size * 0.035 + symbolWidth;
}

function drawPercentLeft(g, value, x, y, size, color) {
  const number = value;
  const symbol = '%';
  const symSize = size * 0.67;
  const numberWidth = measureText(g, number, 600, size);
  const symbolWidth = measureText(g, symbol, 500, symSize);
  const gap = size * 0.035;
  g.save();
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = color;
  setFont(g, 600, size);
  g.fillText(number, x, y);
  setFont(g, 500, symSize);
  g.fillText(symbol, x + numberWidth + gap, y + size * 0.29);
  g.restore();
  return numberWidth + gap + symbolWidth;
}

function drawPercentRight(g, value, right, y, size, color) {
  const width = measurePercent(g, value, size);
  drawPercentLeft(g, value, right - width, y, size, color);
  return width;
}

export {
  setFont,
  measureText,
  ellipsizeText,
  fitText,
  roundedRectPath,
  fillRoundedRect,
  measurePercent,
  drawPercentRight,
};
