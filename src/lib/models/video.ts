import { CDN_THUMBNAIL_URL, CDN_VIDEO_URL } from '@/constants/api';

export type FeedVideo = {
  uuid: string;
  title: string;
  description: string;
  filePath: string;
  cdnUrl: string;
  thumbnailUrl: string;
  upvotes: number;
  downvotes: number;
  username: string;
  questUuid: string;
  questTitle: string;
  questDescription: string;
  liked: boolean;
  disliked: boolean;
};

function basename(path: string) {
  const cleaned = path.split('?')[0];
  const parts = cleaned.split('/');
  return parts[parts.length - 1] || cleaned;
}

function ensureMp4(name: string) {
  if (!name) return 'default_video.mp4';
  return name.includes('.') ? name : `${name}.mp4`;
}

function isPresignedStorageUrl(url: string) {
  return /[?&]X-Amz-(Algorithm|Credential|Signature)=/i.test(url);
}

function stripExtension(name: string) {
  const base = basename(name);
  const idx = base.lastIndexOf('.');
  return idx > 0 ? base.slice(0, idx) : base;
}

export function parseFeedVideo(json: Record<string, unknown>): FeedVideo {
  let filePath = '';
  if (typeof json.filePath === 'string' && json.filePath.length > 0) {
    filePath = json.filePath;
  } else if (typeof json.videoUrl === 'string' && json.videoUrl.length > 0) {
    // video-service sends no filePath, only a storage URL. Its file name carries the
    // real extension; guessing <uuid>.mp4 404s every .mov (iPhone) upload on the CDN.
    filePath = basename(json.videoUrl);
  } else if (typeof json.uuid === 'string' && json.uuid.length > 0) {
    filePath = ensureMp4(json.uuid);
  } else if (typeof json.videoId === 'string' && json.videoId.length > 0) {
    filePath = ensureMp4(json.videoId);
  } else {
    filePath = 'default_video.mp4';
  }

  const filename = ensureMp4(basename(filePath));
  const uuid =
    (typeof json.uuid === 'string' && json.uuid) ||
    (typeof json.videoId === 'string' && json.videoId) ||
    stripExtension(filename);

  // video-service returns presigned storage URLs (an internal host browsers cannot
  // reach, carrying an access key id); only a public URL is worth keeping.
  const rawThumb =
    (typeof json.thumbnail === 'string' && json.thumbnail) ||
    (typeof json.thumbnailUrl === 'string' && json.thumbnailUrl) ||
    '';
  const explicitThumb = isPresignedStorageUrl(rawThumb) ? '' : rawThumb;
  const explicitCdn =
    (typeof json.cdnUrl === 'string' && json.cdnUrl) ||
    (typeof json.url === 'string' && json.url) ||
    '';

  const quest = (json.quest as Record<string, unknown> | undefined) ?? undefined;

  return {
    uuid,
    title: String(json.title ?? ''),
    description: String(json.description ?? ''),
    filePath,
    cdnUrl: explicitCdn || `${CDN_VIDEO_URL}/${filename}`,
    thumbnailUrl: explicitThumb || `${CDN_THUMBNAIL_URL}/${stripExtension(filename)}.jpg`,
    upvotes: Number(json.upVotes ?? 0) || 0,
    downvotes: Number(json.downVotes ?? 0) || 0,
    username: String(json.username ?? 'Unknown'),
    questUuid: String(quest?.uuid ?? json.questUuid ?? 'NONE'),
    questTitle: String(quest?.title ?? json.questTitle ?? 'NONE'),
    questDescription: String(quest?.description ?? 'NONE'),
    liked: Boolean(json.likedByUser ?? json.liked),
    disliked: Boolean(json.dislikedByUser ?? json.disliked),
  };
}
