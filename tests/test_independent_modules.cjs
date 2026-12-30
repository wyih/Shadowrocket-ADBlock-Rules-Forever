// Run from any directory with Node and jq. No network or real traffic needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root,file), "utf8");
const prefix = "https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/";
// Author credits and source comments are inert. Update, icon and homepage URLs are not.
function audit(dir) {
  for (const item of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = path.join(dir,item.name);
    if (item.isDirectory()) audit(file);
    else if (/\.(?:sgmodule|js)$/.test(file)) {
      for (const [i,line] of fs.readFileSync(file,"utf8").split("\n").entries()) {
        if (/^\s*(?:\/\/|;|#(?!!)|#!author\s*=)/i.test(line)) continue;
        let value = line;
        for (let n = 0; n < 2; ++n) {
          value = value.replace(/%([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
        }
        value = value.replace(/\\([/.])/g,"$1");
        assert.doesNotMatch(value, /kelee\.one|script\.hub\/file|luestr\/(?:ProxyResource|IconResource)\b/i, item.name+" line "+(i+1));
      }
    }
  }
}
audit(path.join(root,"modules"));
audit(path.join(root,"scripts"));
const all = "AdPlatforms AppAds Jump Reddit Youku MissEvan Hema Dingdong SMZDM RiskBird Caixin AutoHome JD Taobao Pinduoduo Rail12306".split(" ");
const updates = ["Amap","RedNote","experimental/RedNote-H2","Bilibili"];
const routes = new Map();
const rx = pattern => new RegExp(pattern.replace(/^\(\?i\)/,""),"i");
function jq(filter, value) {
  return JSON.parse(execFileSync("jq",["-c",filter],{input:JSON.stringify(value)}));
}
for (const id of [...all,...updates]) {
  const file = "modules/"+id+".sgmodule";
  const text = read(file);
  assert(text.startsWith("#!url="+prefix+file+"\n"),id);
  assert.doesNotMatch(text,/kelee\.one|script\.hub|192\.168\.|\/api\/log|ca-p12/);
  if (all.includes(id)) {
    assert.doesNotMatch(text,/^IP-CIDR|^DOMAIN-KEYWORD|^h2\s*=|block-quic|,DIRECT$|^hostname = .*\*\.com(?:,|$)/m);
    assert(!/DOMAIN,(?:images\.pinduoduo\.com|gw\.alicdn\.com|mobile\.12306\.cn|api\.m\.jd\.com),/.test(text));
  }
  const rows = [];
  const names = new Set();
  for (const line of text.split("\n")) {
    let m;
    if ((m = line.match(/^(.+?) = type=http-(request|response), pattern=(.*?), script-path=(\S+?),/))) {
      if (!all.includes(id) && !/\/(?:amap-promotions|rednote-pages|bilibili-live)\.js\?/.test(m[4])) continue;
      assert(!names.has(m[1]),m[1]);
      names.add(m[1]);
      assert(m[4].startsWith(prefix+"scripts/"));
      assert(m[4].endsWith("?v="+text.match(/^#!version=(.+)$/m)[1]));
      const code = read(m[4].slice(prefix.length).split("?")[0]);
      assert.doesNotMatch(code,/kelee\.one|script\.hub|eval\(|\$httpClient|console\.log/);
      rows.push({regex:rx(m[3]), script:new vm.Script(code), phase:m[2]});
    } else if (all.includes(id) && (m = line.match(/^http-response-jq (\S+) '(.+)'$/))) {
      const misc = [1,"ordinary",null,{name:"keep"},0,[2],false];
      for (const sample of [{},{data:null},{error_code:5,keep:1},
          {success:false,data:{ad_info:1},materialsList:[1]},
          {data:{scenes:misc,other:misc,top_aladdin:misc},info:misc,result:{list:misc}}]) {
        assert.deepEqual(jq(m[2],sample),sample,id);
      }
      rows.push({regex:rx(m[1]), filter:m[2]});
    } else if (all.includes(id) && (m = line.match(/^(\S+) data-type=text data="(.*)" status-code=(200|404)/))) {
      rows.push({regex:rx(m[1]), status:Number(m[3])});
    } else if (all.includes(id) && line && !/^(?:#|\[|DOMAIN(?:-SUFFIX)?,|hostname = )/.test(line)) {
      assert.fail(id+" has an unrecognized rule");
    }
  }
  assert(rows.length,id);
  routes.set(id,rows);
}
function choose(id,url) {
  const matches=routes.get(id).filter(r => r.regex.test(url));
  assert.equal(matches.length,1,id+" "+url);
  return matches[0];
}
function run(id,url,body,headers={},store=new Map(),status=200) {
  const {script,phase} = choose(id,url);
  const replies = [];
  const context = {$request:{url,headers},$done:value=>replies.push(JSON.parse(JSON.stringify(value))),
    $persistentStore:{read:key=>store.get(key),write:(value,key)=>store.set(key,value)}};
  if (phase === "response") context.$response = {status,body};
  script.runInNewContext(context,{timeout:1000});
  assert.equal(replies.length,1);
  return replies[0];
}
function check(id,address,before,after,store) {
  const url = "https://"+address;
  const route = choose(id,url);
  if (route.filter) {
    assert.deepEqual(jq(route.filter,before),after,id);
    assert.deepEqual(jq(route.filter,after),after,id);
  } else {
    const output=run(id,url,JSON.stringify(before),{},store);
    assert.deepEqual(JSON.parse(output.body),after,id);
    assert.deepEqual(run(id,url,JSON.stringify(after),{},store),{},id);
    for (const bad of [undefined, "not json", "{", "null", '{"success":false}']) assert.deepEqual(run(id,url,bad),{});
    assert.deepEqual(run(id,url,JSON.stringify(before),{},store,500),{});
  }
}
for (const [id,addr,status] of [
  ["AdPlatforms","images.pinduoduo.com/mrk/test.jpg",404],
  ["AppAds","api-mifit-cn2.huami.com/discovery/mi/discovery/sleep_ad?x=1",200],
  ["AppAds","api.pinduoduo.com/api/cappuccino/splash",200],
  ["AppAds","api.zcool.com.cn/v1.0.1/common/open-screen",200],
  ["Taobao","acs.m.taobao.com/gw/mtop.alibaba.advertisementservice.getadv/1.0",200],
  ["Caixin","gg.caixin.com/s?z=caixin&slot=1",200],
  ["JD","api.m.jd.com/client.action?functionId=searchBoxWord",200]
]) assert.equal(choose(id,"https://"+addr).status,status,id);
for (const addr of ["images.pinduoduo.com/product/test.jpg","mobile.12306.cn/otsmobile/query",
  "api.m.jd.com/client.action?functionId=startPayment","api.m.jd.com/client.action?functionId=orderSubmit",
  "api.pinduoduo.com/api/aristotle/query_order","m.pinduoduo.net/mdkd/package?other=1",
  "acs-m.freshippo.com/gw/mtop.wdk.lbs.address.getshopinfolist/","gql.reddit.com.evil/path",
  "guide-acs.m.taobao.com/gw/mtop.taobao.cloudvideo.video.query/","gw.alicdn.com/mt/sample.jpg"]) {
  for (const rs of routes.values()) assert(!rs.some(r=>r.regex.test("https://"+addr)),addr);
}
check("Jump","switch.jumpvg.com/jump/getlaunchad/v2",{data:{adList:[1],launchAd:{showType:3},ok:1}},{data:{launchAd:{showType:0},ok:1}});
const cell = {node:{id:"ok",isNsfw:true,cells:[{text:"ad"}]}};
check("Reddit","gql-fed.reddit.com/",{data:{edges:[cell,{node:{cells:[{isAdPost:true}]}},{node:{adPayload:{}}},{__typename:"AdPost"}],commentsPageAds:[1],isNsfwMediaBlocked:true}},
  {data:{edges:[cell],commentsPageAds:[],isNsfwMediaBlocked:true}});
check("Youku","un-acs.youku.com/gw/mtop.youku.play.ups.appinfo.get/1.0",{data:{data:{ad:1,ykad:[2],stream:[1]}}},{data:{data:{stream:[1]}}});
check("Hema","acs-m.freshippo.com/gw/mtop.wdk.render.queryindexpage/1.0",{data:{scenes:[{bizCode:"cart"},{bizCode:"promotion_banner"}]}},{data:{scenes:[{bizCode:"cart"}]}});
check("MissEvan","app.missevan.com/site/launch?x=1",{info:{splash:1,splash_ready:1,teenager_popup_mode:1}},{info:{teenager_popup_mode:1}});
check("Dingdong","maicai.api.ddxq.mobi/homeApi/newDetails?p=1",{data:{top_advert_data:{},list:[{capsule_freedom_zone:{}},{sku:1}]}},{data:{list:[{sku:1}]}});
check("SMZDM","homepage-api.smzdm.com/v3/home?a=2",{data:{component:[{zz_content:[{ad_campaign_id:"x"},{id:1}]}]}},{data:{component:[{zz_content:[{id:1}]}]}});
check("RiskBird","m.riskbird.com/prod-qbb-api/query/person/personRecommend",{data:[123],total:1},{data:[],total:1});
check("Caixin","mappsv5.caixin.com/articlev5/2025/123.json",{data:{article:"ok",ios_ad_513:{},paywall:true}},{data:{article:"ok",paywall:true}});
check("AutoHome","a.athm.cn/club.app.autohome.com.cn/club_v3.2.1/club/index/businessv8",{result:{bannerlist:[1],posts:[2]}},{result:{posts:[2]}});
check("Pinduoduo","api.pinduoduo.com/order/?page=1",{shipping:{address:"OK",banner_above_recommend:1}},{shipping:{address:"OK"}});
check("JD","api.m.jd.com/client.action?x=1&functionId=orderTrackBusiness",{floors:[{mId:"banner"},{mId:"shipping"}]},{floors:[{mId:"shipping"}]});
check("JD","api.m.jd.com/client.action?functionId=start",{images:[1],showTimesDaily:5,cart:3},{images:[],showTimesDaily:0,cart:3});
const order = '{"orderId":9876543210123456789,"floors":[{"mId":"bannerFloor"}]}';
assert.equal(run("JD","https://api.m.jd.com/client.action?functionId=myOrderInfo",order).body,'{"orderId":9876543210123456789,"floors":[]}');
const slot = data => ({data:{containers:{splash_home_base:{base:{sections:[{bizData:{"taobao-splash":{data}}}]}}}}});
check("Taobao","guide-acs.m.taobao.com/gw/mtop.taobao.wireless.home.splash.awesome.get/1.0",slot([1]),slot([]));
const packUrl="https://m.pinduoduo.net/mdkd/package?from_app_scan=1";
const page=rows=>'<html><script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{serverData:rows}}})+'</script><p>OK</p></html>';
const pkg={key:"queryStationPackageInfo",pickupCode:"123"};
assert.equal(run("Pinduoduo",packUrl,page([pkg,{key:"goodsRecommend"}])).body,page([pkg]));
assert.deepEqual(run("Pinduoduo",packUrl,"<p>OK</p>"),{});
const rail="https://mobile.12306.cn/otsmobile/app/mgs/mgw.htm";
for (const op of ["login","queryTicket","pay","integration.activityBannerV2","newHomePage.initData","submitOrder"]) {
  assert.deepEqual(run("Rail12306",rail,null,{"Operation-Type":"com.cars.otsmobile."+op}),{});
}
assert.deepEqual(run("Rail12306",rail,null),{});
assert.equal(run("Rail12306",rail,null,{"Operation-Type":"com.cars.otsmobile.integration.activityBanner"}).response.status,200);
check("Rail12306","ad.12306.cn/ad/ser/getAdList",{materialsList:[1],advertParam:{},ok:1},{ok:1});
for (const id of ["RedNote","experimental/RedNote-H2"]) {
  const store = new Map();
  const input = {images_list:[{live_photo_file_id:"A",live_photo:{media:{video_id:"V",stream:{h265:[{master_url:"https://example.org/clean.mp4"}]}}}}]};
  const pack = value => ({data:[{note_list:[{...input,media_save_config:{disable_watermark:value,disable_save:false}}]}]});
  const rn="edith.xiaohongshu.com/api/sns/";
  check(id,rn+"v1/note/imagefeed?x=1",pack(false),pack(true),store);
  const files = url => ({data:{datas:[{file_id:"A",url},{file_id:"B",url:"https://example.org/b.mp4"}]}});
  check(id,rn+"v1/note/live_photo/save",files("https://example.org/a.mp4"),files("https://example.org/clean.mp4"),store);
  check(id,rn+"v10/search/notes?q=1",{data:{items:[{model_type:"note"},{ads_info:{id:1}},{model_type:"user"}]}},{data:{items:[{model_type:"note"},{model_type:"user"}]}});
  check(id,rn+"v4/followfeed",{data:{items:[{recommend_reason:"friend_post"},{recommend_reason:"recommend_user"}]}},{data:{items:[{recommend_reason:"friend_post"}]}});
}
const nav="m5.amap.com/ws/perception/drive/routeInfo?x=1";
check("Amap",nav,{data:{route:[1],tbt:{event:[{dynamic_id_s:"ads-5"},{dynamic_id_s:"turn-left"}]}}},{data:{route:[1],tbt:{event:[{dynamic_id_s:"turn-left"}]}}});
check("Amap","m5.amap.com/ws/bus/plan/integrate?x=1",{data:{banner_lists:{data:[1]},mixed_plans:{routes:[1]}}},{data:{banner_lists:{data:[]},mixed_plans:{routes:[1]}}});
check("Amap","m5.amap.com/ws/shield/search_poi/search/sp?x=2",{data:{list_data:{content:[{item_type:"brandAdCard"},{poi:{name:"store"}}]}}},{data:{list_data:{content:[{poi:{name:"store"}}]}}});
check("Bilibili","api.live.bilibili.com/xlive/app-interface/v2/index/feed?p=1",{code:0,data:{card_list:[{card_type:"banner_v2"},{card_type:"room"}]}},{code:0,data:{card_list:[{card_type:"room"}]}});
check("Bilibili","api.live.bilibili.com/xlive/app-room/v1/index/getInfoByRoom?p=1",{data:{playurl:"unchanged",shopping_info:{is_show:1}}},{data:{playurl:"unchanged",shopping_info:{is_show:0}}});
console.log("PASS: 16 independent modules, 3 migrated apps (both RedNote variants), endpoint scope, ads and normal traffic");
