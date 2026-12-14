// Run: node src/twitter.test.ts   (Node 24 strips types natively)
import assert from 'node:assert/strict';
import { detectLink } from './links.ts';
import { extractFxMedia, extractSyndicationMedia, normalizeTwitterUrl, syndicationToken, TwitterError, tweetIdFrom } from './twitter.ts';

assert.equal(tweetIdFrom('olha https://x.com/NASA/status/2132163081526493577?s=46&t=abc'), '2132163081526493577');
assert.equal(tweetIdFrom('twitter.com/i/status/2132163081526493577'), '2132163081526493577');
assert.equal(tweetIdFrom('https://mobile.twitter.com/NASA/statuses/2132163081526493577'), '2132163081526493577');
assert.equal(tweetIdFrom('https://fxtwitter.com/NASA/status/2132163081526493577/video/1'), '2132163081526493577');
assert.throws(() => tweetIdFrom('https://x.com/NASA'), TwitterError);
assert.throws(() => tweetIdFrom('https://x.com.evil.io/a/status/123456'), TwitterError);
assert.equal(normalizeTwitterUrl('https://twitter.com/NASA/status/2132163081526493577?s=20'), 'https://x.com/i/status/2132163081526493577');
assert.match(syndicationToken('2132163081526493577'), /^[0-9a-z]+$/);

const cdn = (res: string, br: number) => ({ bitrate: br, content_type: 'video/mp4', url: `https://video.twimg.com/amplify_video/1/vid/avc1/${res}/a.mp4?tag=21` });
const hls = { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/amplify_video/1/pl/a.m3u8' };
const variants = [hls, cdn('480x270', 288000), cdn('1920x1080', 10368000), cdn('640x360', 832000), cdn('1280x720', 2176000)];
const syndication = {
  __typename: 'Tweet', id_str: '2132163081526493577', text: 'oi', user: { screen_name: 'NASA' },
  mediaDetails: [{ type: 'photo' }, { type: 'video', video_info: { variants } }, { type: 'animated_gif', video_info: { variants: [{ bitrate: 0, content_type: 'video/mp4', url: 'https://video.twimg.com/tweet_video/g.mp4' }] } }],
};
const res = (urls: string[]) => urls.map((u) => u.match(/\d+x\d+|tweet_video/)![0]);
const max = extractSyndicationMedia(syndication, 'max');
assert.deepEqual(res(max.videos[0]), ['1920x1080', '1280x720', '640x360', '480x270']);
assert.deepEqual(res(max.videos[1]), ['tweet_video']);
assert.equal(max.author, 'NASA');
assert.deepEqual(res(extractSyndicationMedia(syndication, 'min').videos[0]), ['480x270', '640x360', '1280x720', '1920x1080']);
assert.throws(() => extractSyndicationMedia({ __typename: 'TweetTombstone' }), TwitterError);
assert.throws(() => extractSyndicationMedia({ id_str: '1', mediaDetails: [{ type: 'photo' }] }), /não tem vídeo/);

const fx = { code: 200, tweet: { id: '2131794819584491979', text: 't', author: { screen_name: 'SpaceX' }, media: { videos: [
  { type: 'video', url: 'https://video.twimg.com/x.mp4', variants },
  { type: 'gif', url: 'https://video.twimg.com/tweet_video/g.mp4', variants: [] },
] } } };
const fxMax = extractFxMedia(fx, 'max');
assert.equal(fxMax.videos.length, 2);
assert.equal(res(fxMax.videos[0])[0], '1920x1080');
assert.deepEqual(fxMax.videos[1], ['https://video.twimg.com/tweet_video/g.mp4']);
assert.throws(() => extractFxMedia({ code: 404, message: 'NOT_FOUND' }), /NOT_FOUND/);

assert.deepEqual(detectLink('https://x.com/NASA/status/2132163081526493577?s=46'), { site: 'x', url: 'https://x.com/i/status/2132163081526493577' });
assert.deepEqual(detectLink('vm.tiktok.com/ZM123/'), { site: 'tiktok', url: 'https://vm.tiktok.com/ZM123/' });
assert.throws(() => detectLink('https://www.instagram.com/reel/CbvJAMQDVeh/'), /não suportado/);
assert.throws(() => detectLink('https://youtube.com/watch?v=1'), /não suportado/);
assert.throws(() => detectLink(''), /Cole um link/);

console.log('ok');
