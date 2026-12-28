import { $ } from '../shared/dom.js';
import { clamp } from '../shared/text.js';
import { drawCover, moveCrop } from '../canvas/crop.js';

const dialog = $('#cropDialog');
const preview = $('#cropPreview');
const slider = $('#cropZoom');
const points = new Map();
let image;
let crop;

function update(dx, dy, zoom) {
  crop = moveCrop(image, preview, crop, dx, dy, clamp(zoom, 1, 3));
  slider.value = crop.zoom;
  slider.style.setProperty('--p', `${(crop.zoom - 1) * 50}%`);
  drawCover(preview.getContext('2d'), image, crop);
}

function gesture() {
  const [a, b = a] = points.values();
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
  };
}

preview.addEventListener('pointerdown', event => {
  if (points.size >= 2) return;
  preview.setPointerCapture(event.pointerId);
  points.set(event.pointerId, event);
});
preview.addEventListener('lostpointercapture', event => points.delete(event.pointerId));
preview.addEventListener('pointermove', event => {
  if (!points.has(event.pointerId)) return;
  const start = gesture();
  points.set(event.pointerId, event);
  const end = gesture();
  const scale = preview.width / preview.clientWidth;
  const zoom = start.distance > 0 ? crop.zoom * end.distance / start.distance : crop.zoom;
  update((end.x - start.x) * scale, (end.y - start.y) * scale, zoom);
});
preview.addEventListener('keydown', event => {
  const directions = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
  const delta = directions[event.key];
  if (!delta) return;
  event.preventDefault();
  update(...delta, crop.zoom);
});
slider.addEventListener('input', () => update(0, 0, Number(slider.value)));
$('#cancelCrop').addEventListener('click', () => dialog.close());
$('#applyCrop').addEventListener('click', () => dialog.close('apply'));

function editCrop(background) {
  image = background.image;
  crop = background.crop;
  update(0, 0, crop.zoom);
  dialog.returnValue = '';
  dialog.showModal();
  document.body.classList.add('modal-open');
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      points.clear();
      image = null;
      preview.getContext('2d').clearRect(0, 0, preview.width, preview.height);
      document.body.classList.remove('modal-open');
      resolve(dialog.returnValue === 'apply' ? crop : null);
    }, { once: true });
  });
}

export { editCrop };
