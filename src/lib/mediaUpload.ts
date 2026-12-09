import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

export interface MediaUploadOptions {
  maxDimension: number;
  quality?: number;
  isPublic?: boolean;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(1, Math.floor((base64.length * 3) / 4) - padding);
}

/**
 * Resizes and compresses a user-selected image in the browser using HTML5 Canvas,
 * persists it under `/portfolios/{uid}/mediaAssets/{assetId}` in Firestore,
 * and returns the clean origin-relative `/api/media/:uid/:assetId` URL.
 */
export async function compressAndUploadPortfolioImage(
  file: File,
  options: MediaUploadOptions = { maxDimension: 1200, quality: 0.82, isPublic: true },
): Promise<{ url: string; sizeBytes: number; mimeType: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to upload images directly to your portfolio.');
  }

  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
  if (!allowedTypes.has(file.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Selected image must be smaller than 10 MB.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const scale = Math.min(1, options.maxDimension / Math.max(img.width, img.height, 1));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Use WebP when supported and compact, falling back to JPEG if needed to fit Firestore size budget
  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let quality = options.quality ?? 0.82;
  let dataUrl = canvas.toDataURL('image/webp', quality);
  if (!dataUrl.startsWith('data:image/webp')) {
    mimeType = 'image/jpeg';
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  let base64 = dataUrl.split(',')[1] || '';
  while (estimateBase64Bytes(base64) > 195_000 && quality > 0.35) {
    quality = Math.max(0.35, quality - 0.12);
    dataUrl = canvas.toDataURL(mimeType, quality);
    base64 = dataUrl.split(',')[1] || '';
  }

  const sizeBytes = estimateBase64Bytes(base64);
  if (sizeBytes > 205_000 || base64.length > 278_000) {
    throw new Error('Image remains too detailed after compression. Please pick a smaller image.');
  }

  const assetId = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `portfolios/${user.uid}/mediaAssets/${assetId}`;

  try {
    await setDoc(doc(db, 'portfolios', user.uid, 'mediaAssets', assetId), {
      ownerId: user.uid,
      mimeType,
      dataBase64: base64,
      sizeBytes,
      isPublic: options.isPublic !== false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  return {
    url: `/api/media/${user.uid}/${assetId}`,
    sizeBytes,
    mimeType,
  };
}
