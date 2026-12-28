function makeCanvas(width, height) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}
const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MAX_PIXELS = 24_000_000;

async function loadImageFile(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Это не изображение');
  if (file.size > MAX_FILE_BYTES) throw new Error('Файл больше 30 МБ');
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = 'async';
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Не удалось открыть изображение'));
      image.src = url;
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height || width * height > MAX_PIXELS || Math.max(width, height) > 16384) {
      throw new Error('Слишком большое изображение. Максимум 24 Мп и 16 384 пикселя по стороне.');
    }
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { image, url };
}

export { makeCanvas, loadImageFile, MAX_FILE_BYTES };
