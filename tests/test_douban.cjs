const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const compile = pattern => new RegExp(pattern.replace(/^\(\?i\)/, ''), pattern.startsWith('(?i)') ? 'i' : '');

const douban = read('modules/Douban.sgmodule');
const responseScript = read('scripts/wechat-ad-response.js');
const splashScript = read('scripts/douban-splash.js');

assert.match(douban, /^#!url=https:\/\/raw\.githubusercontent\.com\/wyih\/Shadowrocket-ADBlock-Rules-Forever\/tailscale\/modules\/Douban\.sgmodule$/m);
assert.doesNotMatch(douban, /script\.hub|kelee\.one|192\.168\.|\[Map Local\]|ca-p12|^enable\s*=|^h2\s*=/m);
assert.match(douban, /^hostname = %APPEND% api\.douban\.com, frodo\.douban\.com\s*$/m);

// Domain rejects target dedicated ad/telemetry hosts and leave business/shared CDNs untouched.
const rules = douban.split('\n').filter(line => /^DOMAIN(?:-SUFFIX)?,.*?,REJECT$/.test(line));
const expectedRules = [
  'DOMAIN-SUFFIX,erebor.douban.com,REJECT',
  'DOMAIN-SUFFIX,ad.doubanio.com,REJECT',
  'DOMAIN-SUFFIX,at1.doubanio.com,REJECT',
  'DOMAIN-SUFFIX,at2.doubanio.com,REJECT',
  'DOMAIN-SUFFIX,at3.doubanio.com,REJECT',
  'DOMAIN,amonsul.douban.com,REJECT',
  'DOMAIN,ads-platform.s3-cache-accelerate.cn-north-1.jdcloud-oss.com,REJECT',
  'DOMAIN-SUFFIX,bayescom.com,REJECT',
  'DOMAIN,sdkquic.e.qq.com,REJECT',
  'DOMAIN,knicks.jd.com,REJECT',
  'DOMAIN,youku-dsp.youku.com,REJECT',
  'DOMAIN,ad.data.lianjia.com,REJECT'
];
assert.deepEqual(rules, expectedRules);

function domainRejected(host) {
  return rules.some(rule => {
    const [kind, target] = rule.split(',');
    return kind === 'DOMAIN'
      ? host === target
      : host === target || host.endsWith('.' + target);
  });
}

for (const host of [
  'erebor.douban.com',
  'sub.erebor.douban.com',
  'ad.doubanio.com',
  'at1.doubanio.com',
  'at2.doubanio.com',
  'at3.doubanio.com',
  'amonsul.douban.com',
  'ads-platform.s3-cache-accelerate.cn-north-1.jdcloud-oss.com',
  'mantis.bayescom.com',
  'sdkquic.e.qq.com',
  'knicks.jd.com',
  'youku-dsp.youku.com',
  'ad.data.lianjia.com'
]) {
  assert(domainRejected(host), `expected reject: ${host}`);
}

for (const host of [
  'frodo.douban.com',
  'api.douban.com',
  'read.douban.com',
  'push.douban.com',
  'img2.doubanio.com',
  'img3.doubanio.com',
  'img9.doubanio.com',
  'nenya.doubanio.com',
  'sv9.doubanio.com',
  'img1.360buyimg.com',
  'dg.k.jd.com',
  'apimobile.meituan.com',
  'acs.m.taobao.com',
  'userlink.alicdn.com',
  'ilce.alicdn.com',
  'mssdk.volces.com',
  'dypnsapi-dualstack.aliyuncs.com',
  '1253747176.trtcube-license.cn',
  'other-bucket.s3-cache-accelerate.cn-north-1.jdcloud-oss.com'
]) {
  assert(!domainRejected(host), `unexpected reject: ${host}`);
}
assert.doesNotMatch(douban, /119\.29\.29\./);

// HTTP/2 ad endpoints on api.douban.com and frodo.douban.com.
const scripts = douban.split('\n').filter(line => line.includes('script-path=')).map(line => ({
  line,
  name: line.split(' = ')[0],
  type: line.match(/type=(http-request|http-response)/)[1],
  pattern: compile(line.split('pattern=')[1].split(', script-path=')[0]),
  scriptPath: line.split('script-path=')[1].split(',')[0],
  mode: line.split('argument=')[1]
}));
assert.equal(scripts.length, 8);
assert.equal(new Set(scripts.map(s => s.name)).size, scripts.length);

const dictScripts = scripts.filter(s => s.mode === 'dict');
const splashScripts = scripts.filter(s => s.mode !== 'dict');
assert.equal(dictScripts.length, 5);
assert.equal(splashScripts.length, 3);

for (const { line, type } of dictScripts) {
  assert.equal(type, 'http-request');
  assert.match(line, /engine=webview/);
  assert.match(line, /timeout=5/);
  assert.match(line, /script-path=https:\/\/raw\.githubusercontent\.com\/wyih\/Shadowrocket-ADBlock-Rules-Forever\/tailscale\/scripts\/wechat-ad-response\.js,/);
}

for (const { line, type, mode } of splashScripts) {
  assert.match(line, /timeout=5/);
  assert.doesNotMatch(line, /engine=webview/);
  assert.match(line, /script-path=https:\/\/raw\.githubusercontent\.com\/wyih\/Shadowrocket-ADBlock-Rules-Forever\/tailscale\/scripts\/douban-splash\.js\?v=20261208\.5,/);
  if (mode === 'splash-request') {
    assert.equal(type, 'http-request');
  } else {
    assert.equal(type, 'http-response');
    assert.match(line, /requires-body=true/);
    assert.match(line, /max-size=-1/);
    assert(['splash-response', 'feature-response'].includes(mode), mode);
  }
}

function requestDict(url) {
  const matched = scripts.filter(s => s.pattern.test(url));
  assert.equal(matched.length, 1, url);
  assert.equal(matched[0].mode, 'dict', url);
  let result;
  vm.runInNewContext(responseScript, {
    $argument: matched[0].mode,
    $done: value => { result = JSON.parse(JSON.stringify(value)); }
  });
  return result.response;
}

function runDoubanSplash(mode, url, body = '', status = 200, headers = { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'ETag': '"v1"', 'X-Dae-App': 'elves' }) {
  const matched = scripts.filter(s => s.mode === mode && s.pattern.test(url));
  assert.equal(matched.length, 1, `${mode} ${url}`);
  let result;
  const logs = [];
  const ctx = {
    $request: { url },
    $argument: mode,
    console: { log: (...args) => logs.push(args.join(' ')) },
    $done: value => { result = JSON.parse(JSON.stringify(value)); }
  };
  if (mode !== 'splash-request') {
    ctx.$response = { status, headers, body };
  }
  vm.runInNewContext(splashScript, ctx);
  return { result, logs };
}

for (const url of [
  'https://api.douban.com/v2/app_ads/',
  'https://api.douban.com/v2/app_ads/splash',
  'https://api.douban.com/v2/app_ads/splash?apikey=fixture',
  'https://api.douban.com/v2/app_ads/splash_report',
  'https://api.douban.com/v2/app_ads/splash_statistics',
  'https://api.douban.com/v2/app_ads/splash_show_extra',
  'https://api.douban.com/v2/app_ads/config?udid=fixture',
  'https://api.douban.com/v2/app_ads',
  'https://api.douban.com/v2/app_ads?slot=1',
  'https://api.douban.com/v3/app_ads/splash',
  'https://api.douban.com/b/common_ads',
  'https://api.douban.com/b/common_ads?udid=fixture',
  'https://api.douban.com/b/erebor/common_ads?apikey=fixture',
  'https://api.douban.com/biz/common_ads?slot=1',
  'https://frodo.douban.com/api/v2/erebor/',
  'https://frodo.douban.com/api/v2/erebor/feed_ad?apikey=fixture',
  'https://frodo.douban.com/api/v2/erebor/splash',
  'https://frodo.douban.com/api/v2/erebor/free_ad?udid=fixture',
  'https://frodo.douban.com/api/v2/erebor',
  'https://frodo.douban.com/api/v2/home_ads',
  'https://frodo.douban.com/api/v2/home_ads?alt=json&version=7.139.0',
  'https://frodo.douban.com/api/v2/home_banner',
  'https://frodo.douban.com/api/v2/home_banner?enable_sdk_bidding=1',
  'https://frodo.douban.com/api/v2/movie/banner',
  'https://frodo.douban.com/api/v2/movie/banner?apikey=fixture',
  'https://frodo.douban.com/api/v2/movie/banner/top'
]) {
  const response = requestDict(url);
  assert.equal(response.status, 200, url);
  assert.equal(response.body, '{}', url);
  assert.equal(response.headers['Content-Type'], 'application/json', url);
  assert.equal(Number(response.headers['Content-Length']), Buffer.byteLength(response.body), url);
  assert.equal(response.headers['Cache-Control'], 'no-store', url);
}

// Splash show/bid/preload return exact empty schemas in both request and response fallback phases.
const expectedSplashPayloads = [
  ['https://api.douban.com/v2/app_ads/splash_show?udid=PRIVATE_UDID', {
    ad_info: null,
    sdk_info: '',
    ad_bid_info: '',
    preload_ad_id: null,
    preload_ad_info: null,
    interval: 86400,
    sleep_time: 60,
    backup_ad_id: null,
    backup_ad_info: null,
    backend_duration: 0,
    postback: ''
  }],
  ['https://api.douban.com/v2/app_ads/splash_bid', {
    sdk_win: 0,
    sdk_id: '',
    sdk_ad_info: null,
    backup_sdk_id: '',
    backup_ad_info: null,
    backend_duration: 0
  }],
  ['https://api.douban.com/v2/app_ads/splash_preload', {
    preload_ids: null,
    ads: [],
    preload_uniq_ids: []
  }]
];

for (const [url, expected] of expectedSplashPayloads) {
  assert.equal(scripts.filter(s => s.pattern.test(url)).length, 2, url);
  const reqOut = runDoubanSplash('splash-request', url);
  assert.equal(reqOut.result.response.status, 200, url);
  assert.deepEqual(JSON.parse(reqOut.result.response.body), expected, url);
  assert.equal(Number(reqOut.result.response.headers['Content-Length']), Buffer.byteLength(reqOut.result.response.body), url);
  assert.equal(reqOut.result.response.headers['Cache-Control'], 'no-store', url);
  assert.doesNotMatch(reqOut.logs.join('\n'), /PRIVATE_UDID/);

  const respOut = runDoubanSplash('splash-response', url, '{"ad_info":{"ad_id":"1"}}');
  assert.deepEqual(JSON.parse(respOut.result.body), expected, url);
  assert.equal(Number(respOut.result.headers['Content-Length']), Buffer.byteLength(respOut.result.body), url);
  assert.equal(respOut.result.headers['Content-Encoding'], undefined, url);
  assert.equal(respOut.result.headers['ETag'], undefined, url);
  assert.equal(respOut.result.headers['X-Dae-App'], 'elves', url);
  assert.doesNotMatch(respOut.logs.join('\n'), /PRIVATE_UDID/);
}

// feature_switch turns off only the verified ad-SDK switches and preserves all non-ad business settings.
{
  const sampleFeature = JSON.stringify({
    feed_preload: true,
    search_related_word_cache: true,
    enable_video_publish: true,
    movie_comment_tips: '保持正常业务中文提示',
    personalized_ad_enabled: true,
    enable_sdk_ad: true,
    enable_feed_sdk_bidding: true,
    enable_splash_client_bid: true,
    splash_client_bid_use_preload: true,
    enable_gdt_feed_sensor: true,
    splash_sdk_info: [
      { id: 'gdtSplashSDK|1106295950|7161778301057006|267337' },
      { id: 'pangolinSplashSDK|5003518|888929539|267302' }
    ]
  });
  const { result, logs } = runDoubanSplash('feature-response', 'https://frodo.douban.com/api/v2/feature_switch?version=7.139.0&udid=PRIVATE_UDID', sampleFeature);
  assert.equal(result.headers['Content-Type'], 'application/json');
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.equal(result.headers['Content-Encoding'], undefined);
  assert.equal(Number(result.headers['Content-Length']), Buffer.byteLength(result.body));
  const parsed = JSON.parse(result.body);
  assert.equal(parsed.feed_preload, true);
  assert.equal(parsed.search_related_word_cache, true);
  assert.equal(parsed.enable_video_publish, true);
  assert.equal(parsed.movie_comment_tips, '保持正常业务中文提示');
  assert.equal(parsed.personalized_ad_enabled, false);
  assert.equal(parsed.enable_sdk_ad, false);
  assert.equal(parsed.enable_feed_sdk_bidding, false);
  assert.equal(parsed.enable_splash_client_bid, false);
  assert.equal(parsed.splash_client_bid_use_preload, false);
  assert.equal(parsed.enable_gdt_feed_sensor, false);
  assert.deepEqual(parsed.splash_sdk_info, []);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /Douban feature_switch: version=20261208\.5 disabled=6 sdk_slots=2->0/);
  assert.doesNotMatch(logs[0], /PRIVATE_UDID|保持正常业务中文提示/);
}

