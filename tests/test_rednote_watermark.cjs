const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'scripts/rednote-watermark-response.js'), 'utf8');
const configSource = fs.readFileSync(path.join(root, 'scripts/rednote-config-response.js'), 'utf8');
const png = fs.readFileSync(path.join(root, 'modules/assets/rednote-watermark.png'));

function responseFor(url) {
  const results = [];
  const logs = [];
  vm.runInNewContext(source, {
    $request: { url },
    console: { log: (...args) => logs.push(args.join(' ')) },
    $done: value => results.push(JSON.parse(JSON.stringify(value)))
  }, { timeout: 1000 });
  assert.equal(results.length, 1);
  return { result: results[0], logs };
}

for (const url of [
  'https://ci.xiaohongshu.com/system_config/watermark/tiny3_100.jpg',
  'https://ci.xiaohongshu.com/system_config/watermark/tiny3_100.jpg?version=1&token=secret',
  'https://ci.xiaohongshu.com/system_config/watermark/tiny2_100.jpg',
  'https://ci.xiaohongshu.com/system_config/watermark/tiny_100.jpg',
  'https://ci.xiaohongshu.com/system_config/watermark/new_v4.png',
  'https://ci.rnote.com/system_config/watermark/tiny3_100.jpg',
  'https://ci.xiaohongshu.com/system_config/watermark'
]) {
  const { result: { response }, logs } = responseFor(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers['Content-Type'], 'image/png');
  assert.equal(Number(response.headers['Content-Length']), png.length);
  assert.equal(response['body-base64'], true);
  assert.deepEqual(Buffer.from(response.body, 'base64'), png);
  assert.equal(logs.length, 1);
  assert(!logs[0].includes('secret'));
  assert(!logs[0].includes('?'));
}
for (const url of [
  'https://ci.xiaohongshu.com/system_config/watermark_other/foo.jpg',
  'https://ci.xiaohongshu.com/photos/image.jpg',
  'https://edith.xiaohongshu.com/api/sns/v1/note/imagefeed'
]) {
  const { result, logs } = responseFor(url);
  assert.deepEqual(result, {});
  assert.equal(logs.length, 0);
}

// Verify system_service/config ad cleanup and desensitized watermark scan.
function runConfig(body) {
  const results = [];
  const logs = [];
  vm.runInNewContext(configSource, {
    $response: { body },
    console: { log: (...args) => logs.push(args.join(' ')) },
    $done: value => results.push(JSON.parse(JSON.stringify(value)))
  }, { timeout: 1000 });
  assert.equal(results.length, 1);
  return { result: results[0], logs };
}

const configFixture = {
  code: 0,
  data: {
    app_theme: { id: 1 },
    loading_img: { url: 'https://ads.example/loading.png' },
    splash: { enable: true },
    store: { show: true },
    keep_feature: { enabled: true },
    watermark_config: {
      tiny_logo: 'https://ci.xiaohongshu.com/system_config/watermark/tiny2_100.jpg?sign=secret123',
      enabled: true,
      token: 'must-not-log'
    },
    nested: {
      asset: 'https://fe-static.xhscdn.com/system_config/watermark_v2.png?auth=secret456'
    }
  }
};
const cfgRun = runConfig(JSON.stringify(configFixture));
const cfgOut = JSON.parse(cfgRun.result.body);
for (const removedKey of ['app_theme', 'loading_img', 'splash', 'store']) {
  assert.equal(Object.prototype.hasOwnProperty.call(cfgOut.data, removedKey), false);
}
assert.deepEqual(cfgOut.data.keep_feature, { enabled: true });
assert.deepEqual(cfgOut.data.watermark_config, configFixture.data.watermark_config);
assert.equal(cfgRun.logs.length, 1);
assert.match(cfgRun.logs[0], /RedNote config watermark scan: version=20261212\.1/);
assert.match(cfgRun.logs[0], /tiny2_100\.jpg/);
assert.match(cfgRun.logs[0], /watermark_v2\.png/);
assert(!cfgRun.logs[0].includes('secret123'));
assert(!cfgRun.logs[0].includes('secret456'));
assert(!cfgRun.logs[0].includes('must-not-log'));
assert.deepEqual(runConfig('not-json').result, {});
assert.deepEqual(runConfig('').result, {});

const moduleText = fs.readFileSync(path.join(root, 'modules/experimental/RedNote-H2.sgmodule'), 'utf8');
assert.match(moduleText, /^h2 = true$/m);
assert.doesNotMatch(moduleText, /data-type=base64/);
assert.match(moduleText, /DOMAIN,ads-vp5\.xhscdn\.com,REJECT/);
assert.match(moduleText, /静态水印素材 = type=http-request, .*system_config\\\/watermark.*rednote-watermark-response\.js\?v=20261212\.1.*engine=webview/);
assert.match(moduleText, /移除开屏广告 config = type=http-response, .*rednote-config-response\.js\?v=20261212\.1/);
assert.doesNotMatch(moduleText.split('\n').find(l => l.startsWith('移除开屏广告 config =')), /engine=webview/);
assert.equal((moduleText.match(/script-path=/g) || []).length, 13);

const http1Module = fs.readFileSync(path.join(root, 'modules/RedNote.sgmodule'), 'utf8');
assert.match(http1Module, /^h2 = false$/m);
assert.match(http1Module, /DOMAIN,ads-vp5\.xhscdn\.com,REJECT/);
assert.match(http1Module, /system_config\\\/watermark\(\?:\\\/\[\^\?\]\*\)\?\(\?:\\\?\|\$\) data-type=base64/);
const http1B64 = http1Module.match(/data="(iVBORw0KGgo[^"]+)"/)[1];
assert.deepEqual(Buffer.from(http1B64, 'base64'), png);
console.log('PASS: binary PNG prefix match, config watermark probe, ad rules and H2/HTTP1 module wiring');
