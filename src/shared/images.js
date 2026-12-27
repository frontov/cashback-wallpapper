function makeCanvas(width, height) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}
async function loadImageFile(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Это не изображение');
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('Не удалось открыть изображение');
  }
  return { image, url };
}

export { makeCanvas, loadImageFile };
