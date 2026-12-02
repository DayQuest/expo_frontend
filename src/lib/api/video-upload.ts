import { Platform } from 'react-native';

import { VIDEO_API_URL } from '@/constants/api';
import { StreakService } from '@/lib/api/streak-service';
import { AuthService } from '@/lib/auth/auth-service';
import { serializeSegments, type VideoEdit } from '@/lib/edit';
import { tSync } from '@/lib/i18n';
import { logger } from '@/lib/logger';
import { getWebFile } from '@/lib/web-file-store';

const UPLOAD_URL = `${VIDEO_API_URL}/upload`;
const MAX_FILE_SIZE_MB = 100;
const ALLOWED_EXTENSIONS = ['mp4', 'mov', 'avi', 'temp', 'm4v', 'webm'];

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
  if (ext === 'webm') return 'video/webm';
  return 'video/mp4';
}

/**
 * Multipart upload with XHR progress.
 * Omit JSON Content-Type so the runtime sets the multipart boundary.
 */
export async function uploadVideo(
  videoUri: string,
  title: string,
  description: string,
  options?: {
    fileName?: string;
    fileSize?: number | null;
    hashtags?: string[];
    // Daily quest bind when known
    questUuid?: string | null;
    // Shown under the video in the feed
    questTitle?: string | null;
    /** Friend group to post into; the server pins it to the group's quest of today. */
    groupId?: string | null;
    /** Parts to keep and mute flag; the CDN worker cuts the video with it. */
    edit?: VideoEdit | null;
    onProgress?: ProgressCallback;
  },
): Promise<UploadResult> {
  const fileName = options?.fileName || videoUri.split('/').pop() || 'quest.mp4';
  const ext = extensionOf(videoUri, fileName);

  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      status: 'failed',
      errorMessage: tSync('upload.invalidFormat', { formats: ALLOWED_EXTENSIONS.join(', ') }),
    };
  }

  if (options?.fileSize && options.fileSize > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return {
      status: 'failed',
      errorMessage: tSync('upload.fileTooLarge', { maxMb: MAX_FILE_SIZE_MB }),
    };
  }

  const token = await AuthService.getUserToken();
  const questUuid = String(options?.questUuid ?? '').trim();
  const uploadName = fileName.includes('.') ? fileName : `${fileName}.${ext || 'mp4'}`;
  const formData = new FormData();
  formData.append('title', title.trim());
  formData.append('description', description.trim());

  if (Platform.OS === 'web') {
    let webBlob: Blob | undefined = getWebFile(videoUri);
    if (!webBlob) {
      try {
        const fetched = await fetch(videoUri);
        if (fetched.ok) webBlob = await fetched.blob();
      } catch {
        // Fall through to failure below
      }
    }
    if (!webBlob) {
      return {
        status: 'failed',
        errorMessage: tSync('upload.webFileMissing'),
      };
    }
    formData.append('file', webBlob, uploadName);
  } else {
    formData.append('file', {
      uri: videoUri,
      name: uploadName,
      type: guessMime(ext),
    } as unknown as Blob);
  }

  // Quest bind when known
  if (questUuid && questUuid !== 'NONE') {
    formData.append('questUuid', questUuid);
    const questTitle = String(options?.questTitle ?? '').trim();
    if (questTitle) formData.append('questTitle', questTitle);
  }

  const groupId = String(options?.groupId ?? '').trim();
  if (groupId) formData.append('groupUuid', groupId);

  if (options?.edit) {
    if (options.edit.segments.length > 0) {
      formData.append('segments', serializeSegments(options.edit.segments));
    }
    if (options.edit.muted) formData.append('mute', 'true');
  }

  for (const tag of options?.hashtags ?? []) {
    const cleaned = tag.trim();
    if (cleaned) formData.append('hashtags', cleaned);
  }

  logger.info('upload', 'Starting video upload', {
    url: UPLOAD_URL,
    title: title.trim(),
    questUuid: questUuid || '(missing)',
    hashtags: options?.hashtags ?? [],
    fileName,
  });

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
      if (xhr.status === 200 || xhr.status === 201) {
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
        logger.info('upload', 'Video upload succeeded', { status: xhr.status, videoId });
        // A quest upload is the day's activity: nothing else records it, so without
        // this call the streak never moves. A failure here must not fail the upload.
        if (questUuid && questUuid !== 'NONE') {
          StreakService.recordActivity()
            .catch((err: unknown) => {
              logger.warn('upload', 'Recording streak activity failed', { error: String(err) });
            })
            .finally(() => resolve({ videoId, status: 'completed' }));
          return;
        }
        resolve({ videoId, status: 'completed' });
        return;
      }

      let errorMessage = tSync('upload.failedStatus', { status: xhr.status });
      try {
        const data = JSON.parse(xhr.responseText);
        if (data?.message) errorMessage = String(data.message);
      } catch {
        if (xhr.responseText) errorMessage = xhr.responseText;
      }
      logger.warn('upload', 'Video upload failed', { status: xhr.status, errorMessage });
      resolve({
        status: 'failed',
        statusCode: xhr.status,
        errorMessage,
      });
    };

    xhr.onerror = () => {
      logger.error('upload', 'Network error during video upload');
      resolve({
        status: 'failed',
        errorMessage: tSync('upload.networkError'),
      });
    };

    xhr.send(formData);
  });
}
