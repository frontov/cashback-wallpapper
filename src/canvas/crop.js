import { clamp } from '../shared/text.js';

const centeredCrop = { x: 0.5, y: 0.5, zoom: 1 };

function cropRect(image, width, height, crop) {
  const scale = Math.max(width / image.width, height / image.height) * crop.zoom;
  const w = Math.min(image.width, width / scale);
  const h = Math.min(image.height, height / scale);
  return {
    x: clamp(crop.x * image.width - w / 2, 0, image.width - w),
    y: clamp(crop.y * image.height - h / 2, 0, image.height - h),
    w,
    h,
  };
}

function moveCrop(image, frame, crop, dx, dy, zoom) {
  const rect = cropRect(image, frame.width, frame.height, { ...crop, zoom });
  const x = clamp(rect.x - dx * rect.w / frame.width, 0, image.width - rect.w);
  const y = clamp(rect.y - dy * rect.h / frame.height, 0, image.height - rect.h);
  return { x: (x + rect.w / 2) / image.width, y: (y + rect.h / 2) / image.height, zoom };
}

function drawCover(ctx, image, crop) {
  const { width, height } = ctx.canvas;
  const { x, y, w, h } = cropRect(image, width, height, crop);
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, x, y, w, h, 0, 0, width, height);
}

export { centeredCrop, cropRect, moveCrop, drawCover };
