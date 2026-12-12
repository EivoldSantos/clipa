import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import {
  absoluteUrl,
  extractSsstikLinks,
  extractSsstikToken,
  extractVideoInfo,
  looksLikeMp4,
  normalizeTikTokUrl,
  TikTokError,
  videoIdFrom,
} from './tiktok';

// iPhone UA matters: with a desktop UA TikTok serves a ~1.5 KB bot-check page without the video JSON.
const USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAX_BYTES = 300 * 1024 * 1024;
const SSSTIK = 'https://ssstik.io';

export type SaveResult = { link: string; videoId: string; author: string; description: string; bytes: number; source: string };

// Logs go to the Metro terminal (Expo Go forwards console.*) and to the browser console on web.
const log = (...args: unknown[]) => console.log('[saver]', ...args);

// Some platforms hand back the 301 from vt.tiktok.com instead of following it; follow it here.
async function fetchFollow(url: string, init: RequestInit = {}): Promise<Response> {
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(current, { ...init, headers: { 'User-Agent': USER_AGENT, ...(init.headers as object) } });
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) return res;
    log('redirect', res.status, '->', location);
    current = absoluteUrl(location, current);
  }
  throw new TikTokError('Redirecionamentos demais.');
}

// The page request sets tt_chain_token cookies; the CDN rejects the video without them.
// RN fetch keeps cookies in the shared native store (NSHTTPCookieStorage / OkHttp jar), so both
// requests must go through fetch rather than a separate downloader.
async function resolveDirect(pageUrl: string) {
  const page = await fetchFollow(pageUrl, { headers: { Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.8' } });
  log('página:', page.status, 'url final:', page.url);
  if (!page.ok) throw new TikTokError(`TikTok respondeu HTTP ${page.status}.`);
  const html = await page.text();
  log('html recebido:', html.length, 'caracteres');
  const info = extractVideoInfo(html);
  log('vídeo', info.id, 'de @' + info.author, '-', info.urls.length, 'URL(s)');
  return info;
}

// shortcut: scrapes ssstik.io's form like the Python script; breaks if they change their HTML.
async function resolveSsstik(pageUrl: string): Promise<string[]> {
  const home = await fetchFollow(`${SSSTIK}/en`, { headers: { Accept: 'text/html,*/*;q=0.8', Referer: `${SSSTIK}/en` } });
  if (!home.ok) throw new TikTokError(`SSSTik respondeu HTTP ${home.status}.`);
  const token = extractSsstikToken(await home.text());

  const res = await fetchFollow(`${SSSTIK}/abc?url=dl`, {
    method: 'POST',
    headers: {
      Accept: '*/*',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'HX-Current-URL': `${SSSTIK}/en`,
      'HX-Request': 'true',
      'HX-Target': 'target',
      'HX-Trigger': '_gcaptcha_pt',
      Origin: SSSTIK,
      Referer: `${SSSTIK}/en`,
    },
    body: new URLSearchParams({ id: pageUrl, locale: 'en', tt: token }).toString(),
  });
  if (!res.ok) throw new TikTokError(`SSSTik respondeu HTTP ${res.status}.`);
  const found = extractSsstikLinks(await res.text(), `${SSSTIK}/`);
  log('ssstik: hd', !!found.hdEndpoint, 'links', found.links.length);

  const candidates: string[] = [];
  if (found.hdEndpoint) {
    let hd = found.hdEndpoint;
    if (found.hdToken) {
      try {
        const r = await fetchFollow(found.hdEndpoint, {
          method: 'POST',
          headers: {
            Accept: '*/*',
            'Content-Type': 'application/x-www-form-urlencoded',
            'HX-Current-URL': `${SSSTIK}/`,
            'HX-Request': 'true',
            'HX-Target': 'hd_download',
            'HX-Trigger': 'hd_download',
            Origin: SSSTIK,
            Referer: `${SSSTIK}/`,
          },
          body: new URLSearchParams({ tt: found.hdToken }).toString(),
        });
        const redirect = r.headers.get('hx-redirect');
        if (redirect) hd = absoluteUrl(redirect, `${SSSTIK}/`);
        else if (r.url && r.url !== found.hdEndpoint) hd = r.url;
      } catch (e) {
        log('ssstik hd falhou:', e);
      }
    }
    candidates.push(hd);
  }
  candidates.push(...found.links);
  const unique = [...new Set(candidates)];
  if (!unique.length) throw new TikTokError('SSSTik não retornou link sem marca.');
  return unique;
}

async function downloadFirst(urls: string[], referer: string, label: string): Promise<Uint8Array> {
  const failures: string[] = [];
  for (const [i, url] of urls.entries()) {
    try {
      const res = await fetchFollow(url, { headers: { Referer: referer, Accept: 'video/*,*/*;q=0.8' } });
      log(label, 'fonte', i + 1, 'HTTP', res.status, res.headers.get('content-type'), res.headers.get('content-length'));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('arquivo grande demais');
      // shortcut: whole video in memory; fine for TikTok clips, stream to disk if long videos matter.
      const data = new Uint8Array(await res.arrayBuffer());
      if (data.byteLength > MAX_BYTES) throw new Error('arquivo grande demais');
      if (!looksLikeMp4(data)) throw new Error('resposta não é MP4');
      return data;
    } catch (e) {
      log(label, 'fonte', i + 1, 'falhou:', e);
      failures.push(String((e as Error).message ?? e));
    }
  }
  throw new TikTokError(failures.join('; ') || 'nenhuma URL');
}

export async function saveTikTok(rawUrl: string, onStatus: (s: string) => void): Promise<SaveResult> {
  const status = (s: string) => {
    log(s);
    onStatus(s);
  };
  const pageUrl = normalizeTikTokUrl(rawUrl);
  log('link normalizado:', pageUrl);

  let bytes: Uint8Array | undefined;
  let author = '';
  let description = '';
  let videoId = videoIdFrom(pageUrl);
  let source = '';
  const failures: string[] = [];

  try {
    status('Lendo a página do vídeo…');
    const info = await resolveDirect(pageUrl);
    ({ author, description } = info);
    videoId = info.id || videoId;
    status('Baixando do TikTok…');
    bytes = await downloadFirst(info.urls, 'https://www.tiktok.com/', 'direto');
    source = 'TikTok';
  } catch (e) {
    log('rota direta falhou:', e);
    failures.push(`TikTok: ${(e as Error).message}`);
  }

  if (!bytes) {
    try {
      status('Tentando pelo SSSTik…');
      const urls = await resolveSsstik(pageUrl);
      status('Baixando pelo SSSTik…');
      bytes = await downloadFirst(urls, `${SSSTIK}/`, 'ssstik');
      source = 'SSSTik';
    } catch (e) {
      log('ssstik falhou:', e);
      failures.push(`SSSTik: ${(e as Error).message}`);
    }
  }
  if (!bytes) throw new TikTokError(`Não consegui baixar o vídeo. ${failures.join(' | ')}`);

  status('Salvando na galeria…');
  const perm = await requestPermissionsAsync(true, ['video']);
  log('permissão galeria:', perm.status, perm);
  if (!perm.granted) throw new TikTokError('Sem permissão para salvar na galeria.');

  const file = new File(Paths.cache, `tiktok_${videoId}.mp4`);
  file.create({ overwrite: true });
  await file.write(bytes);
  try {
    await Asset.create(file.uri);
  } finally {
    file.delete();
  }
  return { link: pageUrl, videoId, author, description, bytes: bytes.byteLength, source };
}
