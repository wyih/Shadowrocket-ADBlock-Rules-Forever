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
assert.equal(scripts.length, 7);
assert.equal(new Set(scripts.map(s => s.name)).size, scripts.length);

const reqScripts = scripts.filter(s => s.type === 'http-request');
const respScripts = scripts.filter(s => s.type === 'http-response');
assert.equal(reqScripts.length, 5);
assert.equal(respScripts.length, 2);

for (const { line, mode } of reqScripts) {
  assert.match(line, /engine=webview/);
  assert.match(line, /timeout=5/);
  assert.match(line, /script-path=https:\/\/raw\.githubusercontent\.com\/wyih\/Shadowrocket-ADBlock-Rules-Forever\/tailscale\/scripts\/wechat-ad-response\.js,/);
  assert.equal(mode, 'dict');
}

for (const { line, mode } of respScripts) {
  assert.match(line, /requires-body=true/);
  assert.match(line, /max-size=-1/);
  assert.match(line, /timeout=5/);
  assert.doesNotMatch(line, /engine=webview/);
  assert.match(line, /script-path=https:\/\/raw\.githubusercontent\.com\/wyih\/Shadowrocket-ADBlock-Rules-Forever\/tailscale\/scripts\/douban-splash\.js\?v=20261208\.4,/);
  assert(['splash-response', 'feature-trace'].includes(mode), mode);
}

function request(url) {
  const matched = scripts.filter(s => s.pattern.test(url));
  assert.equal(matched.length, 1, url);
  assert.equal(matched[0].type, 'http-request', url);
  let result;
  vm.runInNewContext(responseScript, {
    $argument: matched[0].mode,
    $done: value => { result = JSON.parse(JSON.stringify(value)); }
  });
  return result.response;
}

function runSplashScript(url, body, status = 200, headers = { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'ETag': '"v1"', 'X-Dae-App': 'elves' }) {
  const matched = scripts.filter(s => s.pattern.test(url));
  assert.equal(matched.length, 1, url);
  assert.equal(matched[0].type, 'http-response', url);
  let result;
  const logs = [];
  vm.runInNewContext(splashScript, {
    $request: { url },
    $response: { status, headers, body },
    $argument: matched[0].mode,
    console: { log: (...args) => logs.push(args.join(' ')) },
    $done: value => { result = JSON.parse(JSON.stringify(value)); }
  });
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
  const response = request(url);
  assert.equal(response.status, 200, url);
  assert.equal(response.body, '{}', url);
  assert.equal(response.headers['Content-Type'], 'application/json', url);
  assert.equal(Number(response.headers['Content-Length']), Buffer.byteLength(response.body), url);
  assert.equal(response.headers['Cache-Control'], 'no-store', url);
}

// Splash response cleaner preserves envelope status while emptying ads, countdowns, and caches without logging private values.
const sampleSplash = JSON.stringify({
  r: 0,
  msg: '成功',
  ads: [{ ad_id: 'secret-ad-99', ad_type: 'gdtSplashSDK', image_url: 'https://pgdt.ugdtimg.com/secret?token=abc', title: '私密广告标题' }],
  preload: [{ creative_id: 'secret-c-1' }],
  data: {
    enable_sdk_bidding: true,
    show_time: 5,
    countdown: 3,
    cache_ttl: 86400,
    ads: [{ unit_name: 'dale_dacp_douban' }],
    gdt: { placement_id: '999999', app_id: '111111' },
    slots: { dale_dacp_douban: { ad_id: 'secret' } }
  },
  winner: { ad_type: 'gdtSplashSDK' }
});

for (const url of [
  'https://api.douban.com/v2/app_ads/splash_show',
  'https://api.douban.com/v2/app_ads/splash_bid',
  'https://api.douban.com/v2/app_ads/splash_preload',
  'https://api.douban.com/v2/app_ads/splash_show?udid=PRIVATE_UDID_123'
]) {
  const { result, logs } = runSplashScript(url, sampleSplash);
  assert.equal(result.headers['Content-Type'], 'application/json', url);
  assert.equal(result.headers['Cache-Control'], 'no-store', url);
  assert.equal(result.headers['Content-Encoding'], undefined, url);
  assert.equal(result.headers['ETag'], undefined, url);
  assert.equal(result.headers['X-Dae-App'], 'elves', url);
  assert.equal(Number(result.headers['Content-Length']), Buffer.byteLength(result.body), url);
  const parsed = JSON.parse(result.body);
  assert.equal(parsed.r, 0, url);
  assert.equal(parsed.msg, '成功', url);
  assert.deepEqual(parsed.ads, [], url);
  assert.deepEqual(parsed.preload, [], url);
  assert.equal(parsed.winner, null, url);
  assert.equal(parsed.data.enable_sdk_bidding, false, url);
  assert.equal(parsed.data.show_time, 0, url);
  assert.equal(parsed.data.countdown, 0, url);
  assert.equal(parsed.data.cache_ttl, 0, url);
  assert.deepEqual(parsed.data.ads, [], url);
  assert.equal(parsed.data.gdt, null, url);
  assert.deepEqual(parsed.data.slots, {}, url);
  assert.equal(logs.length, 1, url);
  assert.match(logs[0], /Douban splash response: version=20261208\.4/);
  assert.doesNotMatch(logs[0], /PRIVATE_UDID_123|secret-ad-99|pgdt\.ugdtimg|私密广告标题|999999/);
}

// Non-JSON 200 splash response falls back to empty JSON; non-200 passes through.
{
  const { result, logs } = runSplashScript('https://api.douban.com/v2/app_ads/splash_show', 'not-json', 200);
  assert.equal(result.body, '{}');
  assert.equal(Number(result.headers['Content-Length']), 2);
  assert.match(logs[0], /non_json=1/);
}
{
  const { result } = runSplashScript('https://api.douban.com/v2/app_ads/splash_show', '', 502);
  assert.deepEqual(result, {});
}

// feature_switch trace is strictly read-only and never leaks user tokens or free text.
{
  const sampleFeature = JSON.stringify({
    enable_splash_ad: true,
    splash_cache_max_size: 64,
    gdt_splash_timeout: 3000,
    user_email: 'private@example.com',
    ad_secret_token: 'tok_super_secret_9876543210_longvalue',
    nested: {
      erebor_bidding_enabled: true,
      switches: [
        { key: 'splash_cold_start', value: true },
        { key: 'normal_feature', value: 'hidden' }
      ]
    }
  });
  const { result, logs } = runSplashScript('https://frodo.douban.com/api/v2/feature_switch?version=7.139.0&udid=PRIVATE_UDID', sampleFeature);
  assert.deepEqual(result, {});
  assert.equal(logs.length, 1);
  assert.match(logs[0], /Douban feature_switch trace: version=20261208\.4/);
  assert.match(logs[0], /enable_splash_ad=true/);
  assert.match(logs[0], /splash_cache_max_size=64/);
  assert.match(logs[0], /gdt_splash_timeout=3000/);
  assert.match(logs[0], /nested\.erebor_bidding_enabled=true/);
  assert.match(logs[0], /nested\.switches\[splash_cold_start\]=true/);
  assert.doesNotMatch(logs[0], /PRIVATE_UDID|private@example\.com|tok_super_secret/);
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

console.log('Douban: domain rejects, splash cleaner, feature_switch trace, HTTP/2 local JSON replies, MITM scope and business boundaries passed');
