import { API_BASE_URL } from '@/constants/api';
import { AuthService } from '@/lib/auth/auth-service';

const UPLOAD_URL = `${API_BASE_URL}/api/videos/upload`;
const MAX_FILE_SIZE_MB = 100;
const ALLOWED_EXTENSIONS = ['mp4', 'mov', 'avi', 'temp', 'm4v'];

export type UploadStatus = 'uploading' | 'processing' | 'completed' | 'failed';

export type UploadResult = {
  videoId?: string;
  errorMessage?: string;
  statusCode?: number;
  status: UploadStatus;
};

export type ProgressCallback = (progress: number) => void;

function extensionOf(uri: string, fileName?: string) {
  const source = (fileName || uri).split('?')[0];
  const parts = source.split('.');
  return (parts[parts.length - 1] || '').toLowerCase();
}

function guessMime(ext: string) {
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'avi') return 'video/x-msvideo';
  if (ext === 'm4v') return 'video/x-m4v';
  return 'video/mp4';
}

/**
 * Multipart upload mirroring Flutter VideoUploader (Dio → XHR for progress).
 * Does not send Content-Type: application/json — boundary must be set by runtime.
 */
export async function uploadVideo(
  videoUri: string,
  title: string,
  description: string,
  options?: {
    fileName?: string;
    fileSize?: number | null;
    hashtags?: string[];
    /** Daily quest being completed — required for server-side quest binding. */
    questUuid?: string | null;
    onProgress?: ProgressCallback;
  },
): Promise<UploadResult> {
  const fileName = options?.fileName || videoUri.split('/').pop() || 'quest.mp4';
  const ext = extensionOf(videoUri, fileName);

  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      status: 'failed',
      errorMessage: `Invalid file format. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`,
    };
  }

  if (options?.fileSize && options.fileSize > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return {
      status: 'failed',
      errorMessage: `File exceeds maximum size of ${MAX_FILE_SIZE_MB}MB`,
    };
  }

  const token = await AuthService.getUserToken();
  const questUuid = String(options?.questUuid ?? '').trim();
  const formData = new FormData();
  formData.append('title', title.trim());
  formData.append('description', description.trim());
  formData.append('file', {
    uri: videoUri,
    name: fileName.includes('.') ? fileName : `${fileName}.${ext || 'mp4'}`,
    type: guessMime(ext),
  } as unknown as Blob);

  // Bind video to the daily quest being completed (Flutter omits this; server may
  // also infer from the user's assigned quest — we send it explicitly when known).
  if (questUuid && questUuid !== 'NONE') {
    formData.append('questUuid', questUuid);
  }

  for (const tag of options?.hashtags ?? []) {
    const cleaned = tag.trim();
    if (cleaned) formData.append('hashtags', cleaned);
  }

  if (__DEV__) {
    console.log('[upload]', {
      url: UPLOAD_URL,
      title: title.trim(),
      questUuid: questUuid || '(missing)',
      hashtags: options?.hashtags ?? [],
      fileName,
    });
  }

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', UPLOAD_URL);
    xhr.setRequestHeader('Authorization', `Bearer ${token ?? ''}`);

    xhr.upload.onprogress = (event) => {
      if (!options?.onProgress || !event.lengthComputable || event.total <= 0) return;
      options.onProgress(Math.min(event.loaded / event.total, 0.9));
    };

    xhr.onload = () => {
      options?.onProgress?.(1);
      if (xhr.status === 200) {
        let videoId: string | undefined = 'success';
        try {
          const data = JSON.parse(xhr.responseText);
          if (data && typeof data === 'object' && data.uuid) {
            videoId = String(data.uuid);
          } else if (String(xhr.responseText).trim() === 'Uploaded') {
            videoId = 'success';
          }
        } catch {
          if (String(xhr.responseText).trim() === 'Uploaded') {
            videoId = 'success';
          }
        }
        resolve({ videoId, status: 'completed' });
        return;
      }

      let errorMessage = `Upload failed with status ${xhr.status}`;
      try {
        const data = JSON.parse(xhr.responseText);
        if (data?.message) errorMessage = String(data.message);
      } catch {
        if (xhr.responseText) errorMessage = xhr.responseText;
      }
      resolve({
        status: 'failed',
        statusCode: xhr.status,
        errorMessage,
      });
    };

    xhr.onerror = () => {
      resolve({
        status: 'failed',
        errorMessage: 'Network error during upload',
      });
    };

    xhr.send(formData);
  });
}
