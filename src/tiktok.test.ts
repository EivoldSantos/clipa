// Run: node src/tiktok.test.ts   (Node 24 strips types natively)
import assert from 'node:assert/strict';
import { extractSsstikLinks, extractSsstikToken, extractVideoInfo, looksLikeMp4, normalizeTikTokUrl, TikTokError } from './tiktok.ts';

assert.equal(normalizeTikTokUrl('vm.tiktok.com/ZM123/'), 'https://vm.tiktok.com/ZM123/');
assert.equal(
  normalizeTikTokUrl('olha isso https://www.tiktok.com/@a/video/123?x=1 kkk'),
  'https://www.tiktok.com/@a/video/123?x=1',
);
assert.throws(() => normalizeTikTokUrl('https://eviltiktok.com/x'), TikTokError);
assert.throws(() => normalizeTikTokUrl('https://tiktok.com.evil.io/x'), TikTokError);
assert.throws(() => normalizeTikTokUrl(''), TikTokError);

const payload = {
  __DEFAULT_SCOPE__: {
    'webapp.video-detail': {
      itemInfo: {
        itemStruct: {
          id: '123',
          desc: 'oi',
          author: { uniqueId: 'fulano' },
          video: {
            playAddr: 'https://v16.tiktokcdn.com/a.mp4',
            bitrateInfo: [
              { CodecType: 'h265_hvc1', PlayAddr: { UrlList: ['https://v16.tiktokcdn.com/h265.mp4'] } },
              { CodecType: 'h264', PlayAddr: { UrlList: ['https://v16.tiktokcdn.com/a.mp4', 'http://insecure/x'] } },
            ],
          },
        },
      },
    },
  },
};
const html = `<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(payload)}</script></html>`;
const info = extractVideoInfo(html);
assert.deepEqual(info.urls, ['https://v16.tiktokcdn.com/a.mp4', 'https://v16.tiktokcdn.com/h265.mp4']);
assert.equal(info.author, 'fulano');
assert.throws(() => extractVideoInfo('<html></html>'), TikTokError);

// Quality order, shaped like the real desktop page (Dec 2026)
const gear = (name: string, codec: string, w: number, h: number, br: number) => ({
  GearName: name, CodecType: codec, Bitrate: br, PlayAddr: { Width: w, Height: h, UrlList: [`https://v16.tiktokcdn.com/${name}.mp4`] },
});
const desktop = structuredClone(payload);
Object.assign(desktop.__DEFAULT_SCOPE__['webapp.video-detail'].itemInfo.itemStruct.video, {
  playAddr: 'https://v16.tiktokcdn.com/normal_720.mp4', width: 960, height: 720, bitrate: 1311737,
  bitrateInfo: [
    gear('normal_720', 'h264', 960, 720, 1311737),
    gear('lowest_1080', 'h265_hvc1', 1440, 1080, 1062281),
    gear('lower_720', 'h265_hvc1', 960, 720, 716123),
    gear('540', 'h265_hvc1', 768, 576, 550521),
  ],
});
const desktopHtml = `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify(desktop)}</script>`;
const names = (q: 'max' | 'min') => extractVideoInfo(desktopHtml, q).urls.map((u) => u.split('/').pop());
assert.deepEqual(names('max'), ['lowest_1080.mp4', 'normal_720.mp4', 'lower_720.mp4', '540.mp4']);
assert.deepEqual(names('min'), ['540.mp4', 'lower_720.mp4', 'normal_720.mp4', 'lowest_1080.mp4']);

// Mobile share page key
const reflow = { __DEFAULT_SCOPE__: { 'webapp.reflow.video.detail': payload.__DEFAULT_SCOPE__['webapp.video-detail'] } };
assert.equal(
  extractVideoInfo(`<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify(reflow)}</script>`).id,
  '123',
);

assert.equal(extractSsstikToken(`<script>s_tt = 'abc123';</script>`), 'abc123');
const ss = extractSsstikLinks(`
  <input type="hidden" name="tt" value="TOK">
  <a href="#" id="hd_download" data-directurl="/abc?url=XYZ==&amp;x=1" class="without_watermark_hd">HD</a>
  <a href="https://tikcdn.io/ssstik/1?a=1&amp;b=2" class="pure-button without_watermark vignette_active">Sem marca</a>
  <a href="https://tikcdn.io/ssstik/m/1" class="pure-button download_link music">MP3</a>`);
assert.equal(ss.hdToken, 'TOK');
assert.equal(ss.hdEndpoint, 'https://ssstik.io/abc?url=XYZ==&x=1');
assert.deepEqual(ss.links, ['https://tikcdn.io/ssstik/1?a=1&b=2']);
assert.equal(extractSsstikLinks(`<a data-directurl="/abc?url=QQ==zz" id="hd_download">`).hdToken, 'QQ');

assert.ok(looksLikeMp4(new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70])));
assert.ok(!looksLikeMp4(new TextEncoder().encode('<html>')));

console.log('ok');
