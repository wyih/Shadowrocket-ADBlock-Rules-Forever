const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const wrapper = read('scripts/rednote-comment-diagnostics.js');
const upstreamURL = 'https://raw.githubusercontent.com/fmz200/wool_scripts/5d5f63fcf98bc69d5f8f1b1bae6f86a01ee4bb97/Scripts/xiaohongshu/xiaohongshu.js';
const upstream = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') :
  execFileSync('curl', ['-fsSL', '--max-time', '30', upstreamURL], { encoding: 'utf8' });

function run(source, route, input, store = new Map(), networkError = false) {
  const results = [], logs = [];
  let downloads = 0;
  vm.runInNewContext(source, {
    $request: { url: 'https://edith.xiaohongshu.com/api/sns/' + route },
    $response: { body: JSON.stringify(input) },
    $persistentStore: {
      read: key => store.get(key) || null,
      write: (value, key) => { store.set(key, value); return true; }
    },
    $httpClient: { get(options, callback) {
      downloads++;
      assert.equal(options.url, upstreamURL);
      callback(networkError ? 'offline' : null, { status: networkError ? 503 : 200 }, upstream);
    } },
    $done: value => results.push(JSON.parse(JSON.stringify(value))),
    console: { log: (...args) => logs.push(args.join(' ')) }
  }, { timeout: 1000 });
  assert.equal(results.length, 1);
  return { result: results[0], logs, downloads, store };
}

const listRoute = 'v5/note/comment/list?fixture=1';
const downloadRoute = 'v1/interaction/comment/video/download?media_type=live_photo';
const videoInfo = {
  stream: {
    h265: [{ master_url: 'https://media.example/marked.mp4', width: 1080, height: 1440 }],
    h264: [{ master_url: 'https://media.example/clean.mp4', width: 720, height: 960 }]
  },
  consumer: { origin_video_key: 'fixture-original-key' }
};
const input = { code: 0, data: { comments: [{ id: 'comment', note_id: 'note',
  content: 'private-comment-text', user: { red_id: 'author' },
  pictures: [{ video_id: 'video', video_info: JSON.stringify(videoInfo) }],
  sub_comments: [{ id: 'sub', note_id: 'note', pictures: [{
    video_id: 'sub-video', video_info: JSON.stringify(videoInfo)
  }] }]
}] } };
const originalStore = new Map(), instrumentedStore = new Map();
const originalList = run(upstream, listRoute, input, originalStore);
const instrumentedList = run(wrapper, listRoute, input, instrumentedStore);
assert.deepEqual(instrumentedList.result, originalList.result);
assert.equal(instrumentedList.downloads, 1);
const candidateLogs = instrumentedList.logs.filter(line => line.startsWith('RedNote live candidates:'));
assert.equal(candidateLogs.length, 2);
const candidate = JSON.parse(candidateLogs[0].slice(candidateLogs[0].indexOf('{')));
assert.deepEqual(candidate.media.stream, videoInfo.stream);
assert.deepEqual(candidate.media.consumer, videoInfo.consumer);
assert(!candidateLogs.join('\n').includes('private-comment-text'));
for (const [key, value] of originalStore) assert.equal(instrumentedStore.get(key), value);

const download = { code: 0, data: { video: { video_id: 'video', video_url: 'https://media.example/download.mp4' } } };
const originalDownload = run(upstream, downloadRoute, download, originalStore);
const instrumentedDownload = run(wrapper, downloadRoute, download, instrumentedStore);
assert.deepEqual(instrumentedDownload.result, originalDownload.result);
assert.equal(instrumentedDownload.downloads, 0);
// This diagnostic exposes both streams while preserving the existing H265 choice.
assert.equal(JSON.parse(instrumentedDownload.result.body).data.video.video_url, videoInfo.stream.h265[0].master_url);
const still = { code: 0, data: { comments: [{ note_id: 'note', pictures: [{ url: 'https://media.example/still.jpg' }] }] } };
assert.deepEqual(run(wrapper, listRoute, still, instrumentedStore).result, run(upstream, listRoute, still).result);
assert.deepEqual(run(wrapper, listRoute, input, new Map(), true).result, {});

