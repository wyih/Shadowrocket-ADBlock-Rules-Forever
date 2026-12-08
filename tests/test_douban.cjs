const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const compile = pattern => new RegExp(pattern.replace(/^\(\?i\)/, ''), pattern.startsWith('(?i)') ? 'i' : '');

const douban = read('modules/Douban.sgmodule');
const responseScript = read('scripts/wechat-ad-response.js');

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

// HTTP/2 ad endpoints on api.douban.com and frodo.douban.com return complete local JSON replies.
const scripts = douban.split('\n').filter(line => line.includes('script-path=')).map(line => ({
  line,
  name: line.split(' = ')[0],
  pattern: compile(line.split('pattern=')[1].split(', script-path=')[0]),
  mode: line.split('argument=')[1]
}));
assert.equal(scripts.length, 5);
assert.equal(new Set(scripts.map(s => s.name)).size, scripts.length);
for (const { line, mode } of scripts) {
  assert.match(line, /type=http-request/);
  assert.match(line, /engine=webview/);
  assert.match(line, /timeout=5/);
  assert.match(line, /script-path=https:\/\/raw\.githubusercontent\.com\/wyih\/Shadowrocket-ADBlock-Rules-Forever\/tailscale\/scripts\/wechat-ad-response\.js,/);
  assert.equal(mode, 'dict');
}

function request(url) {
  const matched = scripts.filter(s => s.pattern.test(url));
  assert.equal(matched.length, 1, url);
  let result;
  vm.runInNewContext(responseScript, {
    $argument: matched[0].mode,
    $done: value => { result = JSON.parse(JSON.stringify(value)); }
  });
  return result.response;
}

for (const url of [
  'https://api.douban.com/v2/app_ads/',
  'https://api.douban.com/v2/app_ads/splash',
  'https://api.douban.com/v2/app_ads/splash?apikey=fixture',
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
  'https://frodo.douban.com/api/v2/elendil/home_tab_pos',
  'https://frodo.douban.com/api/v2/erebor_extra/feed_ad',
  'https://frodo.douban.com/api/v2/elendil/recommend_feed',
  'https://frodo.douban.com/api/v2/group/12345/topics',
  'https://frodo.douban.com.example.org/api/v2/erebor/feed_ad',
  'https://read.douban.com/v2/app_ads/splash'
]) {
  assert.equal(scripts.filter(s => s.pattern.test(url)).length, 0, url);
}

console.log('Douban: domain rejects, HTTP/2 local JSON replies, MITM scope and business boundaries passed');
