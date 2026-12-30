const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const moduleText = read("modules/Weibo.sgmodule");
const code = read("scripts/weibo-ads.js");
const script = new vm.Script(code);
const base = "https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/";
const api = "https://api.weibo.cn/2/";
const hot = api + "statuses/container_detail_comment?ticket=PRIVATE";
const lines = moduleText.split("\n");
const names = lines.filter(x => x.includes("script-path="));
const compile = s => new RegExp(s.replace(/^\(\?i\)/, ""), "i");
const scripts = names.map(x => compile(x.match(/pattern=(.*?), script-path=/)[1]));
const header = compile(lines.find(x => x.startsWith("http-request ")).split(" ")[1]);
const maps = lines.filter(x => x.includes(" data-type=")).map(line => ({
  pattern: compile(line.split(" ")[0]),
  data: JSON.parse(JSON.parse(line.match(/ data=(".*") status-code=200/)[1]))
}));
const hosts = lines.find(x => x.startsWith("hostname = ")).split("%APPEND% ")[1].split(", ");
const match = (url, count = 1) => {
  assert.equal(scripts.filter(s => s.test(url)).length, count, url);
  assert(!maps.some(m => m.pattern.test(url)), url);
  if (count) assert(hosts.includes(new URL(url).hostname));
};
assert(moduleText.startsWith("#!url=" + base + "modules/Weibo.sgmodule\n"));
assert(moduleText.includes("#!version=20261230.1"));
assert.equal(new Set(names.map(x => x.split(" = ")[0])).size, 6);
for (const line of names) {
  assert(line.includes("script-path=" + base + "scripts/weibo-ads.js?v=20261230.1,"));
  assert.match(line, /type=http-response, .*requires-body=true, max-size=4194304, engine=webview, timeout=8$/);
}
assert.doesNotMatch(moduleText + code, /kelee\.one|script\.hub|192\.168\.|\/api\/log|\$httpClient|\$persistentStore|h2\s*=|block-quic|IP-CIDR/);
assert(!hosts.some(h => h.includes("*")));
assert.deepEqual(lines.filter(x => x.startsWith("DOMAIN")), [
  "DOMAIN-SUFFIX,biz.weibo.com,REJECT", "DOMAIN,huodong.weibo.cn,REJECT"
]);

function run(url, body, status = 200) {
  const logs = [], replies = [];
  const ctx = { $request: {url}, console:{log: m => logs.push(m)},
    $done: v => replies.push(JSON.parse(JSON.stringify(v))) };
  if (body !== undefined) ctx.$response = {body, status};
  script.runInNewContext(ctx, {timeout:2000});
  assert.equal(replies.length, 1);
  for (const line of logs) {
    assert.match(line, /^Weibo ads 20261230\.1 [a-z_0-9!/]+ (?:skipped|unhandled|invalid|chars=\d+ rows=\d+ removed=\d+ fields=\d+)$/);
    assert.doesNotMatch(line, /PRIVATE|https?:|ticket|[0-9]{16}/);
  }
  return replies[0];
}
function filter(url, input) {
  const result = run(url, JSON.stringify(input));
  assert.deepEqual(Object.keys(result), ["body"]);
  assert.deepEqual(run(url, result.body), {}); // no need to reserialize a clean page
  return JSON.parse(result.body);
}
const video = {type:"comment", data:{hot_icon:"hot",text:"评论里说广告 PRIVATE",user:{name:"广告"},
  page_info:{type:"video",duration:34}, is_ad:0},commentAdType:"0"};
const organic = [video, {type:"comment",commentAdType:false, data:{pic:{url:"PRIVATE"}}},
  {data:{is_ads:"0",adType:"普通",promotion:{type:"download"}}}, {type:"reply",status:{is_ad:1}},
  {type:"comment",commentAdType:null}, {category:"group", data:{card_type:12}}, null];
const ad = {type:"comment",commentAdType:"广告",data:{page_info:{type:"video", duration:34}}};
const ads = [ad, {type:"trend"}, {type:"comment_header_tip"}, {commentAdType:2}, {data:{commentAdType:1}},
  {adType:"广告"}, {data:{adType:"廣告"}}, {data:{ad_from_comment:1}}, {data:{mblogtypename:"热推"}},
  {ad_state:1}, {data:{promotion:{recommend:"广告"}}}, {data:{ads_material_info:{is_ads:true}}},
  {data:{content_auth_info:{content_auth_title:"广告"}}}, {comment:{is_ad:"1"}}, {type:"native_ad"}];
