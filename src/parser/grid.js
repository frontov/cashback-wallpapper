import { normalizeSpace } from '../shared/text.js';
import {
  isStatusOrSystemLine,
  normalizeOcrText,
  normalizeCategory,
  normalizeSuffixCategory,
  isJunkCategory,
} from '../domain/labels.js?v=2';
import { clusterOcrLines } from './spatial.js';
import { extractPairsFromLine, parsePercentCell } from './rates.js?v=2';

function splitLineIntoCells(line) {
  const words = line.words || [];
  if (!words.length) return [];
  const cells = [];
  let current = [words[0]];
  for (let i = 1; i < words.length; i += 1) {
    const previous = words[i - 1];
    const word = words[i];
    const gap = word.x0 - previous.x1;
    const gapLimit = Math.max(20, Math.min(line.avgH || word.h, word.h) * 1.85);
    if (gap > gapLimit) {
      cells.push(current);
      current = [word];
    } else {
      current.push(word);
    }
  }
  cells.push(current);
  return cells.map((group) => {
    const x0 = Math.min(...group.map((w) => w.x0));
    const x1 = Math.max(...group.map((w) => w.x1));
    const y0 = Math.min(...group.map((w) => w.y0));
    const y1 = Math.max(...group.map((w) => w.y1));
    return {
      text: group.map((w) => w.text).join(' '),
      x0,
      x1,
      y0,
      y1,
      cx: (x0 + x1) / 2,
      cy: (y0 + y1) / 2,
      w: x1 - x0,
      h: y1 - y0,
    };
  });
}

function classifyGridCell(cell) {
  const rate = parsePercentCell(cell.text);
  if (rate) return { ...cell, kind: 'percent', ...rate, upTo: /(?:^|[^\p{L}])до\s*\d/iu.test(cell.text) };
  const normalized = normalizeOcrText(cell.text);
  if (/%/u.test(normalized)) {
    const extraction = extractPairsFromLine(normalized, 0, 99);
    const valid = extraction.pairs.filter((pair) => !isJunkCategory(pair.category));
    if (valid.length) {
      return {
        ...cell,
        kind: 'pair',
        pairs: valid.map((pair) => ({ ...pair, category: normalizeCategory(pair.category) })),
      };
    }
    return { ...cell, kind: 'other' };
  }
  const category = normalizeCategory(normalized);
  if (!isJunkCategory(category)) {
    return { ...cell, kind: 'category', category, raw: normalizeSpace(normalized) };
  }
  return { ...cell, kind: 'other' };
}

