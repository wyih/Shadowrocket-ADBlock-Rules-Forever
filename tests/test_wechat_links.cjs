// Synthetic response tests. No network, account data or real links required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const base = "https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/";
const text = read("modules/WeChatLinks.sgmodule");
const source = read("scripts/wechat-links.js");
const script = new vm.Script(source);
const version = text.match(/^#!version=(.+)$/m)[1];
assert(text.startsWith("#!url=" + base + "modules/WeChatLinks.sgmodule\n"));
assert.equal(text.match(/script-path=/g).length, 1);
assert(text.includes("script-path=" + base + "scripts/wechat-links.js?v=" + version + ", requires-body=true"));
assert.match(text, /^hostname = %APPEND% weixin110\.qq\.com, security\.wechat\.com$/m);
assert.doesNotMatch(text + source, /kelee\.one|script\.hub|\$httpClient|\$persistentStore|\$task|console\.|eval\(|\bfetch\(/i);
assert.doesNotMatch(read("modules/groups/WeChat.sgmodule"), /wechat-links\.js|newredirectconfirmcgi/);
const pattern = new RegExp(text.match(/pattern=\(\?i\)([^,]+)/)[1], "i");
const wechat = "https://weixin110.qq.com/cgi-bin/mmspamsupport-bin/newredirectconfirmcgi?url=ignored";
const other = wechat.replace("weixin110.qq.com", "security.wechat.com");
const page = data => '<html><script nonce="a">\nvar cgiData = ' + JSON.stringify(data) + ';\n</script></html>';
const link = "https://example.org/a?x=private-value&b=%2F%2B#test";
const ordinary = {type: "gray", url: link};
let checks = 0;
function run(body, {url = wechat, status = 200, method = "GET", headers = {}, notify = true} = {}) {
  ++checks;
  const calls = [], result = [];
  const response = Object.freeze({body, status, headers});
  script.runInNewContext({
    $request: {url, method}, $response: response, $done: value => result.push(value),
    $notification: notify ? {post: (...args) => calls.push(args)} : undefined,
  }, {timeout: 1000});
  assert.equal(JSON.stringify(result), "[{}]", "leave the response unchanged and finish exactly once");
  assert(calls.length <= 1);
  assert.doesNotMatch((calls[0] || []).slice(0, 3).join(), /private-value|ignored/);
  return calls[0]?.[3];
}
for (const url of [wechat, other]) {
  assert(pattern.test(url));
  for (const type of ["gray", "newgray", "empty"]) {
    for (const amp of ["&amp;", "&#38;", "&#x26;"]) {
      const html = page({type, url: link.replace("&", amp)}).replace("https://", "https:\\/\\/");
      assert.equal(run(html, {url, headers: {"Content-Type": "text/html; charset=utf-8"}}), link);
    }
  }
}
assert.equal(run(page({type: "empty", desc: "将要访问：" + link})), link);
assert.equal(run(page({type: "gray", url: "http://news.example.org/home"})), "http://news.example.org/home");
const qr = "https://qr.alipay.com/test?a=1&b=2";
assert.equal(run(page({type:"newgray", url: qr})),
  "alipays://platformapi/startapp?appId=20000067&url=" + encodeURIComponent(qr));
const lookalike = "https://qr.alipay.com.example.org/test";
assert.equal(run(page({...ordinary, url:lookalike})), lookalike);
for (const url of [wechat.replace("https:", "http:"), wechat.replace(".com", ".com.extra"),
    other.replace("security.wechat", "securityXwechat"), wechat.split("?")[0],
    wechat.replace("cgi?", "cgi/other?"), "https://mp.weixin.qq.com/s/test"]) {
  assert(!pattern.test(url));
  assert.equal(run(page(ordinary), {url}), undefined);
}
for (const options of [{method:"POST"}, {status:302}, {status:403}, {headers:{"content-type":"application/json"}}, {notify:false}]) {
  assert.equal(run(page(ordinary), options), undefined);
}
for (const body of [null, "", "var cgiData = " + JSON.stringify(ordinary) + ";</script>",
    "<script>var cgiData = invalid;</script>", page(ordinary).repeat(2), page(ordinary) + "已停止访问",
    page(ordinary).replace(";\n</script>", "; alert(1);</script>"),
    " ".repeat(1024 * 1024) + page(ordinary), page({}), page({type:"newgray", url:12}),
    page({...ordinary, type:"block"}), page({...ordinary, type:"unknown"}), page({...ordinary, title:"存在风险"}),
    page({...ordinary, desc:"恶意网址"}), page({...ordinary, msg:"phishing"}), page({type:"empty", desc:"多个 " + link})]) {
  assert.equal(run(body), undefined);
}
for (const url of ["javascript:alert(1)", "alipays://example.org", "//example.org", "data:text/html,hi",
    "https://user@example.org", "https://example.org\\@bad.org/", "https://example.org/%0d%0A",
    "https://a.example/ \r\n", "https://a.example/\u202equery", "https://localhost/", "https://home.local/",
    "http://127.0.0.1/", "https://[::1]/", "https://0x7f000001/", "https://a..example/",
    "https://example.org%2f.bad.org/", "https://a.example/" + "x".repeat(8200), wechat, other]) {
  assert.equal(run(page({...ordinary, url})), undefined);
}
console.log("PASS: WeChat external links, " + checks + " response cases");