// Invalid JSON or non-200 feature_switch passes through untouched.
{
  assert.deepEqual(runDoubanSplash('feature-response', 'https://frodo.douban.com/api/v2/feature_switch', 'not-json', 200).result, {});
  assert.deepEqual(runDoubanSplash('feature-response', 'https://frodo.douban.com/api/v2/feature_switch', '{}', 503).result, {});
}

for (const url of [
  'https://api.douban.com/v2/app_ads_extra/splash',
  'https://api.douban.com/v2/book/1220562',
  'https://api.douban.com/v2/book/1220562?from=b/common_ads',
  'https://api.douban.com/v2/movie/subject/1292052',
  'https://api.douban.com/b/common_ads_extra?udid=1',
  'https://api.douban.com/b/common_ads/detail',
  'https://api.douban.com.example.org/v2/app_ads/splash',
  'https://api.douban.com.example.org/b/common_ads?udid=1',
  'https://frodo.douban.com/api/v2/movie/1292052',
  'https://frodo.douban.com/api/v2/movie/banner_extra',
  'https://frodo.douban.com/api/v2/home_ads_extra',
  'https://frodo.douban.com/api/v2/home_banner_extra',
  'https://frodo.douban.com/api/v2/feature_switch_extra',
  'https://frodo.douban.com/api/v2/feature_switch/detail',
  'https://frodo.douban.com/api/v2/elendil/home_tab_pos',
  'https://frodo.douban.com/api/v2/erebor_extra/feed_ad',
  'https://frodo.douban.com/api/v2/elendil/recommend_feed',
  'https://frodo.douban.com/api/v2/group/12345/topics',
  'https://frodo.douban.com.example.org/api/v2/erebor/feed_ad',
  'https://read.douban.com/v2/app_ads/splash'
]) {
  assert.equal(scripts.filter(s => s.pattern.test(url)).length, 0, url);
}

console.log('Douban: domain rejects, exact splash schemas, feature_switch ad-SDK disable, HTTP/2 local JSON replies, MITM scope and business boundaries passed');
