// src/services/storage.ts
import { app } from '../config/cloudbase';

const TCB_STORAGE_DOMAIN = '6c6f-loveapp-d0gwjimribc470041-1423004109.tcb.qcloud.la';

export interface UploadedFile {
  url: string;
  cloudPath: string;
  fileId: string;
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

function safeExtension(value?: string): string | undefined {
  const ext = value?.split('?')[0]?.split('#')[0]?.replace(/^\./, '').toLowerCase();
  if (!ext || ext.length > 8 || !/^[a-z0-9]+$/.test(ext)) return undefined;
  return ext === 'jpeg' ? 'jpg' : ext;
}

function extensionFromUri(uri: string): string | undefined {
  const filename = uri.split('/').pop();
  if (!filename?.includes('.')) return undefined;
  return safeExtension(filename.split('.').pop());
}

/**
 * Upload a local image URI to TCB Cloud Storage.
 * Returns a permanent public URL (bucket is set to public read).
 */
export async function uploadImage(uri: string, folder: string): Promise<string> {
  return (await uploadFile(uri, folder)).url;
}

export async function uploadFile(uri: string, folder: string, preferredExtension?: string): Promise<UploadedFile> {
  // Fetch the file as a blob so TCB SDK can handle it in React Native
  const response = await fetch(uri);
  const blob = await response.blob();
  const ext = safeExtension(preferredExtension)
    || extensionFromUri(uri)
    || MIME_EXTENSIONS[blob.type]
    || 'bin';
  const cloudPath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const result: any = await app.uploadFile({
    cloudPath,
    filePath: blob as any,
  });

  return {
    url: `https://${TCB_STORAGE_DOMAIN}/${cloudPath}`,
    cloudPath,
    fileId: result?.fileID || result?.fileId || '',
  };
}

export async function deleteFiles(fileIds: string[]): Promise<void> {
  const valid = fileIds.filter(Boolean);
  if (valid.length === 0) return;
  try {
    await (app as any).deleteFile({ fileList: valid });
  } catch {
    // A failed storage cleanup must not bring back a photo deleted by its owner.
  }
}
