// Shadowrocket response handler. No network, storage or user content in logs.
// Field references and pinned upstream revisions are in modules/README.md.
(function () {
  "use strict";
  const version = "20261230.1";
  const url = typeof $request === "object" && $request && $request.url;
  const path = typeof url === "string" ? url.split("?")[0].replace(/\/$/, "").toLowerCase() : "";
  const api = /^https:\/\/m?api\.weibo\.(?:cn|com)\/2\/(.+)$/.exec(path);
  const route = api ? api[1] : "";
  const sdk = path === "https://sdkapp.uve.weibo.com/interface/sdk/sdkad.php";
  const thread = /^(?:statuses\/(?:container_detail_(?:comment|mix)|comments_expand_child)|comments\/(?:mix_comments|build_comments))$/.test(route);
  const forward = route === "statuses/container_detail_forward" || route === "statuses/repost_timeline";
  const timeline = /^statuses\/(?:container_timeline(?:_hot|_topic|_topicpage|_unread)?|unread_hot_timeline)$/.test(route);
  const other = /^(?:statuses\/(?:container_detail|extend|show)|container\/asyn|flowlist|flowpage|cardlist|page|searchall|search\/(?:container_timeline|finder)|shproxy\/chaohua\/discovery\/searchactive|!\/huati\/discovery_home_bottom_channels|profile\/(?:me|container_timeline|statuses\/tab|userinfo|dealatt)|friendships\/(?:create|destroy)|direct_messages\/user_list|messageflow\/notice|checkin\/show|client\/publisher_list|groups\/allgroups\/v2|push\/active|video\/(?:full_screen_stream|tiny_stream_mid_detail|tiny_stream_video_list))$/.test(route);
  if (!(thread || forward || timeline || other || sdk)) return $done({});

  const res = typeof $response === "object" && $response || {};
  const raw = res.body;
  const report = result => {
    if (typeof console !== "undefined" && typeof console.log === "function") {
      console.log("Weibo ads " + version + " " + (sdk ? "splash" : route) + " " + result);
    }
  };
  if (Number(res.status || res.statusCode || 200) !== 200 ||
      typeof raw !== "string" || !raw || raw.length > 4194304) {
    report("skipped");
    return $done({});
  }

  // Integers such as cursors and user IDs can exceed Number.MAX_SAFE_INTEGER.
  // Escape just the numeric tokens, never quoted strings or decimal/exponent parts.
  const suffix = sdk && raw.endsWith("OK") ? "OK" : "";
  const json = suffix ? raw.slice(0, -2) : raw;
  const protect = /\d{16}/.test(json);
  function parse() {
    if (!protect) return JSON.parse(json);
    if (json.includes("\\u0000")) throw new Error("reserved escape");
    const safe = json.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
      token => /^-?\d{16,}$/.test(token) ? '"\\u0000' + token + '"' : token);
    return JSON.parse(safe);
  }

  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const flag = value => value === true || value === 1 || value === "1" || value === "true";
  const label = value => typeof value === "string" &&
    /^(?:广告|廣告|热推|熱推|推广|推廣|赞助|贊助|ads?|ad_?mblog|sponsored|promoted)$/i.test(value.trim());
  function commentFlag(value) {
    if (typeof value === "number") return value > 0;
    if (typeof value !== "string") return value === true;
    return !/^(?:|0+|false|null|none|normal|普通|无|\{\}|\[\])$/i.test(value.trim());
  }
  function promoted(row) {
    if (!object(row)) return false;
    const promo = row.promotion;
    return commentFlag(row.commentAdType) || label(row.adType) || label(row.ad_type) ||
      flag(row.ad_from_comment) || flag(row.is_ad) || flag(row.is_ads) ||
      flag(row.is_ad_card) || flag(row.ad_state) || flag(row.isAd) ||
      label(row.mblogtypename) || row.readtimetype === "adMblog" ||
      label(row.content_auth_info?.content_auth_title) || flag(row.ads_material_info?.is_ads) ||
      label(promo?.recommend) || label(promo?.type) || label(row.category) ||
      (typeof row.type === "string" && /^(?:ad|ads|ad_card|native_ad|sponsored)$/i.test(row.type));
  }

  let scanned = 0, removed = 0, changes = 0;
  function drop(obj, keys) {
    if (!object(obj)) return;
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        delete obj[key];
        changes++;
      }
    }
  }
  function isAd(row, inComments) {
    if (!object(row)) return false;
    if (inComments && (row.type === "trend" || row.type === "comment_header_tip")) return true;
    if (route === "groups/allgroups/v2" && row.pageDataType === "homeExtend") return true;
    if (promoted(row) || promoted(row.data) || promoted(row.comment)) return true;
    // A normal reply to a promoted post must not inherit the post's ad status.
    return !inComments && (promoted(row.status) || promoted(row.mblog));
  }

  // Walk only known result lists and envelopes. Keep server totals, cursors,
  // text, media, quoted posts and unrelated configuration intact.
  const lists = ["items", "datas", "comments", "replies", "child_comments", "reply_list",
    "comment_list", "hot_comments", "root_comments", "data", "list", "cards", "card_group",
    "statuses", "reposts", "hot_reposts", "pageDatas", "user_list", "messages"];
  const envelopes = ["data", "pageHeader", "header", "rootComment", "comment", "comments", "replies"];
  function visit(obj, inComments, depth) {
    if (!object(obj) || depth > 12) return;
    for (const key of lists) {
      const rows = obj[key];
      if (!Array.isArray(rows)) continue;
      const comments = inComments || /comment|repl/.test(key);
      const kept = rows.filter(row => {
        scanned++;
        if (isAd(row, comments)) {
          removed++;
          return false;
        }
        visit(row, comments, depth + 1);
        return true;
      });
      if (kept.length !== rows.length) obj[key] = kept;
    }
    for (const key of envelopes) {
      if (object(obj[key])) visit(obj[key], inComments || /comment|repl/i.test(key), depth + 1);
    }
  }

  function clean(root) {
    if (sdk) {
      if (Array.isArray(root.ads) && root.ads.length) {
        removed += root.ads.length;
        root.ads = [];
      }
      if (root.show_push_splash_ad === true) {
        root.show_push_splash_ad = false;
        changes++;
      }
      return;
    }
    if (timeline || thread || forward) drop(root, ["ad", "advertises", "ad_list"]);
    if (route === "push/active") {
      drop(root, ["interceptad", "interceptad_cardlist", "feed_redpacket", "ug_red_paper",
        "weibo_pic_banner", "floating_windows_force_show", "floating_windows"]);
    }
    if (route === "searchall") drop(root.loadedInfo?.serviceMap, ["layer"]);
    if (route === "video/tiny_stream_mid_detail") drop(root.status?.video_info, ["bottom_banner", "float_info"]);
    visit(root, thread, 0);
  }

  let reply = {};
  try {
    const root = parse();
    if (!object(root) || root.error || root.success === false ||
        (root.error_code != null && Number(root.error_code) !== 0) ||
        (root.code != null && ![0, 1, 200, 100000].includes(Number(root.code)))) {
      report("unhandled");
    } else {
      clean(root);
      if (removed || changes) {
        const out = JSON.stringify(root);
        reply.body = (protect ? out.replace(/"\\u0000(-?\d{16,})"/g, "$1") : out) + suffix;
      }
      if (thread || forward || removed || changes) {
        report("chars=" + raw.length + " rows=" + scanned + " removed=" + removed + " fields=" + changes);
      }
    }
  } catch (_) {
    report("invalid");
  }
  $done(reply);
})();
