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
  'https://ci.xiaohongshu.com/system_config/watermark/tiny3_100.jpg?rn_blank=20261230.1',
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
  assert.match(logs[0], /^RedNote overlay 20261230\.1 transparent=(original|versioned)$/);
  assert(!logs.join().includes('secret'));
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

// Follow the new overlay URL all the way to the transparent response.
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
    watermark_pic_path: 'https://ci.xiaohongshu.com/system_config/watermark/tiny3_100.jpg'
  }
};
const cfgRun = runConfig(JSON.stringify(configFixture));
const cfgOut = JSON.parse(cfgRun.result.body);
for (const removedKey of ['app_theme', 'loading_img', 'splash', 'store']) {
  assert.equal(Object.prototype.hasOwnProperty.call(cfgOut.data, removedKey), false);
}
assert.deepEqual(cfgOut.data.keep_feature, { enabled: true });
const overlay = 'https://ci.xiaohongshu.com/system_config/watermark/tiny3_100.jpg?rn_blank=20261230.1';
assert.equal(cfgOut.data.watermark_pic_path, overlay);
assert.notEqual(overlay, configFixture.data.watermark_pic_path);
assert.equal(cfgRun.logs[0], 'RedNote config 20261230.1 overlay=local');
assert.deepEqual(Buffer.from(responseFor(overlay).result.response.body, 'base64'), png);
assert.deepEqual(runConfig(JSON.stringify(cfgOut)).result, {});
for (const path of ['https://ci.rnote.com/system_config/watermark/tiny2_100.jpg?secret=123',
                    'https://ci.xiaohongshu.com/system_config/watermark/new_logo.png']) {
  const run = runConfig(JSON.stringify({data:{watermark_pic_path:path}}));
  assert.equal(JSON.parse(run.result.body).data.watermark_pic_path, overlay);
  assert(!run.logs.join().includes('secret'));
}
for (const path of [null, '', undefined, 10, 'https://ci.xiaohongshu.com/photos/image.jpg',
                    'https://ci.xiaohongshu.com/system_config/watermark_other/a',
                    'https://example.com/system_config/watermark/pic.png']) {
  assert.deepEqual(runConfig(JSON.stringify({data:{watermark_pic_path:path}})).result, {});
}
assert.deepEqual(runConfig(JSON.stringify({...configFixture, code: 401})).result, {});
assert.deepEqual(runConfig('not-json').result, {});
assert.deepEqual(runConfig('').result, {});

const moduleText = fs.readFileSync(path.join(root, 'modules/experimental/RedNote-H2.sgmodule'), 'utf8');
assert.match(moduleText, /^h2 = true$/m);
assert.doesNotMatch(moduleText, /data-type=base64/);
assert.match(moduleText, /DOMAIN,ads-vp5\.xhscdn\.com,REJECT/);
assert.match(moduleText, /静态水印素材 = type=http-request, .*system_config\\\/watermark.*rednote-watermark-response\.js\?v=20261230\.1.*engine=webview/);
assert.equal((moduleText.match(/script-path=/g) || []).length, 13);

const http1Module = fs.readFileSync(path.join(root, 'modules/RedNote.sgmodule'), 'utf8');
assert.match(http1Module, /^h2 = false$/m);
assert.match(http1Module, /DOMAIN,ads-vp5\.xhscdn\.com,REJECT/);
assert.match(http1Module, /system_config\\\/watermark\(\?:\\\/\[\^\?\]\*\)\?\(\?:\\\?\|\$\) data-type=base64/);
const http1B64 = http1Module.match(/data="(iVBORw0KGgo[^"]+)"/)[1];
assert.deepEqual(Buffer.from(http1B64, 'base64'), png);
for (const text of [moduleText, http1Module]) {
  const configRule = text.split('\n').find(l => l.includes('rednote-config-response.js'));
  assert.match(configRule, /type=http-response, .*rednote-config-response\.js\?v=20261230\.1, requires-body=true/);
  assert.doesNotMatch(configRule, /engine=webview/);
  const compile = pat => new RegExp(pat.replace(/^\(\?i\)/,''), 'i');
  const cfg = compile(configRule.match(/pattern=(.*?), script-path/)[1]);
  assert(cfg.test('https://edith.xiaohongshu.com/api/sns/v1/system_service/config'));
  assert(!cfg.test('https://edith.xiaohongshu.com/api/sns/v1/system_service/config2'));
  const asset = text.split('\n').find(l => l.includes('system_config\\/watermark'));
  const pat = compile(asset.includes('pattern=') ? asset.match(/pattern=(.*?), script-path/)[1] : asset.split(' ')[0]);
  assert(pat.test(overlay));
  assert(!pat.test('https://ci.xiaohongshu.com/photos/image.jpg'));
}
console.log('PASS: versioned overlay, exact PNG, business config, H2 and HTTP/1.1 wiring');
