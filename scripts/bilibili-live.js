// Live recommendations, room activities and shopping banners only.
(function () {
  "use strict";
  const url = typeof $request !== "undefined" && $request.url || "";
  const path = url.split("?")[0].replace(/\/$/, "");
  const res = typeof $response !== "undefined" && $response || {};
  const text = res.body;
  if (!(/^https:\/\/api\.live\.bilibili\.com\/xlive\/(?:app-interface\/v2\/index\/feed|app-room\/v1\/index\/getInfoBy(?:Room|User))$/.test(path)) || Number(res.status || res.statusCode || 200) !== 200 ||
      typeof text !== "string" || !text || text.length > 4194304) return $done({});

  const object = x => x && typeof x === "object" && !Array.isArray(x);
  function clean(data) {
    if (path.endsWith("/feed")) {
      if (Array.isArray(data.card_list)) {
        data.card_list = data.card_list.filter(x => !["banner_v2","activity_card_v1"].includes(x?.card_type));
      }
      return;
    }
    if (path.endsWith("/getInfoByRoom")) {
      if (object(data.shopping_info)) data.shopping_info.is_show = 0;
      if (object(data.big_card_info)) data.big_card_info = null;
      if (object(data.activity_banner_info)) data.activity_banner_info = {};
      const tabs = data.new_tab_info;
      if (Array.isArray(tabs?.outer_list)) tabs.outer_list = tabs.outer_list.filter(t => t?.biz_id !== 33);
    }
    if (object(data.function_card)) data.function_card = {};
  }

  let result = {};
  try {
    // Do not round numeric IDs while rewriting a different field.
    if (text.includes("\\u0000")) throw new Error("reserved escape");
    const safe = text.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
      s => /^-?\d{16,}$/.test(s) ? '"\\u0000' + s + '"' : s);
    const obj = JSON.parse(safe);
    if ((object(obj?.data) || Array.isArray(obj?.data)) && !obj.error && obj.success !== false &&
        (obj.code == null || [0, 1, 200, 10000].includes(Number(obj.code)))) {
      const before = JSON.stringify(obj);
      clean(obj.data);
      const out = JSON.stringify(obj);
      if (out !== before) result.body = out.replace(/"\\u0000(-?\d{16,})"/g, "$1");
    }
  } catch (_) { result = {}; }
  $done(result);
})();