function extractGridPairsFromOcr(data, bankId) {
  let clusters = clusterOcrLines(data);
  const selected = bankId === 'alfa' ? clusters.findIndex(line => /выбранные\s+категории/iu.test(line.text)) : -1;
  const cardLayout = selected >= 0;
  if (cardLayout) {
    clusters = clusters.slice(selected + 1);
    const end = clusters.findIndex(line => /действует\s+для\s+карт/iu.test(line.text));
    if (end >= 0) clusters.length = end;
  }
  const result = { pairs: [], detected: false };
  if (clusters.length < 2) return result;

  let hSum = 0;
  let hCount = 0;
  for (const line of clusters) {
    for (const word of line.words) {
      hSum += word.h;
      hCount += 1;
    }
  }
  const avgH = hCount ? hSum / hCount : 32;
  const vGapLimit = Math.max(140, avgH * 6);
  const colTol = Math.max(52, avgH * 2.1);
  const columnPairs = [];
  const directPairs = [];
  let pendingCats = [];
  let pendingCatsBottom = -Infinity;
  let pendingPcts = null;
  let pendingPctsBottom = -Infinity;
  let sawMultiPercentLine = false;

  const resetCats = () => {
    pendingCats = [];
    pendingCatsBottom = -Infinity;
  };
  const resetPcts = () => {
    pendingPcts = null;
    pendingPctsBottom = -Infinity;
  };

  const addCategoryCells = (cells) => {
    for (const cell of cells) {
      let column = null;
      let best = Infinity;
      for (const col of pendingCats) {
        const score = Math.min(Math.abs(cell.x0 - col.x0), Math.abs(cell.cx - col.cx));
        if (score <= colTol && score < best) {
          best = score;
          column = col;
        }
      }
      if (column) {
        column.raw = `${column.raw} ${cell.raw}`.trim();
        column.x0 = Math.min(column.x0, cell.x0);
        column.x1 = Math.max(column.x1, cell.x1);
        column.cx = (column.x0 + column.x1) / 2;
      } else {
        pendingCats.push({ raw: cell.raw, x0: cell.x0, x1: cell.x1, cx: cell.cx });
      }
    }
    pendingCatsBottom = Math.max(pendingCatsBottom, ...cells.map((cell) => cell.y1));
  };

  const matchColumns = (pctCells, columns) => {
    const matched = [];
    const usedPct = new Set();
    const usedCol = new Set();
    const candidates = [];
    pctCells.forEach((pct, pi) => {
      columns.forEach((col, ci) => {
        const score = Math.min(
          Math.abs(pct.x0 - col.x0),
          Math.abs(pct.cx - col.cx),
          Math.abs(pct.x0 - col.cx),
        );
        if (score <= colTol) candidates.push({ pi, ci, score });
      });
    });
    candidates.sort((a, b) => a.score - b.score);
    for (const candidate of candidates) {
      if (usedPct.has(candidate.pi) || usedCol.has(candidate.ci)) continue;
      usedPct.add(candidate.pi);
      usedCol.add(candidate.ci);
      matched.push({ pct: pctCells[candidate.pi], column: columns[candidate.ci] });
    }
    if (matched.length < pctCells.length && pctCells.length === columns.length) {
      const sortedPct = pctCells.slice().sort((a, b) => a.x0 - b.x0);
      const sortedCols = columns.slice().sort((a, b) => a.x0 - b.x0);
      return sortedPct.map((pct, index) => ({ pct, column: sortedCols[index] }));
    }
    return matched.sort((a, b) => a.pct.x0 - b.pct.x0);
  };

  const commitPairs = (pctCells, columns, lineIndex) => {
    let added = 0;
    for (const { pct, column } of matchColumns(pctCells, columns)) {
      const category = normalizeCategory(column.raw);
      if (!category || isJunkCategory(category)) continue;
      columnPairs.push({
        category,
        percent: pct.percent,
        minPercent: pct.minPercent,
        upTo: pct.upTo,
        order: lineIndex,
        x: pct.x0,
      });
      added += 1;
    }
    return added;
  };

  for (let i = 0; i < clusters.length; i += 1) {
    const line = clusters[i];
    if (isStatusOrSystemLine(line.text, i, clusters.length)) continue;
    if (pendingCats.length && line.y0 - pendingCatsBottom > vGapLimit) resetCats();
    if (pendingPcts && line.y0 - pendingPctsBottom > vGapLimit) resetPcts();

    const cells = splitLineIntoCells(line).map(cell => {
      if (cardLayout) {
        cell.text = cell.text.replace(/%\s*[vV✓✔]$/u, '%').replace(/^за\s+все\s+покупки$/iu, 'Все покупки');
      }
      return classifyGridCell(cell);
    });
    if (!cells.length) continue;

    const pctCells = [];
    const catCells = [];
    let hasPair = false;
    for (let ci = 0; ci < cells.length; ci += 1) {
      const cell = cells[ci];
      if (cell.kind === 'pair') {
        hasPair = true;
        for (const pair of cell.pairs) {
          directPairs.push({ ...pair, order: i, x: cell.x0 });
        }
      } else if (cell.kind === 'percent') {
        pctCells.push(cell);
      } else if (cell.kind === 'category') {
        catCells.push({ cell, index: ci });
      }
    }
    const percentBearing = pctCells.length + cells.filter((cell) => cell.kind === 'pair').length;
    if (percentBearing >= 2) sawMultiPercentLine = true;
    if (hasPair) resetPcts();

    if (pctCells.length && catCells.length) {
      const pairedCats = new Set();
      const pairedPct = new Set();
      for (let ci = 0; ci < cells.length; ci += 1) {
        const cell = cells[ci];
        if (cell.kind !== 'percent' || pairedPct.has(ci)) continue;
        let catIndex = -1;
        for (let j = ci - 1; j >= 0; j -= 1) {
          if (cells[j].kind === 'percent' || cells[j].kind === 'pair') break;
          if (cells[j].kind === 'category' && !pairedCats.has(j)) {
            catIndex = j;
            break;
          }
        }
        if (catIndex >= 0) {
          columnPairs.push({
            category: cells[catIndex].category,
            percent: cell.percent,
            minPercent: cell.minPercent,
            upTo: cell.upTo,
            order: i,
            x: cell.x0,
          });
          pairedCats.add(catIndex);
          pairedPct.add(ci);
          continue;
        }
        let rightIndex = -1;
        for (let j = ci + 1; j < cells.length; j += 1) {
          if (cells[j].kind === 'percent' || cells[j].kind === 'pair') break;
          if (cells[j].kind === 'category' && !pairedCats.has(j)) {
            rightIndex = j;
            break;
          }
        }
        if (rightIndex >= 0) {
          const after = normalizeSuffixCategory(cells[rightIndex].text);
          if (!isJunkCategory(after)) {
            columnPairs.push({
              category: after,
              percent: cell.percent,
              minPercent: cell.minPercent,
              upTo: cell.upTo,
              order: i,
              x: cell.x0,
            });
            pairedCats.add(rightIndex);
            pairedPct.add(ci);
          }
        }
      }
      const leftoverCats = catCells.filter(({ index }) => !pairedCats.has(index)).map(({ cell }) => cell);
      if (leftoverCats.length) addCategoryCells(leftoverCats);
      resetPcts();
      continue;
    }

    if (pctCells.length) {
      if (pendingCats.length) {
        commitPairs(pctCells, pendingCats, i);
        resetCats();
        resetPcts();
      } else if (!hasPair && (cardLayout || pctCells.length >= 2)) {
        pendingPcts = { cells: pctCells, y1: Math.max(...pctCells.map((cell) => cell.y1)) };
        pendingPctsBottom = pendingPcts.y1;
      }
      continue;
    }

    if (catCells.length) {
      if (cardLayout && !pendingPcts) continue;
      addCategoryCells(catCells.map(({ cell }) => cell));
      if (pendingPcts) {
        commitPairs(pendingPcts.cells, pendingCats, i);
        resetCats();
        resetPcts();
      }
    }
  }

  const allPairs = [...columnPairs, ...directPairs]
    .sort((a, b) => a.order - b.order || a.x - b.x)
    .map(({ category, percent, minPercent, upTo }) => ({ category, percent, minPercent, upTo }));
  result.detected = (cardLayout || sawMultiPercentLine) && allPairs.length > 0;
  result.pairs = result.detected ? allPairs : [];
  return result;
}

export { extractGridPairsFromOcr };
