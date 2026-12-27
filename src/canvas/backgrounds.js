import { makeCanvas } from '../shared/images.js';

const THEMES = [
  { id: 'fir', name: 'Хвоя', full: 'Хвойная зима' },
  { id: 'midnight', name: 'Midnight', full: 'Полночный синий' },
  { id: 'titanium', name: 'Титан', full: 'Тёмный титан' },
  { id: 'sand', name: 'Песок', full: 'Кремовый песок' },
  { id: 'lavender', name: 'Лаванда', full: 'Графит и лаванда' },
];
function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let grainTile = null;
function getGrainTile() {
  if (grainTile) return grainTile;
  const c = makeCanvas(180, 180);
  const g = c.getContext('2d');
  const image = g.createImageData(180, 180);
  const rng = mulberry32(0x71ac31);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.floor(rng() * 255);
    image.data[i] = v;
    image.data[i + 1] = v;
    image.data[i + 2] = v;
    image.data[i + 3] = Math.floor(18 + rng() * 65);
  }
  g.putImageData(image, 0, 0);
  grainTile = c;
  return c;
}

function addGrain(ctx, w, h, alpha = 0.055) {
  const pattern = ctx.createPattern(getGrainTile(), 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function addVignette(ctx, w, h, strength = 0.48) {
  const g = ctx.createRadialGradient(
    w * 0.5,
    h * 0.44,
    Math.min(w, h) * 0.15,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.72,
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.62, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const edge = ctx.createLinearGradient(0, 0, 0, h);
  edge.addColorStop(0, 'rgba(0,0,0,.20)');
  edge.addColorStop(0.16, 'rgba(0,0,0,0)');
  edge.addColorStop(0.84, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,0,0,.24)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
}

function softGlow(ctx, x, y, rx, ry, color, opacity = 1) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, color);
  g.addColorStop(0.44, color.replace(/[\d.]+\)$/u, '0.18)'));
  g.addColorStop(1, color.replace(/[\d.]+\)$/u, '0)'));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBokeh(ctx, x, y, radius, warm = true) {
  const g = ctx.createRadialGradient(x, y, radius * 0.04, x, y, radius);
  if (warm) {
    g.addColorStop(0, 'rgba(255,226,177,.075)');
    g.addColorStop(0.58, 'rgba(255,205,137,.075)');
    g.addColorStop(0.78, 'rgba(255,196,117,.20)');
    g.addColorStop(0.88, 'rgba(255,184,94,.11)');
    g.addColorStop(0.96, 'rgba(255,205,144,.025)');
    g.addColorStop(1, 'rgba(255,210,150,0)');
  } else {
    g.addColorStop(0, 'rgba(212,231,255,.05)');
    g.addColorStop(0.68, 'rgba(178,209,255,.07)');
    g.addColorStop(0.84, 'rgba(173,207,255,.16)');
    g.addColorStop(1, 'rgba(180,211,255,0)');
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPineBranch(ctx, x, y, angle, length, width, color, alpha, seed) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.lineWidth = Math.max(0.7, width);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(length * 0.26, -length * 0.07, length * 0.68, length * 0.05, length, -length * 0.015);
  ctx.stroke();

  const needles = Math.max(20, Math.floor(length / (width * 2.7)));
  for (let i = 0; i < needles; i += 1) {
    const t = 0.06 + (i / needles) * 0.9;
    const px = t * length;
    const py = -Math.sin(t * Math.PI) * length * 0.035 + Math.sin(t * 11 + seed) * length * 0.005;
    const needleLen = length * (0.12 - t * 0.055) * (0.72 + rng() * 0.65);
    const side = i % 2 === 0 ? -1 : 1;
    const needleAngle = side * (Math.PI / 2 - 0.18) + (rng() - 0.5) * 0.26;
    const ex = px + Math.cos(needleAngle) * needleLen;
    const ey = py + Math.sin(needleAngle) * needleLen;
    ctx.globalAlpha = alpha * (0.6 + rng() * 0.4);
    ctx.lineWidth = Math.max(0.55, width * (0.22 + rng() * 0.2));
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(
      px + Math.cos(needleAngle) * needleLen * 0.55,
      py + Math.sin(needleAngle) * needleLen * 0.4,
      ex,
      ey,
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawFirBackground(ctx, w, h) {
  const rng = mulberry32(0x0f17a2);
  const base = ctx.createLinearGradient(0, 0, w * 0.28, h);
  base.addColorStop(0, '#04110e');
  base.addColorStop(0.35, '#0a241d');
  base.addColorStop(0.68, '#0a211b');
  base.addColorStop(1, '#03100c');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  softGlow(ctx, w * 0.17, h * 0.08, w * 0.65, h * 0.42, 'rgba(43,112,91,.42)', 1);
  softGlow(ctx, w * 0.93, h * 0.42, w * 0.55, h * 0.37, 'rgba(25,81,68,.30)', 1);
  softGlow(ctx, w * 0.57, h * 0.95, w * 0.65, h * 0.34, 'rgba(137,80,35,.24)', 1);
  softGlow(ctx, w * 0.34, h * 0.72, w * 0.52, h * 0.28, 'rgba(11,50,41,.48)', 1);

  drawPineBranch(ctx, -w * 0.12, h * 0.15, 0.22, w * 0.57, w * 0.006, '#1a4a3a', 0.56, 11);
  drawPineBranch(ctx, -w * 0.04, h * 0.38, -0.1, w * 0.43, w * 0.0048, '#123b2e', 0.52, 27);
  drawPineBranch(ctx, w * 1.13, h * 0.27, Math.PI - 0.26, w * 0.54, w * 0.0058, '#1a4939', 0.52, 41);
  drawPineBranch(ctx, w * 1.08, h * 0.72, Math.PI + 0.2, w * 0.46, w * 0.005, '#0d3126', 0.62, 53);
  drawPineBranch(ctx, -w * 0.06, h * 0.9, -0.36, w * 0.43, w * 0.0052, '#12382c', 0.48, 67);
  drawPineBranch(ctx, -w * 0.04, h * 0.18, 0.06, w * 0.42, w * 0.0026, '#70a58e', 0.09, 71);
  drawPineBranch(ctx, w * 1.08, h * 0.33, Math.PI - 0.12, w * 0.39, w * 0.0022, '#77ab92', 0.075, 83);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 31; i += 1) {
    const cluster = i % 4;
    let x;
    let y;
    if (cluster === 0) {
      x = rng() * w * 0.56;
      y = h * (0.45 + rng() * 0.5);
    } else if (cluster === 1) {
      x = w * (0.54 + rng() * 0.5);
      y = h * (0.04 + rng() * 0.42);
    } else if (cluster === 2) {
      x = w * (0.16 + rng() * 0.7);
      y = h * (0.78 + rng() * 0.22);
    } else {
      x = rng() * w;
      y = rng() * h;
    }
    const r = w * (0.004 + Math.pow(rng(), 2.4) * 0.115);
    drawBokeh(ctx, x, y, r, true);
  }
  for (let i = 0; i < 13; i += 1) {
    const x = rng() * w;
    const y = h * (0.1 + rng() * 0.78);
    const r = w * (0.0015 + rng() * 0.0045);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.5);
    g.addColorStop(0, 'rgba(255,239,204,.48)');
    g.addColorStop(0.32, 'rgba(255,213,153,.17)');
    g.addColorStop(1, 'rgba(255,205,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 65; i += 1) {
    ctx.globalAlpha = 0.08 + rng() * 0.22;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(221,239,228,.8)' : 'rgba(180,217,199,.5)';
    ctx.beginPath();
    ctx.arc(rng() * w, rng() * h, w * (0.0008 + rng() * 0.0018), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  addVignette(ctx, w, h, 0.48);
  addGrain(ctx, w, h, 0.06);
}

function drawMidnightBackground(ctx, w, h) {
  const rng = mulberry32(0x1c0d33);
  const base = ctx.createLinearGradient(0, 0, w * 0.4, h);
  base.addColorStop(0, '#02040b');
  base.addColorStop(0.44, '#07132a');
  base.addColorStop(0.72, '#050b1a');
  base.addColorStop(1, '#02040a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  softGlow(ctx, w * 0.72, h * 0.2, w * 0.68, h * 0.38, 'rgba(49,82,143,.34)', 1);
  softGlow(ctx, w * 0.17, h * 0.72, w * 0.62, h * 0.33, 'rgba(30,60,111,.22)', 1);
  softGlow(ctx, w * 0.88, h * 0.88, w * 0.44, h * 0.22, 'rgba(83,93,148,.12)', 1);

  const beam = ctx.createLinearGradient(w * 0.28, h * 0.05, w * 0.75, h * 0.6);
  beam.addColorStop(0, 'rgba(129,167,232,0)');
  beam.addColorStop(0.4, 'rgba(122,164,236,.038)');
  beam.addColorStop(0.7, 'rgba(109,144,207,.025)');
  beam.addColorStop(1, 'rgba(100,135,201,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(w * 0.12, 0);
  ctx.lineTo(w * 0.5, 0);
  ctx.lineTo(w * 0.87, h);
  ctx.lineTo(w * 0.55, h);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  for (let i = 0; i < 135; i += 1) {
    const x = rng() * w;
    const y = Math.pow(rng(), 1.35) * h * 0.72;
    const r = w * (0.0005 + Math.pow(rng(), 3) * 0.0026);
    const alpha = 0.1 + rng() * 0.55;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i % 11 === 0 ? 'rgba(191,214,255,.95)' : 'rgba(221,233,255,.7)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (i % 17 === 0) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 9);
      g.addColorStop(0, 'rgba(198,220,255,.15)');
      g.addColorStop(1, 'rgba(198,220,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(132,166,224,.07)';
  ctx.lineWidth = Math.max(0.7, w * 0.0008);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.ellipse(
      w * 0.5,
      h * (0.74 + i * 0.075),
      w * (0.56 + i * 0.1),
      h * (0.08 + i * 0.01),
      -0.06,
      Math.PI * 1.04,
      Math.PI * 1.96,
    );
    ctx.stroke();
  }
  ctx.restore();

  softGlow(ctx, w * 0.5, h * 0.99, w * 0.7, h * 0.2, 'rgba(21,44,87,.22)', 1);
  addVignette(ctx, w, h, 0.55);
  addGrain(ctx, w, h, 0.05);
}

function drawTitaniumBackground(ctx, w, h) {
  const rng = mulberry32(0x7a11b9);
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#191b1e');
  base.addColorStop(0.34, '#101215');
  base.addColorStop(0.68, '#0c0d0f');
  base.addColorStop(1, '#16181b');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  softGlow(ctx, w * 0.1, h * 0.07, w * 0.62, h * 0.3, 'rgba(123,125,130,.20)', 1);
  softGlow(ctx, w * 0.9, h * 0.44, w * 0.5, h * 0.3, 'rgba(87,91,97,.16)', 1);
  softGlow(ctx, w * 0.35, h * 0.94, w * 0.62, h * 0.24, 'rgba(116,93,65,.10)', 1);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 520; i += 1) {
    const y = rng() * h;
    const start = rng() * w * 0.28;
    const end = w * (0.72 + rng() * 0.32);
    const alpha = 0.008 + rng() * 0.036;
    const grad = ctx.createLinearGradient(start, y, end, y);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.25, `rgba(235,238,243,${alpha})`);
    grad.addColorStop(0.7, `rgba(210,215,222,${alpha * 0.6})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = rng() > 0.9 ? Math.max(1, w * 0.0012) : Math.max(0.5, w * 0.0005);
    ctx.beginPath();
    ctx.moveTo(start, y);
    ctx.lineTo(end, y + (rng() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(w * 0.5, h * 0.28);
  ctx.rotate(-0.22);
  const sheen = ctx.createLinearGradient(-w * 0.7, 0, w * 0.7, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.36, 'rgba(255,255,255,.025)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,.055)');
  sheen.addColorStop(0.63, 'rgba(255,255,255,.014)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-w, -h * 0.25, w * 2, h * 0.7);
  ctx.restore();

  addVignette(ctx, w, h, 0.6);
  addGrain(ctx, w, h, 0.075);
}

function drawSandBackground(ctx, w, h) {
  const rng = mulberry32(0x53ad01);
  const base = ctx.createLinearGradient(w * 0.2, 0, w * 0.8, h);
  base.addColorStop(0, '#f5eee2');
  base.addColorStop(0.4, '#efe4d2');
  base.addColorStop(0.7, '#e5d5bd');
  base.addColorStop(1, '#d4bea0');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  softGlow(ctx, w * 0.14, h * 0.08, w * 0.72, h * 0.38, 'rgba(255,251,240,.70)', 1);
  softGlow(ctx, w * 0.88, h * 0.32, w * 0.5, h * 0.3, 'rgba(255,244,219,.42)', 1);
  softGlow(ctx, w * 0.52, h * 0.94, w * 0.78, h * 0.3, 'rgba(174,143,101,.14)', 1);

  ctx.save();
  const sun = ctx.createRadialGradient(w * 0.79, h * 0.2, 0, w * 0.79, h * 0.2, w * 0.16);
  sun.addColorStop(0, 'rgba(255,250,235,.58)');
  sun.addColorStop(0.5, 'rgba(255,246,225,.20)');
  sun.addColorStop(1, 'rgba(255,246,225,0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(w * 0.79, h * 0.2, w * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  function dune(y, amp, colorTop, colorBottom) {
    const grad = ctx.createLinearGradient(0, y - amp, 0, h);
    grad.addColorStop(0, colorTop);
    grad.addColorStop(1, colorBottom);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.05, h);
    ctx.lineTo(-w * 0.05, y + amp * 0.1);
    ctx.bezierCurveTo(w * 0.18, y - amp * 0.7, w * 0.4, y + amp * 0.65, w * 0.62, y - amp * 0.05);
    ctx.bezierCurveTo(w * 0.82, y - amp * 0.65, w * 0.98, y + amp * 0.15, w * 1.05, y - amp * 0.25);
    ctx.lineTo(w * 1.05, h);
    ctx.closePath();
    ctx.fill();
  }
  dune(h * 0.64, h * 0.035, 'rgba(213,193,165,.32)', 'rgba(201,178,148,.17)');
  dune(h * 0.75, h * 0.045, 'rgba(191,164,129,.30)', 'rgba(174,145,108,.23)');
  dune(h * 0.87, h * 0.052, 'rgba(162,132,96,.29)', 'rgba(139,110,77,.32)');

  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = 'rgba(126,101,73,.22)';
  ctx.lineWidth = Math.max(0.6, w * 0.0007);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    const yy = h * (0.68 + i * 0.1);
    ctx.moveTo(-w * 0.02, yy);
    ctx.bezierCurveTo(w * 0.25, yy - h * 0.025, w * 0.42, yy + h * 0.032, w * 0.72, yy - h * 0.01);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 18; i += 1) {
    const x = rng() * w;
    const y = rng() * h * 0.7;
    const r = w * (0.002 + rng() * 0.012);
    ctx.globalAlpha = 0.03 + rng() * 0.09;
    ctx.fillStyle = 'rgba(255,252,243,.7)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  addVignette(ctx, w, h, 0.17);
  addGrain(ctx, w, h, 0.07);
}

function drawLavenderBackground(ctx, w, h) {
  const rng = mulberry32(0x4a9c77);
  const base = ctx.createLinearGradient(0, 0, w * 0.52, h);
  base.addColorStop(0, '#17171d');
  base.addColorStop(0.32, '#2a2933');
  base.addColorStop(0.62, '#57536b');
  base.addColorStop(0.82, '#8982a4');
  base.addColorStop(1, '#aaa2c0');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  softGlow(ctx, w * 0.83, h * 0.24, w * 0.58, h * 0.3, 'rgba(101,92,130,.22)', 1);
  softGlow(ctx, w * 0.22, h * 0.76, w * 0.7, h * 0.35, 'rgba(199,187,224,.24)', 1);
  softGlow(ctx, w * 0.65, h * 0.96, w * 0.55, h * 0.2, 'rgba(217,206,240,.22)', 1);
  softGlow(ctx, w * 0.1, h * 0.1, w * 0.45, h * 0.22, 'rgba(18,18,24,.48)', 1);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const blobs = [
    [0.21, 0.54, 0.36, 0.19, 'rgba(144,133,177,.15)'],
    [0.74, 0.62, 0.44, 0.22, 'rgba(196,183,222,.16)'],
    [0.5, 0.86, 0.48, 0.23, 'rgba(214,203,238,.18)'],
    [0.91, 0.88, 0.28, 0.14, 'rgba(181,166,211,.13)'],
  ];
  for (const [x, y, rx, ry, color] of blobs) {
    softGlow(ctx, w * x, h * y, w * rx, h * ry, color, 1);
  }
  for (let i = 0; i < 45; i += 1) {
    const x = rng() * w;
    const y = h * (0.08 + rng() * 0.85);
    const r = w * (0.0006 + rng() * 0.0018);
    ctx.globalAlpha = 0.06 + rng() * 0.16;
    ctx.fillStyle = 'rgba(242,236,255,.85)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const topShade = ctx.createLinearGradient(0, 0, 0, h * 0.4);
  topShade.addColorStop(0, 'rgba(3,4,6,.25)');
  topShade.addColorStop(1, 'rgba(3,4,6,0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, w, h * 0.4);

  addVignette(ctx, w, h, 0.3);
  addGrain(ctx, w, h, 0.055);
}

function drawBackground(ctx, w, h, themeId) {
  ctx.clearRect(0, 0, w, h);
  if (themeId === 'midnight') drawMidnightBackground(ctx, w, h);
  else if (themeId === 'titanium') drawTitaniumBackground(ctx, w, h);
  else if (themeId === 'sand') drawSandBackground(ctx, w, h);
  else if (themeId === 'lavender') drawLavenderBackground(ctx, w, h);
  else drawFirBackground(ctx, w, h);
}

function drawCover(ctx, image, w, h) {
  const iw = image.width || image.naturalWidth || w;
  const ih = image.height || image.naturalHeight || h;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

export { THEMES, drawBackground, drawCover, getGrainTile };
