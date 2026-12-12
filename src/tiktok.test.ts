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
