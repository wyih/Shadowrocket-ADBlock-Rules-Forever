const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const script = new vm.Script(read('scripts/rednote-ads.js'));
const compile = s => new RegExp(s.replace(/^\(\?i\)/, ''), 'i');
const api = 'https://edith.xiaohongshu.com/api/sns/';
const home = 'https://rec.xiaohongshu.com/api/sns/v6/homefeed?num=20&test=private';
const slots = [
  api + 'v2/system_service/splash_config',
  api + 'v2/system_service/splash_online_decision?test=private',
  api + 'v1/content/video/get_ads_info?container_type=video_feed&source=explore_feed'
];
function run(url, body, status = 200) {
  const replies = [], logs = [];
  const ctx = {
    $request: { url },
    $done: result => replies.push(JSON.parse(JSON.stringify(result))),
    console: { log: msg => logs.push(msg) }
  };
  if (body !== undefined) ctx.$response = {body, status};
  script.runInNewContext(ctx, {timeout:1000});
  assert.equal(replies.length, 1);
  assert.doesNotMatch(logs.join(''), /private|https?:|note_id|next-page/);
  return replies[0];
}
for (const [i, url] of slots.entries()) {
  const {response} = run(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers['Content-Type'], 'application/json');
  assert.equal(Number(response.headers['Content-Length']), Buffer.byteLength(response.body));
  assert.deepEqual(JSON.parse(response.body), {
    code:0, success:true, data:i === 2 ? {} : {ads_groups:[], ads:[]}
  });
}
const organic = [
  {model_type:'note', title:'Ads', ads_info:null, has_ads_tag:'0', note_id:'private'},
  {model_type:'live_v2', is_ad:false, ad_info:{}, title:'广告设计'},
  {model_type:'note', note_attributes:['goods'], card_icon:'like', is_ads:0},
  {model_type:'video', note_card:{description:'ad', ads_info:'{}'}},
  {model_type:'note', ads_track_id:'not-an-ad-marker', ads_info:false},
  {unknown:{flag:true}}, null
];
const ads = [
  {model_type:'note', ads_info:{ad_id:'example'}}, {ad_info:{title:'promo'}},
  {note_card:{has_ads_tag:'1'}}, {is_ad:1}, {is_ads:true}, {model_type:'ad_card'},
  {note:{ads_info:{advertiser:'demo'}}}, {model_type:'sponsored'}
];
const all = [ads[0], ...organic.slice(0,2), ...ads.slice(1), ...organic.slice(2)];
for (const key of [null,'items','feeds','list']) {
  const pack = rows => ({code:0, success:true, cursor:'next-page',
    data:key ? {[key]:rows, has_more:true, config:{ad_info:'untouched'}} : rows});
  const result = run(home, JSON.stringify(pack(all)));
  assert.deepEqual(JSON.parse(result.body),pack(organic));
  assert.deepEqual(run(home,result.body),{});
}
const large = {data:[...ads,{title:'文'.repeat(400000)}]};
assert.equal(JSON.parse(run(home,JSON.stringify(large)).body).data[0].title.length,400000);
for (const body of ['', 'bad', 'null', '{"data": "other"}', '{"data":{"items":{}}}',
    JSON.stringify({code:403,data:ads}), JSON.stringify({success:false,data:ads}),
    JSON.stringify({data:organic}), JSON.stringify({data:[]}), 'x'.repeat(4194305)]) {
  assert.deepEqual(run(home, body), {});
}
assert.deepEqual(run(home, JSON.stringify({data:ads}),304), {});
const unrelated = [
  home.split('?')[0] + '/categories', api + 'v6/homefeed_other',
  api + 'v1/content/video/get_ads_info_extra', api + 'v1/content/video/get_info',
  api + 'v2/system_service/splash_config/other', api + 'v1/system_service/config',
  api + 'v1/note/imagefeed', api + 'v4/note/videofeed', api + 'v10/note/video/save',
  'https://example.org/api/sns/v6/homefeed?num=20'
];
for (const url of unrelated) assert.deepEqual(run(url, JSON.stringify({data:ads})), {});
for (const file of ['modules/experimental/RedNote-H2.sgmodule','modules/RedNote.sgmodule']) {
  const moduleText = read(file);
  const lines = moduleText.split('\n');
  const scripts = lines.filter(line => line.includes('script-path='));
  assert.equal(new Set(scripts.map(line => line.split(' = ')[0])).size, scripts.length);
  assert.doesNotMatch(moduleText, /192\.168\.|\/api\/log/);
  assert(moduleText.includes('#!version=20261230.1'));
  const rules = scripts.filter(line => line.includes('/scripts/rednote-ads.js?v=20261230.1'));
  assert.equal(rules.length,2);
  const matches = url => rules.filter(line => compile(line.match(/pattern=(.*?), script-path/)[1]).test(url));
  for (const url of slots) {
    assert.equal(matches(url).length,1);
    assert.match(matches(url)[0], /type=http-request, .*requires-body=false/);
  }
  const gzip = lines.find(line => line.includes('header-replace "Accept-Encoding" "gzip"'));
  const header = compile(gzip.split(' ')[1]);
  for (const url of [home,api+'v6/homefeed',api+'v6/homefeed/?num=20']) {
    assert.equal(matches(url).length,1);
    assert.match(matches(url)[0], /type=http-response, .*requires-body=true, max-size=4194304, engine=webview/);
    assert(header.test(url));
  }
  for (const url of unrelated) {
    assert.equal(matches(url).length,0);
    assert(!header.test(url));
  }
  const local = lines.filter(line => line.includes(' data-type=')).map(line => compile(line.split(' ')[0]));
  assert(local.some(rule => rule.test(api+'v1/ads/resource?source=explore_feed')));
  for (const url of [home,...slots,...unrelated]) assert(!local.some(rule => rule.test(url)));
}
console.log('PASS: RedNote ad endpoints, homefeed card markers, non-ad content, boundary and failure handling');