const pagination = {total_number:121, next_cursor:"PRIVATE", max_id:"999999999999999999", has_more:true};
for (const endpoint of ["statuses/container_detail_comment","statuses/container_detail_mix",
    "statuses/comments_expand_child","comments/build_comments","comments/mix_comments"]) {
  for (const host of ["api.weibo.cn", "mapi.weibo.cn","api.weibo.com","mapi.weibo.com"]) {
    for (const suffix of ["", "/", "?ticket=PRIVATE", "/?p=2"]) {
      const url = "https://" + host + "/2/" + endpoint + suffix;
      match(url);
      assert(header.test(url));
    }
  }
  const url = api + endpoint + "?ticket=PRIVATE";
  for (const key of ["items","datas","comments","data"]) {
    const before = {...pagination, [key]:[organic[0],...ads,...organic.slice(1)]};
    assert.deepEqual(filter(url,before), {...pagination,[key]:organic});
  }
}
assert.deepEqual(filter(hot, {items:[ad], ...pagination}), {items:[],...pagination});
for (const key of ["items", "replies", "child_comments", "comments", "reply_list"]) {
  const fixture = children => ({data:{items:[{data:{text:"PRIVATE",[key]:children}}]},...pagination});
  assert.deepEqual(filter(hot, fixture([ad,video])), fixture([video]));
}
assert.deepEqual(filter(hot, {items:[{items:[ad, video]}],other:{items:[ad]}}),
  {items:[{items:[video]}],other:{items:[ad]}});
const big = '{"id":9007199254740993123,"cursor":-9123456789012345678,"items":[{"is_ad":1},{"text":"\\\"123456789012345678\\\"","mid":"999999999999999999"}]}';
assert.equal(run(hot,big).body, big.replace('{"is_ad":1},',''));
const large = {items:[ad, {data:{text:"文".repeat(700000)}}]};
assert.deepEqual(filter(hot,large),{items:[large.items[1]]});
for (const body of [undefined,null,{}, "", " ", "null", "{", "[]", "PRIVATE", "x".repeat(4194305),
    '{"code":403,"items":[{"is_ad":1}]}','{"error_code":9,"items":[{"ad_state":1}]}',
    '{"success":false,"items":[{"is_ad":1}]}', '{"unrelated":[{"is_ad":1}]}', '{"items":{}}',
    JSON.stringify({items:organic}), '{"items":[]}']) assert.deepEqual(run(hot,body),{});
for (const status of [204,304,404,500]) assert.deepEqual(run(hot,JSON.stringify({items:ads}),status),{});

for (const suffix of ["statuses/container_detail_forward","statuses/repost_timeline",
    "statuses/container_timeline_hot","statuses/container_timeline","statuses/container_timeline_topic",
    "statuses/container_timeline_topicpage","statuses/unread_hot_timeline","video/full_screen_stream",
    "video/tiny_stream_video_list","profile/container_timeline","searchall","search/finder","container/asyn","cardlist"]) {
  const url = api + suffix;
  match(url);
  assert.equal(header.test(url),suffix === "statuses/container_detail_forward");
  const keep = {type:"forward",data:{text:"普通视频",type:"video"}};
  assert.deepEqual(filter(url,{items:[keep,{status:{readtimetype:"adMblog"}},ad],...pagination}),{items:[keep],...pagination});
}
assert.deepEqual(filter(api+"statuses/container_detail", {pageHeader:{data:{items:[video,{data:{is_ad_card:1}}]}}}),
  {pageHeader:{data:{items:[video]}}});
assert.deepEqual(filter(api+"groups/allgroups/v2",{pageDatas:[{pageDataType:"homeExtend"},{pageDataType:"homeFeed"}]}),
  {pageDatas:[{pageDataType:"homeFeed"}]});
assert.deepEqual(filter(api+"push/active",{interceptad:{},feed_redpacket:{},loginconfig:true}),{loginconfig:true});
const sdk = "https://sdkapp.uve.weibo.com/interface/sdk/sdkad.php";
match(sdk);
for (const suffix of ["","OK"]) {
  assert.equal(run(sdk,'{"ads":[1],"show_push_splash_ad":true,"keep":3}'+suffix).body,
    '{"ads":[],"show_push_splash_ad":false,"keep":3}'+suffix);
}
for (const [url,data] of [
  ["https://wbapp.uve.weibo.com/wbapplua/wbpullad.lua?test=1",{cached_ad:{ads:[]}}],
  ["https://bootpreload.uve.weibo.com/v2/ad/preload",{ads:[]}],
  ["https://bootrealtime.uve.weibo.com/v3/ad/realtime",{ads:[]}],
  [api+"comments/bullet_screens",{}]
]) {
  assert(hosts.includes(new URL(url).hostname));
  assert(!scripts.some(s => s.test(url)));
  assert.deepEqual(maps.filter(m => m.pattern.test(url)).map(m=>m.data),[data]);
}
for (const url of [api+"!/multimedia/playback/batch_get",api+"comments/create",api+"comments/destroy",
    api+"comments/reply",api+"photo/info",api+"vote/get_vote_detail",api+"statuses/container_detail_comment_extra",
    api+"statuses/container_detail_comment/reply",api+"statuses/show/extra",api+"video/get",
    hot.replace("api.weibo.cn","api.weibo.cn.example.org"),hot.replace("api.","static."),
    "https://example.org/?redirect="+hot,"https://video.weibocdn.com/media.mp4"]) {
  match(url,0);
  assert(!header.test(url));
  assert.deepEqual(run(url,JSON.stringify({items:ads})),{});
}
console.log("PASS: Weibo routes, comment ads, nested replies, long IDs, normal video, feeds, splash and fallback");
