import { bankById } from '../domain/banks.js';
import { makeCanvas } from '../shared/images.js';
import { fillRoundedRect } from './drawing.js';

const bankColors = {
  sber: '#15a84c',
  tbank: '#ffdb42',
  yandex: '#fc4026',
  ozon: '#0962ff',
  mts: '#ed1325',
  alfa: '#ef392b',
  vtb: '#1558be',
  gazprom: '#1962ac',
  raiffeisen: '#ffe447',
  sovcom: '#6441aa',
  psb: '#ec692c',
  ross: '#cf292e',
  domrf: '#5e9d45',
  uralsib: '#3254b1',
  akbars: '#13885d',
  spb: '#e04036',
  yoomoney: '#8535f3',
  wildberries: '#b22a9e',
  otp: '#749e22',
  other: '#59616f',
};
const bankMonograms = { yandex: 'Я', ozon: 'OZON', mts: 'МТС', alfa: 'А', wildberries: 'WB' };
const bankIcons = new Map();

function bankIcon(id) {
  if (bankIcons.has(id)) return bankIcons.get(id);
  const canvas = makeCanvas(128, 128);
  const g = canvas.getContext('2d');
  g.scale(128 / 32, 128 / 32);
  const color = bankColors[id] || bankColors.other;
  fillRoundedRect(g, 0, 0, 32, 32, 9, color);
  const shine = g.createLinearGradient(0, 0, 0, 32);
  shine.addColorStop(0, 'rgba(255,255,255,.15)');
  shine.addColorStop(1, 'rgba(0,0,0,.06)');
  fillRoundedRect(g, 0, 0, 32, 32, 9, shine);
  g.fillStyle = g.strokeStyle = id === 'tbank' || id === 'raiffeisen' ? '#241f16' : '#fff';
  g.lineWidth = 2.6;
  g.lineJoin = g.lineCap = 'round';
  if (id === 'sber') {
    g.stroke(new Path2D('M24 10A10.4 10.4 0 1 0 26 15M10 15l5 4 11-9'));
  } else if (id === 'tbank') {
    g.fill(new Path2D('M7 7h18v10c0 4-4 7-9 10-5-3-9-6-9-10z'));
    g.fillStyle = '#ffdb42';
    g.fill(new Path2D('M10 10h12v3h-4.5v9h-3v-9H10z'));
  } else if (id === 'vtb') {
    g.fill(new Path2D('M9 8h19l-2 4H7zM7 14h17l-2 4H5zM5 20h15l-2 4H3z'));
  } else if (bankMonograms[id]) {
    const label = bankMonograms[id];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${label.length === 1 ? 22 : label.length === 2 ? 15 : 11}px Arial, sans-serif`;
    g.fillText(label, 16, id === 'alfa' ? 14 : 17, 28);
    if (id === 'alfa') g.fillRect(8, 24, 16, 2.5);
  } else {
    g.scale(32 / 24, 32 / 24);
    g.lineWidth = 2;
    for (const path of bankById(id).glyph) g.stroke(new Path2D(path));
  }
  const icon = { canvas, url: canvas.toDataURL('image/png') };
  bankIcons.set(id, icon);
  return icon;
}

export { bankIcon };
