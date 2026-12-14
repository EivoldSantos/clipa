// Pure X/Twitter helpers (no React Native imports) so they can be tested with plain Node.
import { type Quality, sortByQuality, type Variant } from './tiktok.ts';

export class TwitterError extends Error {}

export type XMedia = { id: string; author: string; description: string; videos: string[][] };

export function isTwitterHost(host: string): boolean {
  return /^(?:(?:www|mobile)\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx|fixvx)\.com$/.test(host.toLowerCase().replace(/\.$/, ''));
}

export function tweetIdFrom(raw: string): string {
  let value = raw.trim();
  const found = value.match(/https?:\/\/\S+/i);
  if (found) value = found[0];
  if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TwitterError('Link inválido.');
  }
  if (!isTwitterHost(url.hostname) || url.username || url.password) throw new TwitterError('Cole o link de um post do X.');
  const id = url.pathname.match(/\/status(?:es)?\/(\d{5,25})/)?.[1];
  if (!id) throw new TwitterError('Cole o link de um post do X (o endereço tem /status/).');
  return id;
}

// One address per post, so the history recognises it whatever app or mirror shared it.
export const normalizeTwitterUrl = (raw: string) => `https://x.com/i/status/${tweetIdFrom(raw)}`;

// Token the public embed widget sends (same formula as Vercel's open-source react-tweet).
export function syndicationToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
}

type RawVariant = { url?: unknown; bitrate?: unknown; content_type?: unknown };

// MP4 variants only (the m3u8 one is a playlist); resolution comes from the /vid/.../1280x720/ path.
function orderVariants(variants: RawVariant[], quality: Quality): string[] {
  const list: Variant[] = [];
  for (const v of variants) {
    if (typeof v?.url !== 'string' || !v.url.startsWith('https://') || v.content_type !== 'video/mp4') continue;
    const size = v.url.match(/\/(\d+)x(\d+)\//);
    list.push({ urls: [v.url], pixels: size ? Number(size[1]) * Number(size[2]) : 0, bitrate: Number(v.bitrate) || 0, h265: false });
  }
  return [...new Set(sortByQuality(list, quality).flatMap((v) => v.urls))];
}

function finish(id: string, author: string, description: string, videos: string[][]): XMedia {
  const found = videos.filter((urls) => urls.length);
  if (!found.length) throw new TwitterError('Esse post não tem vídeo.');
  return { id, author, description, videos: found };
}

// cdn.syndication.twimg.com/tweet-result: mediaDetails[].video_info.variants
export function extractSyndicationMedia(data: any, quality: Quality = 'max'): XMedia {
  if (!data || data.__typename === 'TweetTombstone' || !data.id_str) throw new TwitterError('Post indisponível para visitantes.');
  const media: any[] = Array.isArray(data.mediaDetails) ? data.mediaDetails : [];
  const videos = media
    .filter((m) => m?.type === 'video' || m?.type === 'animated_gif')
    .map((m) => orderVariants(m.video_info?.variants ?? [], quality));
  return finish(String(data.id_str), String(data.user?.screen_name ?? ''), String(data.text ?? ''), videos);
}

// api.fxtwitter.com/status/{id}: tweet.media.videos[] with variants (or a single url for GIFs)
export function extractFxMedia(data: any, quality: Quality = 'max'): XMedia {
  const tweet = data?.tweet;
  if (!tweet) throw new TwitterError(`FxTwitter não encontrou o post${data?.message ? ` (${data.message})` : ''}.`);
  const videos = (Array.isArray(tweet.media?.videos) ? tweet.media.videos : []).map((v: any) => {
    const ordered = orderVariants(Array.isArray(v?.variants) ? v.variants : [], quality);
    return ordered.length ? ordered : typeof v?.url === 'string' && v.url.startsWith('https://') ? [v.url] : [];
  });
  return finish(String(tweet.id ?? ''), String(tweet.author?.screen_name ?? ''), String(tweet.text ?? ''), videos);
}
