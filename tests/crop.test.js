import test from 'node:test';
import assert from 'node:assert/strict';
import { centeredCrop, cropRect, moveCrop } from '../src/canvas/crop.js';
import { W, H } from '../src/canvas/dimensions.js';

const frame = { width: W / 3, height: H / 3 };

test('Горизонтальный снимок заполняет экран и сдвигается до обоих краёв', () => {
  const image = { width: 1920, height: 1080 };
  const center = cropRect(image, W, H, centeredCrop);
  assert.equal(center.h, image.height);
  assert.equal(center.x, (image.width - center.w) / 2);
  const left = moveCrop(image, frame, centeredCrop, 5000, 0, 1);
  const right = moveCrop(image, frame, centeredCrop, -5000, 0, 1);
  assert.ok(cropRect(image, W, H, left).x < 0.000001);
  assert.ok(Math.abs(cropRect(image, W, H, right).x + center.w - image.width) < 0.000001);
});

test('Увеличенный кадр одинаков для предпросмотра и обоев', () => {
  const image = { width: 1080, height: 2400 };
  const crop = moveCrop(image, frame, centeredCrop, 50, -120, 2);
  const preview = cropRect(image, frame.width, frame.height, crop);
  const output = cropRect(image, W, H, crop);
  assert.deepEqual(preview, output);
  assert.equal(output.w, image.width / 2);
  assert.ok(output.y > (image.height - output.h) / 2);
});
