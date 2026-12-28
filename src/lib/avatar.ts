const SIZE = 256;
const MAX_CHARS = 80_000;

/** Crops a photo to a centred square and shrinks it in the browser, so only a small copy is uploaded. */
export async function readAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error('That file is not a picture this browser can open. Try a JPG or PNG.'); });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const context = canvas.getContext('2d');
    if (!side || !context) throw new Error('That picture could not be read. Try a different one.');
    context.fillStyle = '#1b1524';
    context.fillRect(0, 0, SIZE, SIZE);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    for (const quality of [0.88, 0.75, 0.6, 0.4]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= MAX_CHARS) return data;
    }
    throw new Error('That picture is too detailed to store. Try a different one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
