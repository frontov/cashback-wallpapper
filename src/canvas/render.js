import { state } from '../state.js';
import { els } from '../shared/dom.js';
import { makeCanvas } from '../shared/images.js';
import { clamp, pluralBanks, pluralCategories } from '../shared/text.js';
import { updateMeta } from '../ui/feedback.js';
import { W, H } from './dimensions.js';
import { chooseLayout, MAX_CARD_H, SAFE_TOP } from './layout.js';
import { drawCover } from './crop.js';
import { drawBackground, getGrainTile } from './backgrounds.js';
import { bankIcon } from './bank-icons.js';
import { roundedRectPath, setFont, fitText, ellipsizeText, drawPercentRight } from './drawing.js';

const ctx = els.canvas.getContext('2d', { alpha: false });
const bgCache = makeCanvas(W, H);
const bgCacheCtx = bgCache.getContext('2d', { alpha: false });
const blurCache = makeCanvas(322, 699);
const blurCacheCtx = blurCache.getContext('2d', { alpha: false, willReadFrequently: true });
function prepareBackground() {
  if (state.theme === 'custom' && state.customBackground) {
    bgCacheCtx.clearRect(0, 0, W, H);
    drawCover(bgCacheCtx, state.customBackground.image, state.customBackground.crop);
  } else {
    drawBackground(bgCacheCtx, W, H, state.theme === 'custom' ? 'fir' : state.theme);
  }
  blurCacheCtx.clearRect(0, 0, blurCache.width, blurCache.height);
  try {
    blurCacheCtx.filter = 'blur(4px)';
  } catch {
    /* optional */
  }
  blurCacheCtx.drawImage(bgCache, 0, 0, blurCache.width, blurCache.height);
  try {
    blurCacheCtx.filter = 'none';
  } catch {
    /* optional */
  }
  shadeGlassTexture();
}

// Only the blurred texture inside the card is tinted. Reuse it as the card moves.
function shadeGlassTexture() {
  const { width, height } = blurCache;
  const texture = blurCacheCtx.getImageData(0, 0, width, height);
  const pixels = texture.data;
  let clockLightness = 0;
  let clockSamples = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      if (y >= height * 0.09 && y < height * 0.23 && x >= width * 0.2 && x < width * 0.8) {
        clockLightness += r * 0.2126 + g * 0.7152 + b * 0.0722;
        clockSamples++;
      }
      // Smoothly compress bright areas, retaining more of the original dark tones.
      const peak = Math.max(r, g, b);
      const transmission = 0.84 / (1 + peak / 98);
      pixels[i] = 9 + r * transmission;
      pixels[i + 1] = 11 + g * transmission;
      pixels[i + 2] = 15 + b * transmission;
    }
  }
  els.lockUI?.classList.toggle('is-light', clockLightness / clockSamples > 158);
  blurCacheCtx.putImageData(texture, 0, 0);
}

