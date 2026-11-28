export interface CompressedImage {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 data URL
  previewUrl: string;
}

export async function processImageFile(file: File, maxDimension = 1800): Promise<CompressedImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Invalid image file: ${file.name}`));
    image.src = dataUrl;
  });

  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const scale = Math.min(1, maxDimension / Math.max(width, height));

  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      data: dataUrl,
      previewUrl: dataUrl,
    };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const compressedUrl = canvas.toDataURL('image/jpeg', 0.9);
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    mimeType: 'image/jpeg',
    data: compressedUrl,
    previewUrl: compressedUrl,
  };
}
