import { normalizeSpace } from '../shared/text.js';

function wordsFromOcr(data) {
  const words = [];
  if (data && Array.isArray(data.blocks)) {
    for (const block of data.blocks) {
      for (const paragraph of block.paragraphs || []) {
        for (const line of paragraph.lines || []) {
          for (const word of line.words || []) {
            const text = normalizeSpace(word.text);
            const bbox = word.bbox;
            if (!text || !bbox) continue;
            if (Number(word.confidence) < 12) continue;
            words.push({
              text,
              x0: bbox.x0,
              y0: bbox.y0,
              x1: bbox.x1,
              y1: bbox.y1,
              cx: (bbox.x0 + bbox.x1) / 2,
              cy: (bbox.y0 + bbox.y1) / 2,
              h: Math.max(1, bbox.y1 - bbox.y0),
            });
          }
        }
      }
    }
  }
  return words;
}

function clusterOcrLines(data) {
  const words = wordsFromOcr(data);
  if (words.length < 3) return [];
  words.sort((a, b) => a.cy - b.cy || a.x0 - b.x0);
  const lines = [];
  for (const word of words) {
    let target = null;
    let best = Infinity;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 18); i -= 1) {
      const line = lines[i];
      const centerDiff = Math.abs(word.cy - line.cy);
      const baselineDiff = Math.abs(word.y1 - line.y1);
      const tolerance = Math.max(8, Math.min(line.avgH, word.h) * 0.62);
      const baselineTolerance = Math.max(11, Math.max(line.avgH, word.h) * 0.34);
      if (
        (centerDiff <= tolerance || baselineDiff <= baselineTolerance) &&
        centerDiff <= Math.max(line.avgH, word.h) * 1.1
      ) {
        if (centerDiff < best) {
          best = centerDiff;
          target = line;
        }
      }
    }
    if (target) {
      target.words.push(word);
      target.hSum += word.h;
      target.count += 1;
      target.cy = (target.cy * (target.count - 1) + word.cy) / target.count;
      target.y1 = (target.y1 * (target.count - 1) + word.y1) / target.count;
      target.avgH = target.hSum / target.count;
      target.top = Math.min(target.top, word.y0);
    } else {
      lines.push({
        words: [word],
        cy: word.cy,
        y1: word.y1,
        avgH: word.h,
        hSum: word.h,
        count: 1,
        top: word.y0,
      });
    }
  }
  return lines
    .map((line) => {
      const sorted = line.words.slice().sort((a, b) => a.x0 - b.x0);
      const x0 = Math.min(...sorted.map((w) => w.x0));
      const x1 = Math.max(...sorted.map((w) => w.x1));
      const y0 = Math.min(...sorted.map((w) => w.y0));
      const y1 = Math.max(...sorted.map((w) => w.y1));
      return {
        ...line,
        words: sorted,
        text: sorted.map((w) => w.text).join(' '),
        x0,
        x1,
        y0,
        y1,
        cy: (y0 + y1) / 2,
        cx: (x0 + x1) / 2,
        h: y1 - y0,
      };
    })
    .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

function spatialLinesFromOcr(data) {
  return clusterOcrLines(data)
    .map((line) => line.text)
    .join('\n');
}

export { clusterOcrLines, spatialLinesFromOcr };
