export interface CompressedImage {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 data URL
  previewUrl: string;
  isPdf?: boolean;
  sizeLabel?: string;
}

const MAX_PDF_BYTES = 20 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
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

export async function processQuestionFile(file: File, maxDimension = 1800): Promise<CompressedImage> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(
        `PDF "${file.name}" (${formatFileSize(file.size)}) exceeds the 20 MB limit. Please upload a smaller chapter PDF.`,
      );
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsDataURL(file);
    });

    return {
      id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      mimeType: 'application/pdf',
      data: dataUrl,
      previewUrl: '',
      isPdf: true,
      sizeLabel: formatFileSize(file.size),
    };
  }

  return processImageFile(file, maxDimension);
}
