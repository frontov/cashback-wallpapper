import { state } from '../state.js';
import { normalizeSpace, clamp } from '../shared/text.js';
import { formatRate } from '../domain/rates.js';
import { bankById } from '../domain/banks.js';
import { measureText, measurePercent, setFont } from './drawing.js';
import { H } from './dimensions.js';

function displayCategory(entry) {
  return normalizeSpace(entry.category) || 'Новая категория';
}

function buildBankGroups() {
  const groups = new Map();
  state.entries
    .filter((entry) => entry.category.trim())
    .forEach((entry) => {
      if (!groups.has(entry.bankId)) {
        groups.set(entry.bankId, { bankId: entry.bankId, bank: bankById(entry.bankId), entries: [] });
      }
      groups.get(entry.bankId).entries.push(entry);
    });
  return Array.from(groups.values());
}

const SAFE_TOP = 650;
const SAFE_BOTTOM = H - 225;
const MAX_CARD_H = SAFE_BOTTOM - SAFE_TOP;
function buildLayout(ctx, fontScale) {
  const u = clamp(state.settings.size, 50, 100) / 100;
  const compact = 0.5 + 0.5 * clamp(fontScale, 0, 1);
  const cardW = 1080 * u;
  const padX = 44 * u;
  const innerW = cardW - padX * 2;
  const groups = buildBankGroups();
  const totalEntries = groups.reduce((sum, group) => sum + group.entries.length, 0);

  // Header
  const padTop = 52 * u * compact;
  const headerTitleFont = 37 * u * fontScale;
  const headerTitleH = headerTitleFont * 1.28;
  const headerGap = 40 * u * compact;
  const bottomPad = 44 * u * compact;

  const bankFont = 35 * u * fontScale;
  const bankBadgeSize = bankFont * 1.42;
  const bankBadgeGap = 12 * u * compact;
  const headingH = bankFont * 1.7;
  const sectionGap = 36 * u * compact;
  const colGap = 54 * u * compact;
  const colW = (innerW - colGap) / 2;
  const catFont = 34 * u * fontScale;
  const pctFont = 36 * u * fontScale;
  const pctGap = 16 * u * compact;
  const rowH = pctFont * 1.25 + 24 * u * compact;

  const rates = new Map();
  for (const entry of state.entries.filter((item) => item.category.trim())) {
    const key = normalizeSpace(entry.category).toLowerCase();
    if (!rates.has(key)) rates.set(key, new Set());
    if (!entry.upTo) rates.get(key).add(entry.percent);
  }
  const main = [];
  const wide = [];
  for (const group of groups) {
    const rows = group.entries.map((entry) => {
      const category = displayCategory(entry);
      const percent = formatRate(entry);
      const options = rates.get(normalizeSpace(entry.category).toLowerCase());
      const best =
        !entry.upTo && !entry.minPercent && options.size > 1 && entry.percent === Math.max(...options);
      const prefix = entry.upTo ? 'до ' : '';
      const prefixWidth = measureText(ctx, prefix, 500, catFont);
      const pctW = measurePercent(ctx, percent, pctFont) + prefixWidth;
      setFont(ctx, 500, catFont);
      return {
        category,
        percent,
        best,
        pctW,
        prefix,
        width: ctx.measureText(category).width + pctW + pctGap,
      };
    });
    const block = { ...group, rows };
    if (main.length < 4 && rows.every((row) => row.width <= colW)) main.push(block);
    else wide.push(block);
  }
  const bands = [];
  for (let i = 0; i < main.length; i += 2) {
    const blocks = main.slice(i, i + 2);
    bands.push({ blocks, width: blocks.length === 2 ? colW : innerW });
  }
  for (const block of wide) bands.push({ blocks: [block], width: innerW });
  const groupsTotalH =
    bands.reduce((sum, band) => {
      band.count = Math.max(...band.blocks.map((block) => block.rows.length));
      band.height = headingH + band.count * rowH;
      return sum + band.height;
    }, 0) +
    Math.max(0, bands.length - 1) * sectionGap;

  const overflowFont = Math.max(22 * u * compact, catFont * 0.94);
  const overflowTopGap = 26 * u * compact;
  const overflowBlockH = overflowTopGap + overflowFont * 1.3;
  const bodyTop = padTop + headerTitleH + headerGap;
  const cardH = bodyTop + groupsTotalH + bottomPad;

  return {
    u,
    compact,
    fontScale,
    cardW,
    padX,
    innerW,
    cardH,
    padTop,
    headerTitleFont,
    headerTitleH,
    headerGap,
    bottomPad,
    bodyTop,
    bankFont,
    headingH,
    bankBadgeSize,
    bankBadgeGap,
    sectionGap,
    colGap,
    catFont,
    pctFont,
    pctGap,
    rowH,
    groups: bands,
    totalEntries,
    overflowFont,
    overflowTopGap,
    overflowBlockH,
    visibleCount: totalEntries,
    hiddenCount: 0,
    overflowY: bodyTop,
  };
}

function clipLayout(base, fit) {
  const total = base.totalEntries;
  if (base.cardH <= MAX_CARD_H || !base.groups.length) return { layout: base, fit, autoFit: false };
  const fixed = base.bodyTop + base.bottomPad + base.overflowBlockH;
  const budget = MAX_CARD_H - fixed;
  const groups = [];
  let usedH = 0;
  let visible = 0;
  for (const band of base.groups) {
    const gap = groups.length ? base.sectionGap : 0;
    const count = Math.min(band.count, Math.floor((budget - usedH - gap - base.headingH) / base.rowH));
    if (count < 1) break;
    const blocks = band.blocks.map((block) => ({ ...block, rows: block.rows.slice(0, count) }));
    const height = base.headingH + count * base.rowH;
    groups.push({ ...band, blocks, height, count });
    visible += blocks.reduce((sum, block) => sum + block.rows.length, 0);
    usedH += gap + height;
    if (count < band.count) break;
  }
  const hidden = total - visible;
  if (hidden <= 0) return { layout: base, fit, autoFit: false };
  const overflowY = base.bodyTop + usedH;
  const layout = {
    ...base,
    groups,
    visibleCount: visible,
    hiddenCount: hidden,
    overflowY,
    cardH: overflowY + base.overflowBlockH + base.bottomPad,
  };
  return { layout, fit, autoFit: true };
}

function chooseLayout(ctx) {
  const requested = clamp(state.settings.font, 50, 200) / 100;
  const full = buildLayout(ctx, requested);
  if (full.cardH <= MAX_CARD_H) return { layout: full, fit: requested, autoFit: false };
  const minFont = Math.min(requested, 0.58);
  const smallest = buildLayout(ctx, minFont);
  if (smallest.cardH > MAX_CARD_H) return clipLayout(smallest, minFont);
  let low = minFont;
  let high = requested;
  for (let i = 0; i < 11; i += 1) {
    const mid = (low + high) / 2;
    const test = buildLayout(ctx, mid);
    if (test.cardH <= MAX_CARD_H) low = mid;
    else high = mid;
  }
  const fit = low;
  return { layout: buildLayout(ctx, fit), fit, autoFit: fit < requested - 0.002 };
}

export { chooseLayout, MAX_CARD_H, SAFE_TOP };
