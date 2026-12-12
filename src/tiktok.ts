// Pure parsing helpers (no React Native imports) so they can be tested with plain Node.

export class TikTokError extends Error {}

export function normalizeTikTokUrl(raw: string): string {
  let value = raw.trim().replace(/^[<"']+|[>"']+$/g, '');
  // Share sheets often paste "caption text https://vm.tiktok.com/xyz/"
  const found = value.match(/https?:\/\/\S+/i);
  if (found) value = found[0];
  if (!value) throw new TikTokError('Cole um link do TikTok.');
  if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TikTokError('Link inválido.');
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!(host === 'tiktok.com' || host.endsWith('.tiktok.com')) || url.username || url.password) {
    throw new TikTokError('Cole um link público do TikTok (www.tiktok.com ou vm.tiktok.com).');
  }
  url.protocol = 'https:';
  return url.toString();
}

export function videoIdFrom(url: string): string {
  return url.match(/\/video\/(\d+)/)?.[1] ?? String(Date.now());
}

export type VideoInfo = { id: string; author: string; description: string; urls: string[] };

// Reads the same page JSON the analysed APK used: __UNIVERSAL_DATA_FOR_REHYDRATION__ -> video.playAddr / bitrateInfo.
export function extractVideoInfo(html: string): VideoInfo {
  const match = html.match(
    /<script\b[^>]*\bid\s*=\s*["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script\s*>/i,
  );
  if (!match) throw new TikTokError('A página não trouxe os dados do vídeo (privado, removido ou bloqueado).');
  let item: any;
  try {
    const scope = JSON.parse(match[1])['__DEFAULT_SCOPE__'];
    // Desktop page uses webapp.video-detail; the mobile (iPhone UA) share page uses webapp.reflow.video.detail.
    const detail = scope['webapp.video-detail'] ?? scope['webapp.reflow.video.detail'];
    item = detail?.itemInfo?.itemStruct;
  } catch {
    item = undefined;
  }
  const video = item?.video;
  if (!video) throw new TikTokError('Não encontrei o vídeo nessa página.');

  // h264 first: plays everywhere. h265 kept as fallback.
  const h264: string[] = [];
  const h265: string[] = [];
  if (typeof video.playAddr === 'string' && video.playAddr) h264.push(video.playAddr);
  for (const variant of Array.isArray(video.bitrateInfo) ? video.bitrateInfo : []) {
    const list: unknown[] = variant?.PlayAddr?.UrlList ?? [];
    const target = String(variant?.CodecType ?? '').startsWith('h265') ? h265 : h264;
    for (const u of list) if (typeof u === 'string' && u) target.push(u);
  }
  const urls = [...new Set([...h264, ...h265])].filter((u) => u.startsWith('https://'));
  if (!urls.length) throw new TikTokError('O TikTok não forneceu URL de vídeo nessa página.');

  return {
    id: String(item.id ?? ''),
    author: String(item.author?.uniqueId ?? ''),
    description: String(item.desc ?? ''),
    urls,
  };
}

// --- SSSTik fallback (same flow as resolve_ssstik in baixar_tiktok_sem_marca.py) ---

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function tagAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

export function absoluteUrl(value: string, base: string): string {
  const url = new URL(decodeEntities(value.trim()), base);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new TikTokError('Resolvedor devolveu URL inválida.');
  url.protocol = 'https:';
  return url.toString();
}

export function extractSsstikToken(homeHtml: string): string {
  const m = homeHtml.match(/\bs_tt\s*=\s*(['"])(.*?)\1/s);
  if (!m) throw new TikTokError('SSSTik não retornou o token do formulário.');
  return m[2];
}

export type SsstikLinks = { hdEndpoint?: string; hdToken?: string; links: string[] };

export function extractSsstikLinks(resultHtml: string, base = 'https://ssstik.io/'): SsstikLinks {
  let hdToken: string | undefined;
  for (const m of resultHtml.matchAll(/<input\b[^>]*>/gi)) {
    const a = tagAttrs(m[0]);
    if ((a.name ?? '').toLowerCase() === 'tt' && a.value) hdToken = a.value.trim();
  }
  let hdEndpoint: string | undefined;
  const links: string[] = [];
  for (const m of resultHtml.matchAll(/<a\b[^>]*>/gi)) {
    const a = tagAttrs(m[0]);
    const cls = (a.class ?? '').toLowerCase();
    if (!hdEndpoint && a['data-directurl'] && ((a.id ?? '').toLowerCase() === 'hd_download' || cls.includes('without_watermark_hd'))) {
      hdEndpoint = absoluteUrl(a['data-directurl'], base);
    } else if (cls.includes('without_watermark') && !cls.includes('without_watermark_hd') && !cls.includes('music') && a.href) {
      links.push(absoluteUrl(a.href, base));
    }
  }
  if (!hdToken && hdEndpoint) {
    // Python fallback: token is the part of ?url= before "=="
    const original = new URL(hdEndpoint).searchParams.get('url') ?? '';
    hdToken = original.split('==')[0] || undefined;
  }
  return { hdEndpoint, hdToken, links: [...new Set(links)] };
}

// MP4 files carry "ftyp" in the first box header.
export function looksLikeMp4(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, 64);
  for (let i = 0; i + 4 <= head.length; i++) {
    if (head[i] === 0x66 && head[i + 1] === 0x74 && head[i + 2] === 0x79 && head[i + 3] === 0x70) return true;
  }
  return false;
}
