import { CDN_THUMBNAIL_URL, CDN_VIDEO_URL } from '../constants/api';
import { parseFeedVideo } from '../lib/models/video';

describe('parseFeedVideo video URL', () => {
  it('keeps the stored .mov extension from videoUrl so iPhone uploads play', () => {
    const video = parseFeedVideo({
      uuid: '9bef8b8d-f801-4196-aa2a-751b3e01a07f',
      videoUrl:
        'http://minio:9000/videos/9bef8b8d-f801-4196-aa2a-751b3e01a07f.mov?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=86400',
    });

    expect(video.cdnUrl).toBe(`${CDN_VIDEO_URL}/9bef8b8d-f801-4196-aa2a-751b3e01a07f.mov`);
    expect(video.uuid).toBe('9bef8b8d-f801-4196-aa2a-751b3e01a07f');
  });

  it('still falls back to <uuid>.mp4 when no path or URL is given', () => {
    const video = parseFeedVideo({ uuid: 'abc' });
    expect(video.cdnUrl).toBe(`${CDN_VIDEO_URL}/abc.mp4`);
  });
});

describe('parseFeedVideo fields from video-service', () => {
  const base = {
    uuid: 'v1',
    videoUrl: 'http://minio:9000/videos/v1.mp4?X-Amz-Credential=minioadmin%2F2026',
    thumbnailUrl: 'http://minio:9000/thumbnails/v1.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256',
  };

  it('builds the thumbnail from the CDN instead of an internal storage URL (UX-003)', () => {
    const video = parseFeedVideo(base);
    expect(video.thumbnailUrl).toBe(`${CDN_THUMBNAIL_URL}/v1.jpg`);
  });

  it('keeps an explicit public thumbnail URL', () => {
    const video = parseFeedVideo({ ...base, thumbnailUrl: 'https://cdn.example.com/thumbnails/v1.jpg' });
    expect(video.thumbnailUrl).toBe('https://cdn.example.com/thumbnails/v1.jpg');
  });

  it('reads likedByUser / dislikedByUser so your vote shows after a reload (UX-013)', () => {
    expect(parseFeedVideo({ ...base, likedByUser: true }).liked).toBe(true);
    expect(parseFeedVideo({ ...base, dislikedByUser: true }).disliked).toBe(true);
    expect(parseFeedVideo(base).liked).toBe(false);
  });

  it('reads the flat questTitle (UX-018) and the username (UX-002)', () => {
    const video = parseFeedVideo({ ...base, questTitle: 'Buy just one grape', username: 'luca' });
    expect(video.questTitle).toBe('Buy just one grape');
    expect(video.username).toBe('luca');
  });
});
