// Return verified empty schemas for Douban splash endpoints and turn off ad-SDK
// splash/bidding switches inside feature_switch without touching other settings.
(function () {
  const VERSION = "20261208.5";
  const url = typeof $request === "object" && $request && typeof $request.url === "string" ? $request.url : "";
  const mode = typeof $argument === "string" ? $argument : "";
  const splashPattern = /^https?:\/\/api\.douban\.com(\/v\d+\/app_ads\/(splash_(?:show|bid|preload)))(?:\/|\?|$)/i;
  const featurePattern = /^https?:\/\/frodo\.douban\.com\/api\/v\d+\/feature_switch(?:\?|$)/i;

  const SPLASH_EMPTY = {
    splash_show: {
      ad_info: null,
      sdk_info: "",
      ad_bid_info: "",
      preload_ad_id: null,
      preload_ad_info: null,
      interval: 86400,
      sleep_time: 60,
      backup_ad_id: null,
      backup_ad_info: null,
      backend_duration: 0,
      postback: ""
    },
    splash_bid: {
      sdk_win: 0,
      sdk_id: "",
      sdk_ad_info: null,
      backup_sdk_id: "",
      backup_ad_info: null,
      backend_duration: 0
    },
    splash_preload: {
      preload_ids: null,
      ads: [],
      preload_uniq_ids: []
    }
  };

  const FEATURE_FALSE_KEYS = [
    "enable_sdk_ad",
    "enable_feed_sdk_bidding",
    "enable_splash_client_bid",
    "splash_client_bid_use_preload",
    "enable_gdt_feed_sensor",
    "personalized_ad_enabled"
  ];

  function asciiJson(value) {
    return JSON.stringify(value).replace(/[\u007f-\uffff]/g, function (ch) {
      return "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
    });
  }

  function cleanHeaders(rawHeaders, bodyLength) {
    const headers = {};
    const source = rawHeaders && typeof rawHeaders === "object" ? rawHeaders : {};
    const keys = Object.keys(source);
    for (let i = 0; i < keys.length; i++) {
      const name = keys[i];
      if (!/^(?:content-(?:type|length|encoding)|transfer-encoding|cache-control|etag)$/i.test(name)) {
        headers[name] = source[name];
      }
    }
    headers["Content-Type"] = "application/json";
    headers["Content-Length"] = String(bodyLength);
    headers["Cache-Control"] = "no-store";
    return headers;
  }

  if (mode === "splash-request" || mode === "splash-response") {
    const match = splashPattern.exec(url);
    if (!match) return $done({});
    const path = match[1];
    const kind = match[2].toLowerCase();
    const payload = SPLASH_EMPTY[kind];
    if (!payload) return $done({});
    const body = asciiJson(payload);
    const resp = typeof $response === "object" && $response ? $response : {};
    const headers = cleanHeaders(mode === "splash-response" ? resp.headers : null, body.length);
    console.log("Douban splash: version=" + VERSION + " phase=" + mode + " path=" + path + " bytes=" + body.length);
    return $done(mode === "splash-request" ? { response: { status: 200, headers, body } } : { headers, body });
  }

  if (mode === "feature-response") {
    if (!featurePattern.test(url)) return $done({});
    const resp = typeof $response === "object" && $response ? $response : {};
    const status = Number(resp.status || resp.statusCode || 0);
    const rawBody = typeof resp.body === "string" ? resp.body : "";
    if (status && status !== 200) return $done({});
    try {
      const data = JSON.parse(rawBody);
      if (!data || typeof data !== "object" || Array.isArray(data)) return $done({});
      let disabled = 0;
      for (let i = 0; i < FEATURE_FALSE_KEYS.length; i++) {
        const k = FEATURE_FALSE_KEYS[i];
        if (Object.prototype.hasOwnProperty.call(data, k)) {
          data[k] = false;
          disabled++;
        }
      }
      let sdkBefore = 0;
      if (Array.isArray(data.splash_sdk_info)) {
        sdkBefore = data.splash_sdk_info.length;
        data.splash_sdk_info = [];
      }
      const body = asciiJson(data);
      console.log("Douban feature_switch: version=" + VERSION +
        " disabled=" + disabled + " sdk_slots=" + sdkBefore + "->0 bytes=" + body.length);
      return $done({ headers: cleanHeaders(resp.headers, body.length), body });
    } catch (_) {
      return $done({});
    }
  }

  $done({});
})();
