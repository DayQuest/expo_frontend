import { CDN_VIDEO_URL } from '../constants/api';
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
