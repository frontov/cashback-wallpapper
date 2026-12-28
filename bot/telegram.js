const maxBytes = 20 * 1024 * 1024;

function getImage(message) {
  const file = message.photo?.at(-1) || message.document;
  if (!file || (!message.photo && !/^image\/(png|jpeg|webp)$/.test(file.mime_type))) return null;
  if (file.file_size > maxBytes) return null;
  return file.file_id;
}

async function downloadImage(api, token, id) {
  const file = await api.getFile(id);
  if (!file.file_path || file.file_size > maxBytes) throw new Error('Invalid image');
  const response = await fetch('https://api.telegram.org/file/bot' + token + '/' + file.file_path, {
    signal: AbortSignal.timeout(30_000),
    redirect: 'error',
  });
  if (!response.ok || !response.body) throw new Error('Download failed');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Image too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

export { getImage, downloadImage };
