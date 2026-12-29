// Shadowrocket. Only ad-only endpoints get a local response. The mixed home
// feed must come from the server, with its cursor and non-ad cards intact.
(function () {
  "use strict";
  const version = "20261230.1";
  const url = typeof $request === "object" && $request && $request.url || "";
  const path = url.split("?")[0];
  const log = message => console.log("RedNote ads " + version + " " + message);

  const slot = /^https:\/\/edith\.xiaohongshu\.com\/api\/sns\/(?:v2\/system_service\/(splash_config|splash_online_decision)|v1\/content\/video\/(get_ads_info))\/?$/i.exec(path);
  if (slot) {
    const data = slot[1] ? { ads_groups: [], ads: [] } : {};
    const body = JSON.stringify({ code: 0, success: true, data });
    log("empty=" + (slot[1] || slot[2]));
    return $done({ response: {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Length": String(body.length), "Cache-Control": "no-store" },
      body
    } });
  }
  if (!/^https:\/\/(?:edith|rec)\.xiaohongshu\.com\/api\/sns\/v6\/homefeed\/?$/i.test(path)) {
    return $done({});
  }

  const response = typeof $response === "object" && $response || {};
  const raw = response.body;
  if (Number(response.status || response.statusCode || 200) !== 200 ||
      typeof raw !== "string" || !raw || raw.length > 4194304) {
    log("feed=skipped");
    return $done({});
  }
  let payload;
  try { payload = JSON.parse(raw); } catch (_) {
    log("feed=non-json");
    return $done({});
  }
  if (!payload || payload.success === false || (payload.code != null && Number(payload.code) !== 0)) {
    return $done({});
  }
  const data = payload.data;
  const key = Array.isArray(data) ? "data" : ["items", "feeds", "list"].find(k => data && Array.isArray(data[k]));
  if (!key) {
    log("feed=unknown");
    return $done({});
  }
  const parent = key === "data" ? payload : data;
  const cards = parent[key];
  function enabled(value) {
    return value === true || value === 1 || value === "1" || value === "true";
  }
  function adInfo(value) {
    if (value && typeof value === "object") return Object.keys(value).length > 0;
    return enabled(value) || (typeof value === "string" && !/^(?:0|false|null|\{\}|\[\])?$/.test(value.trim()));
  }
  function promoted(item) {
    if (!item || typeof item !== "object") return false;
    return adInfo(item.ads_info) || adInfo(item.ad_info) || enabled(item.has_ads_tag) ||
      enabled(item.is_ad) || enabled(item.is_ads) ||
      /^(?:ads?|ads?_(?:card|note)|native_ad|sponsored)$/i.test(item.model_type);
  }
  const keep = cards.filter(card => !(promoted(card) || (card && (promoted(card.note_card) || promoted(card.note)))));
  log("feed=" + cards.length + " removed=" + (cards.length - keep.length));
  if (keep.length === cards.length) return $done({});
  parent[key] = keep;
  $done({ body: JSON.stringify(payload) });
})();