// The active filter runs offline. Use the same fixtures to check the old cache
// and live-photo selection without emitting media URLs, text or account IDs.
const current = read('scripts/rednote-comments.js');
const active = run(current, listRoute, input, new Map(), true);
assert.equal(active.downloads, 0);
assert.equal(JSON.parse(active.result.body).data.comments[0].content, 'private-comment-text');
assert.doesNotMatch(active.logs.join(), /private-comment-text|https?:|author/);
assert.deepEqual(run(current, downloadRoute, download, active.store).result, originalDownload.result);
assert.deepEqual(run(current, downloadRoute, download, originalStore).result, originalDownload.result);
const replies = 'v3/note/comment/sub_comments?fixture=1';
const preload = 'v1/interaction/backup/comment/page/l1?fixture=1';
const photo = {
  id: 'sample', comment_type: 3, media_source_type: 1, content: 'keep',
  user: { red_id: 'overlay-name', nickname: 'keep', user_id: 'keep' },
  media_save_config: { disable_watermark: false, disable_save: true },
  pictures: [{url: 'https://media.example/original.jpg', media_save_config:{disable_watermark:false}}]
};
const text = { content: 'ordinary comment', user:{red_id:'keep'} };
function checkPhoto(row) {
  assert.deepEqual(row.user, {nickname:'keep', user_id:'keep'});
  assert.deepEqual(row.media_save_config, {disable_watermark:true, disable_save:true});
  assert.equal(row.comment_type, 2);
  assert.equal(row.media_source_type, 0);
  assert.equal(row.pictures[0].url, photo.pictures[0].url);
  assert(row.pictures[0].media_save_config.disable_watermark);
  assert.equal(row.content, 'keep');
}
for (const route of [listRoute, replies, preload]) {
  const fixture = {code:0, data:{comments:[{...photo,sub_comments:[photo]},text], cursor:'next'}};
  const { result, logs, downloads } = run(current, route, fixture, new Map(), true);
  assert.equal(downloads,0);
  assert.doesNotMatch(logs.join(), /https?:|overlay-name|sample/);
  const out = JSON.parse(result.body);
  checkPhoto(out.data.comments[0]);
  checkPhoto(out.data.comments[0].sub_comments[0]);
  assert.deepEqual(out.data.comments[1],text);
  assert.equal(out.data.cursor,'next');
  assert.deepEqual(run(current,route,out).result, {});
}
checkPhoto(JSON.parse(run(current,preload,{data:{items:[{comment:photo}]}}).result.body).data.items[0].comment);
checkPhoto(JSON.parse(run(current,replies,{data:{sub_comments:[photo]}}).result.body).data.sub_comments[0]);
assert.deepEqual(run(current, listRoute, {data:{comments:[text]}}).result, {});
assert.deepEqual(run(current, listRoute, {...input, code:401}).result, {});
assert.deepEqual(run(current, 'v5/note/comment/list_extra', input).result, {});
const mixed = {data:{comments:[{
  ...photo, note_id:'note', pictures:[{video_id:'bad',video_info:'broken'},...photo.pictures],
  videos: [{video_id:'second',video_info:{stream:{h264:[{master_url:'https://media.example/clip.mp4'}]}}}]
}]}};
const media = run(current, preload, mixed, active.store);
assert(JSON.parse(media.result.body).data.comments[0].media_save_config.disable_watermark);
const second = {data:{video:{video_id:'second',video_url:'original'}}};
assert.equal(JSON.parse(run(current,downloadRoute,second,media.store).result.body).data.video.video_url,'https://media.example/clip.mp4');
assert.deepEqual(run(current,downloadRoute,second,new Map()).result,{});
for (const file of ['modules/experimental/RedNote-H2.sgmodule','modules/RedNote.sgmodule']) {
  const moduleText = read(file);
  const rule = moduleText.split('\n').find(line => line.includes('rednote-comments.js'));
  assert.match(rule, /rednote-comments\.js\?v=20261230\.1/);
  assert.doesNotMatch(rule, /engine=webview/);
  const regex = new RegExp(rule.match(/pattern=\(\?i\)(.*?), script-path/)[1],'i');
  for (const route of [listRoute,replies,preload,downloadRoute]) {
    assert(regex.test('https://edith.xiaohongshu.com/api/sns/'+route));
  }
  assert(!regex.test('https://edith.xiaohongshu.com/api/sns/v1/interaction/backup/comment/page/l10'));
  assert.doesNotMatch(moduleText,/rednote-comment-diagnostics/);
}
console.log('PASS: offline comment images, preload, replies, video fallback and pinned live-photo selection');
