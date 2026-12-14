import { normalizeTikTokUrl } from './tiktok.ts';
import { isTwitterHost, normalizeTwitterUrl } from './twitter.ts';

export type Site = 'tiktok' | 'x';

// Picks the network from the first URL in the text (share sheets add captions around it).
export function detectLink(raw: string): { site: Site; url: string } {
  const first = raw.match(/https?:\/\/\S+/i)?.[0] ?? raw.trim();
  let host = '';
  try {
    host = new URL(/^https?:\/\//i.test(first) ? first : `https://${first}`).hostname;
  } catch {
    // falls through to the TikTok parser, which reports the error
  }
  if (isTwitterHost(host)) return { site: 'x', url: normalizeTwitterUrl(first) };
  if (/(^|\.)tiktok\.com\.?$/i.test(host)) return { site: 'tiktok', url: normalizeTikTokUrl(first) };
  if (!first) throw new Error('Cole um link do TikTok ou do X.');
  throw new Error('Link não suportado. Cole um link do TikTok ou do X.');
}
