import { supabase } from '@/integrations/supabase/client';
import { sanitizeFileName } from '@/utils/validators';

export type PrivateBucket =
  | 'company-assets'
  | 'project-files'
  | 'task-files'
  | 'document-files'
  | 'vault-files';

export async function uploadPrivateFile(
  bucket: PrivateBucket,
  folderId: string,
  file: File
): Promise<string> {
  const safeName = `${Date.now()}_${sanitizeFileName(file.name)}`;
  const path = `${folderId}/${safeName}`;

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || undefined,
  });

  if (error) {
    throw new Error(`No se pudo subir el archivo: ${error.message}`);
  }
  return path;
}

export async function getSignedFileUrl(
  bucket: PrivateBucket,
  storagePath: string,
  expiresInSeconds = 3600
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(`No se pudo obtener enlace temporal seguro: ${error?.message ?? ''}`);
  }
  return data.signedUrl;
}

export async function deletePrivateFile(
  bucket: PrivateBucket,
  storagePath: string
): Promise<void> {
  const { error } = await supabase.storage.from(bucket).remove([storagePath]);
  if (error) {
    throw new Error(`No se pudo eliminar el archivo: ${error.message}`);
  }
}

async function blobToPdfImageAsset(
  data: Blob
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' | 'WEBP' } | null> {
  const mime = data.type.toLowerCase();
  if (mime.includes('svg')) {
    // Convert SVG to PNG via offscreen canvas for jsPDF compatibility
    const text = await data.text();
    const svgBlob = new Blob([text], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const dataUrl = await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width || 240;
        canvas.height = img.height || 240;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
    return dataUrl ? { dataUrl, format: 'PNG' } : null;
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Error leyendo imagen'));
    reader.readAsDataURL(data);
  });

  const format = mime.includes('png') ? 'PNG' : mime.includes('webp') ? 'WEBP' : 'JPEG';
  return { dataUrl, format };
}

export async function fetchUrlAsDataUrl(
  url: string
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' | 'WEBP' } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await blobToPdfImageAsset(blob);
  } catch {
    return null;
  }
}

export async function fetchStorageImageAsDataUrl(
  bucket: PrivateBucket,
  storagePath: string
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' | 'WEBP' } | null> {
  try {
    const { data, error } = await supabase.storage.from(bucket).download(storagePath);
    if (error || !data) return null;
    return await blobToPdfImageAsset(data);
  } catch {
    return null;
  }
}