function drawCardBackground(g, layout, x, y) {
  const radius = 62 * layout.u;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.36)';
  g.shadowBlur = 72 * layout.u;
  g.shadowOffsetY = 25 * layout.u;
  roundedRectPath(g, x, y, layout.cardW, layout.cardH, radius);
  g.fillStyle = 'rgba(8,13,14,.36)';
  g.fill();
  g.restore();

  g.save();
  roundedRectPath(g, x, y, layout.cardW, layout.cardH, radius);
  g.clip();

  const sx = (x / W) * blurCache.width;
  const sy = (y / H) * blurCache.height;
  const sw = (layout.cardW / W) * blurCache.width;
  const sh = (layout.cardH / H) * blurCache.height;
  g.drawImage(blurCache, sx, sy, sw, sh, x, y, layout.cardW, layout.cardH);

  const noisePattern = g.createPattern(getGrainTile(), 'repeat');
  if (noisePattern) {
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = 0.045;
    g.fillStyle = noisePattern;
    g.fillRect(x, y, layout.cardW, layout.cardH);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  const sheen = g.createLinearGradient(x, y, x + layout.cardW * 0.82, y + layout.cardH * 0.55);
  sheen.addColorStop(0, 'rgba(255,255,255,.055)');
  sheen.addColorStop(0.24, 'rgba(255,255,255,.012)');
  sheen.addColorStop(0.62, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(x, y, layout.cardW, layout.cardH);

  g.restore();

  const border = g.createLinearGradient(x, y, x + layout.cardW, y + layout.cardH);
  border.addColorStop(0, 'rgba(255,255,255,.46)');
  border.addColorStop(0.38, 'rgba(255,255,255,.16)');
  border.addColorStop(0.72, 'rgba(255,255,255,.08)');
  border.addColorStop(1, 'rgba(255,255,255,.22)');
  roundedRectPath(g, x + 0.75, y + 0.75, layout.cardW - 1.5, layout.cardH - 1.5, radius - 0.75);
  g.strokeStyle = border;
  g.lineWidth = 1.5;
  g.stroke();

  g.save();
  roundedRectPath(g, x + 2, y + 2, layout.cardW - 4, layout.cardH - 4, radius - 2);
  g.strokeStyle = 'rgba(255,255,255,.055)';
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}

/* CANVAS_DRAW */

function drawHeader(g, layout, x, y) {
  const centerX = x + layout.cardW / 2;
  const top = y + layout.padTop;
  const midY = top + layout.headerTitleH / 2;
  const titleFont = layout.headerTitleFont;
  const accent = '#fff';
  const title = 'Кэшбэк';
  const starSize = titleFont * 0.72;
  const starGap = titleFont * 0.34;
  setFont(g, 650, titleFont);
  const totalW = starSize + starGap + g.measureText(title).width;
  let cursor = centerX - totalW / 2;

  const cx = cursor + starSize / 2;
  const R = starSize * 0.62;
  const r = R * 0.3;
  g.save();
  g.fillStyle = accent;
  g.beginPath();
  g.moveTo(cx, midY - R);
  g.quadraticCurveTo(cx + r * 0.55, midY - r * 0.55, cx + R, midY);
  g.quadraticCurveTo(cx + r * 0.55, midY + r * 0.55, cx, midY + R);
  g.quadraticCurveTo(cx - r * 0.55, midY + r * 0.55, cx - R, midY);
  g.quadraticCurveTo(cx - r * 0.55, midY - r * 0.55, cx, midY - R);
  g.fill();
  g.restore();
  cursor += starSize + starGap;

  g.save();
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  setFont(g, 650, titleFont);
  g.fillStyle = 'rgba(255,255,255,.95)';
  g.fillText(title, cursor, midY + titleFont * 0.03);
  g.restore();
}

function drawGroups(g, layout, x, y) {
  const left = x + layout.padX;
  let top = y + layout.bodyTop;
  g.save();
  for (const band of layout.groups) {
    const width = band.width;
    g.fillStyle = 'rgba(255,255,255,.18)';
    if (top > y + layout.bodyTop) {
      g.fillRect(left, top - layout.sectionGap / 2, layout.innerW, 1);
    }
    if (band.blocks.length === 2) {
      g.fillRect(left + layout.innerW / 2, top, 1, band.height);
    }
    band.blocks.forEach((block, index) => {
      const start = left + index * (width + layout.colGap);
      const badge = layout.bankBadgeSize;
      const nameX = start + badge + layout.bankBadgeGap;
      g.drawImage(bankIcon(block.bankId).canvas, start, top, badge, badge);
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      setFont(g, 650, layout.bankFont);
      g.fillStyle = '#fff';
      g.fillText(fitText(g, block.bank.name, start + width - nameX), nameX, top + badge / 2);
      block.rows.forEach((row, i) => {
        const rowY = top + layout.headingH + i * layout.rowH;
        const mid = rowY + layout.rowH / 2;
        if (i) {
          g.fillStyle = 'rgba(255,255,255,.08)';
          g.fillRect(start, rowY, width, 1);
        }
        setFont(g, 500, layout.catFont);
        g.fillStyle = 'rgba(255,255,255,.92)';
        const available = width - row.pctW - layout.pctGap;
        g.fillText(ellipsizeText(g, row.category, available), start, mid);
        if (row.prefix) g.fillText(row.prefix, start + width - row.pctW, mid);
        drawPercentRight(
          g,
          row.percent,
          start + width,
          mid - layout.pctFont * 0.52,
          layout.pctFont,
          row.best ? '#ffdd91' : '#fff',
        );
      });
    });
    top += band.height + layout.sectionGap;
  }
  g.restore();
}

function drawOverflowNote(g, layout, x, y) {
  const centerX = x + layout.cardW / 2;
  const midY = y + layout.overflowY + layout.overflowTopGap + layout.overflowFont * 0.65;
  const label = 'Ещё ' + layout.hiddenCount + ' ' + pluralCategories(layout.hiddenCount) + ' не поместились';
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  setFont(g, 500, layout.overflowFont);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.fillText(fitText(g, label, layout.innerW), centerX, midY);
  g.restore();
}

function drawWallpaperFrame(layout, cardX, cardY) {
  drawCardBackground(ctx, layout, cardX, cardY);
  drawHeader(ctx, layout, cardX, cardY);
  if (layout.groups.length) drawGroups(ctx, layout, cardX, cardY);

  if (layout.hiddenCount > 0) drawOverflowNote(ctx, layout, cardX, cardY);
}

function renderFrame() {
  if (!state.backgroundReady) {
    prepareBackground();
    state.backgroundReady = true;
  }
  const { layout, autoFit } = chooseLayout(ctx);
  const freeSpace = Math.max(0, MAX_CARD_H - layout.cardH);
  const cardY = Math.round(SAFE_TOP + (freeSpace * clamp(state.settings.position, 0, 100)) / 100);
  const cardX = Math.round((W - layout.cardW) / 2);
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(bgCache, 0, 0, W, H);
  if (layout.groups.length) drawWallpaperFrame(layout, cardX, cardY);
  state.lastRender = { layout, autoFit, cardX, cardY };
}

function renderWallpaper() {
  renderFrame();
  const bankCount = new Set(state.entries.map((entry) => entry.bankId)).size;
  els.canvas.setAttribute(
    'aria-label',
    `Обои с кэшбэком: ${bankCount} ${pluralBanks(bankCount)}, ${state.entries.length} ${pluralCategories(state.entries.length)}`,
  );
  updateMeta();
}

export { renderFrame, renderWallpaper, prepareBackground };
