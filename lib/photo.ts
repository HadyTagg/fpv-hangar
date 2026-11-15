export async function preparePhoto(file: File): Promise<string> {
 if (file.size > 20_000_000) throw new Error('Choose an image smaller than 20 MB.');
 const url = URL.createObjectURL(file);
 try {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to prepare this photo.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // WebP and the PNG fallback both preserve alpha.
  const result = canvas.toDataURL('image/webp', 0.92);
  if (result.length > 1_500_000) throw new Error('This image is too detailed to save. Choose a smaller image.');
  return result;
 } catch (error) {
  if (error instanceof Error && error.message.includes('image')) throw error;
  throw new Error('Unable to read this photo. Choose a PNG, WebP or JPEG image.');
 } finally {
  URL.revokeObjectURL(url);
 }
}
