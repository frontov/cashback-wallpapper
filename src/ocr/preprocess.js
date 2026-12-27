import { makeCanvas } from '../shared/images.js';
import { clamp } from '../shared/text.js';

function preprocessForOcr(image) {
  const sourceW = image.naturalWidth || image.width;
  const sourceH = image.naturalHeight || image.height;
  // Small labels and tilted bank logos need enough pixels for the first pass.
  const scale = Math.min(clamp(1700 / Math.max(1, sourceW), 0.7, 2.2), 5000 / sourceH);
  const drawW = Math.max(1, Math.round(sourceW * scale));
  const drawH = Math.max(1, Math.round(sourceH * scale));
  const margin = Math.round(18 * Math.max(0.7, scale));
  const canvas = makeCanvas(drawW + margin * 2, drawH + margin * 2);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, margin, margin, drawW, drawH);
  try {
    const data = g.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = data.data;
    const w = canvas.width;
    const h = canvas.height;
    const n = w * h;
    const lum = new Float32Array(n);
    const histogram = new Uint32Array(256);
    let sum = 0;
    for (let i = 0, p = 0; i < pixels.length; i += 4, p += 1) {
      const value = pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722;
      lum[p] = value;
      sum += value;
      histogram[Math.round(value)] += 1;
    }
    const mean = sum / n;
    const invert = mean < 108;

    if (!invert) {
      // Light screenshot: keep dark ink and stretch contrast.
      const lowTarget = Math.floor(n * 0.02);
      const highTarget = Math.floor(n * 0.98);
      let low = 0;
      let high = 255;
      let acc = 0;
      for (let i = 0; i < 256; i += 1) {
        acc += histogram[i];
        if (acc >= lowTarget) {
          low = i;
          break;
        }
      }
      acc = 0;
      for (let i = 0; i < 256; i += 1) {
        acc += histogram[i];
        if (acc >= highTarget) {
          high = i;
          break;
        }
      }
      if (high - low < 45) {
        low = Math.max(0, low - 25);
        high = Math.min(255, high + 25);
      }
      const range = Math.max(1, high - low);
      for (let p = 0; p < n; p += 1) {
        let stretched = ((lum[p] - low) / range) * 255;
        stretched = stretched < 0 ? 0 : stretched > 255 ? 255 : stretched;
        const off = p * 4;
        pixels[off] = stretched;
        pixels[off + 1] = stretched;
        pixels[off + 2] = stretched;
        pixels[off + 3] = 255;
      }
    } else {
      // Dark screenshot.
      // 1) Bright shapes (pills, badges, banners) hold dark captions. Inside such
      //    a shape, replace its bright fill with the surrounding card colour and
      //    turn its dark text/glyphs white, so every caption on the screen becomes
      //    light-on-dark without leaving a visible frame around it.
      const origLum = lum.slice();
      const visited = new Uint8Array(n);
      const stack = new Int32Array(n);
      const BRIGHT_LIMIT = 159;
      const SHAPE_INK_LIMIT = 135;
      for (let start = 0; start < n; start += 1) {
        if (visited[start] || origLum[start] <= BRIGHT_LIMIT) continue;
        let head = 0;
        let tail = 0;
        stack[tail++] = start;
        visited[start] = 1;
        let minX = w;
        let maxX = -1;
        let minY = h;
        let maxY = -1;
        while (head < tail) {
          const p = stack[head++];
          const x = p % w;
          const y = (p - x) / w;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (x > 0) {
            const q = p - 1;
            if (!visited[q] && origLum[q] > BRIGHT_LIMIT) {
              visited[q] = 1;
              stack[tail++] = q;
            }
          }
          if (x < w - 1) {
            const q = p + 1;
            if (!visited[q] && origLum[q] > BRIGHT_LIMIT) {
              visited[q] = 1;
              stack[tail++] = q;
            }
          }
          if (y > 0) {
            const q = p - w;
            if (!visited[q] && origLum[q] > BRIGHT_LIMIT) {
              visited[q] = 1;
              stack[tail++] = q;
            }
          }
          if (y < h - 1) {
            const q = p + w;
            if (!visited[q] && origLum[q] > BRIGHT_LIMIT) {
              visited[q] = 1;
              stack[tail++] = q;
            }
          }
        }
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const area = tail;
        const fill = area / Math.max(1, bw * bh);
        const isHeader = bw >= w * 0.6 && bh >= h * 0.02 && bh <= h * 0.4 && fill >= 0.4;
        const isBadge =
          bw >= w * 0.04 &&
          bh >= w * 0.015 &&
          bh <= w * 0.16 &&
          bw <= w * 0.9 &&
          fill >= 0.52 &&
          bw >= bh * 0.75;
        const isPanel = bw >= w * 0.3 && bh <= h * 0.45 && fill >= 0.5 && area >= n * 0.008;
        if (!isHeader && !isBadge && !isPanel) continue;

        // Flood the dark exterior of the shape inside its bounding box. Dark
        // corners reachable from the box border stay exterior; dark pixels
        // enclosed by the shape are its text or glyphs.
        const exterior = new Uint8Array(bw * bh);
        let qh = 0;
        let qt = 0;
        const seedExterior = (lx, ly) => {
          const li = ly * bw + lx;
          if (exterior[li]) return;
          if (origLum[(minY + ly) * w + minX + lx] > SHAPE_INK_LIMIT) return;
          exterior[li] = 1;
          stack[qt++] = li;
        };
        for (let lx = 0; lx < bw; lx += 1) {
          seedExterior(lx, 0);
          seedExterior(lx, bh - 1);
        }
        for (let ly = 1; ly < bh - 1; ly += 1) {
          seedExterior(0, ly);
          seedExterior(bw - 1, ly);
        }
        while (qh < qt) {
          const li = stack[qh++];
          const lx = li % bw;
          const ly = (li - lx) / bw;
          if (lx > 0) {
            const ni = li - 1;
            if (!exterior[ni] && origLum[(minY + ly) * w + minX + lx - 1] <= SHAPE_INK_LIMIT) {
              exterior[ni] = 1;
              stack[qt++] = ni;
            }
          }
          if (lx < bw - 1) {
            const ni = li + 1;
            if (!exterior[ni] && origLum[(minY + ly) * w + minX + lx + 1] <= SHAPE_INK_LIMIT) {
              exterior[ni] = 1;
              stack[qt++] = ni;
            }
          }
          if (ly > 0) {
            const ni = li - bw;
            if (!exterior[ni] && origLum[(minY + ly - 1) * w + minX + lx] <= SHAPE_INK_LIMIT) {
              exterior[ni] = 1;
              stack[qt++] = ni;
            }
          }
          if (ly < bh - 1) {
            const ni = li + bw;
            if (!exterior[ni] && origLum[(minY + ly + 1) * w + minX + lx] <= SHAPE_INK_LIMIT) {
              exterior[ni] = 1;
              stack[qt++] = ni;
            }
          }
        }
        let exteriorSum = 0;
        for (let li = 0; li < bw * bh; li += 1) {
          if (!exterior[li]) continue;
          const lx = li % bw;
          const ly = (li - lx) / bw;
          exteriorSum += origLum[(minY + ly) * w + minX + lx];
        }
        const cardLum = qt >= 20 ? exteriorSum / qt : 22;
        for (let ly = 0; ly < bh; ly += 1) {
          const row = (minY + ly) * w + minX;
          for (let lx = 0; lx < bw; lx += 1) {
            if (exterior[ly * bw + lx]) continue;
            const p = row + lx;
            lum[p] = origLum[p] > SHAPE_INK_LIMIT ? cardLum : 255;
          }
        }
        for (let y = minY; y <= maxY; y += 1) {
          const row = y * w;
          for (let x = minX; x <= maxX; x += 1) visited[row + x] = 1;
        }
      }

      // 2) Local adaptive contrast: any pixel brighter than its neighbourhood
      //    becomes ink, no matter how saturated its colour is. This recovers
      //    violet/coloured percentages that plain luminance washes out.
      const stride = w + 1;
      const integral = new Float64Array(stride * (h + 1));
      for (let y = 0; y < h; y += 1) {
        let rowSum = 0;
        const row = y * w;
        const upper = y * stride;
        const lower = upper + stride;
        for (let x = 0; x < w; x += 1) {
          rowSum += lum[row + x];
          integral[lower + x + 1] = integral[upper + x + 1] + rowSum;
        }
      }
      const radius = Math.max(12, Math.round(w * 0.015));
      const T0 = 8;
      const T1 = 40;
      const scaleInk = 255 / (T1 - T0);
      const out = new Float32Array(n);
      for (let y = 0; y < h; y += 1) {
        const y0 = y > radius ? y - radius : 0;
        const y1 = y + radius + 1 < h ? y + radius + 1 : h;
        const top = y0 * stride;
        const bottom = y1 * stride;
        const row = y * w;
        for (let x = 0; x < w; x += 1) {
          const x0 = x > radius ? x - radius : 0;
          const x1 = x + radius + 1 < w ? x + radius + 1 : w;
          const local =
            (integral[bottom + x1] - integral[top + x1] - integral[bottom + x0] + integral[top + x0]) /
            ((x1 - x0) * (y1 - y0));
          const p = row + x;
          const diff = lum[p] - local - T0;
          if (diff <= 0) {
            out[row + x] = 255;
          } else if (diff >= T1 - T0) {
            out[row + x] = 0;
          } else {
            out[row + x] = 255 - diff * scaleInk;
          }
        }
      }

      // 3) Drop oversized coloured icons (avatars, category tiles): Tesseract
      //    reads them as garbled letters glued to the category name.
      const iconMin = Math.max(72, Math.round(w * 0.06));
      visited.fill(0);
      for (let start = 0; start < n; start += 1) {
        if (visited[start] || out[start] >= 128) continue;
        let head = 0;
        let tail = 0;
        stack[tail++] = start;
        visited[start] = 1;
        let minX = w;
        let maxX = -1;
        let minY = h;
        let maxY = -1;
        while (head < tail) {
          const p = stack[head++];
          const x = p % w;
          const y = (p - x) / w;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          for (let dy = -1; dy <= 1; dy += 1) {
            const ny = y + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -1; dx <= 1; dx += 1) {
              if (!dx && !dy) continue;
              const nx = x + dx;
              if (nx < 0 || nx >= w) continue;
              const q = ny * w + nx;
              if (!visited[q] && out[q] < 128) {
                visited[q] = 1;
                stack[tail++] = q;
              }
            }
          }
        }
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (bw < iconMin || bh < iconMin) continue;
        if (bw > w * 0.45 || bh > h * 0.45) continue;
        const aspect = bw / bh;
        // Category icons are square tiles / circles; wide boxes are percentage
        // pills or banners and must be kept.
        if (aspect < 0.78 || aspect > 1.28) continue;
        for (let y = minY; y <= maxY; y += 1) {
          const row = y * w;
          for (let x = minX; x <= maxX; x += 1) out[row + x] = 255;
        }
      }

      for (let p = 0; p < n; p += 1) {
        const value = out[p];
        const off = p * 4;
        pixels[off] = value;
        pixels[off + 1] = value;
        pixels[off + 2] = value;
        pixels[off + 3] = 255;
      }
    }

    g.putImageData(data, 0, 0);
  } catch (error) {
    console.warn('Предобработка OCR недоступна', error);
  }
  return canvas;
}

export { preprocessForOcr };
