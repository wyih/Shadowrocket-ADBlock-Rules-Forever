// Clean Douban splash responses while preserving envelope fields, and emit
// privacy-safe structural traces for splash and feature_switch diagnostics.
(function () {
  const VERSION = "20261208.4";
  const url = typeof $request === "object" && $request && typeof $request.url === "string" ? $request.url : "";
  const mode = typeof $argument === "string" ? $argument : "";
  const splashPattern = /^https?:\/\/api\.douban\.com(\/v\d+\/app_ads\/splash_(?:show|bid|preload))(?:\/|\?|$)/i;
  const featurePattern = /^https?:\/\/frodo\.douban\.com(\/api\/v\d+\/feature_switch)(?:\?|$)/i;

  const ENVELOPE_KEYS = new Set([
    "r", "code", "status", "ret", "msg", "message", "ok", "success",
    "localized_message", "request_id"
  ]);
  const CONTAINER_KEYS = new Set([
    "data", "result", "payload", "config", "splash_config", "sdk_config",
    "bidding", "sdk_bidding", "settings", "extra"
  ]);
  const AD_OBJECT_KEY = /^(?:ad|splash_ad|winner|creative|material|gdt|csj|pangolin|jd|baidu|sdk_ad|third_party)$/i;
  const AD_MAP_KEY = /^(?:ads|splashes|creatives|items|list|materials|preloads|slots|units)$/i;
  const DISABLE_BOOL_KEY = /enable|show|open|allow|preload|cache|bid|splash|ad_|_ad$|^ad$|ads|sdk|force|valid|has_|need_|should_/i;
  const ZERO_NUM_KEY = /duration|countdown|show_time|display_time|skip_time|delay|timeout|ttl|cache|max_size|count|limit|weight|priority|ecpm|price|bid|expire/i;
  const KEEP_NUM_KEY = /^(?:r|code|status|ret|timestamp|server_time|now|ts)$/i;
  const CLEAR_STR_KEY = /url|uri|img|image|video|media|html|template|creative|ad_id|unit|placement|pos_id|app_id|slot|monitor|track|click|imp|src|link|target|scheme|deeplink|landing/i;
  const FEATURE_KEY = /splash|ad_|_ad$|^ad$|ads|gdt|csj|pangolin|toutiao|kuaishou|tanx|jd_|bid|erebor|elves|dacp|banner|countdown|preload|cache|skip|launch|startup|hot_start|cold_start|commercial|sdk|dale|open_screen/i;
  const SAFE_ENUM_KEY = /^(?:ad_type|render_type|provider|sdk|status|mode|type)$/i;
  const SAFE_ENUM_VAL = /^[A-Za-z][A-Za-z0-9_-]{0,23}$/;

  function asciiJson(value) {
    return JSON.stringify(value).replace(/[\u007f-\uffff]/g, function (ch) {
      return "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
    });
  }

  function safeScalar(key, val) {
    if (val === null) return "null";
    const t = typeof val;
    if (t === "boolean") return String(val);
    if (t === "number") {
      if (!Number.isFinite(val)) return "num";
      return Math.abs(val) <= 1000000 ? String(val) : "num(big)";
    }
    if (t === "string") {
      if (SAFE_ENUM_KEY.test(key) && SAFE_ENUM_VAL.test(val)) return val;
      return "str(" + val.length + ")";
    }
    return t;
  }

  function summarizeSchema(value, depth, parentKey) {
    if (value === null || typeof value !== "object") {
      return safeScalar(parentKey || "", value);
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return "arr[0]";
      const first = value[0];
      if (first && typeof first === "object" && !Array.isArray(first) && depth < 3) {
        const sampleKeys = Object.keys(first).slice(0, 12);
        return "arr[" + value.length + "]{" + sampleKeys.join(",") + "}";
      }
      return "arr[" + value.length + "](" + typeof first + ")";
    }
    const keys = Object.keys(value);
    if (depth >= 2) return "obj{" + keys.length + "}";
    const out = {};
    for (let i = 0; i < Math.min(keys.length, 20); i++) {
      const k = keys[i];
      out[k] = summarizeSchema(value[k], depth + 1, k);
    }
    if (keys.length > 20) out._more = keys.length - 20;
    return out;
  }

  function scrubSplash(value, depth) {
    if (Array.isArray(value)) return [];
    if (!value || typeof value !== "object") return value;
    const out = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = value[k];
      if (ENVELOPE_KEYS.has(k)) {
        out[k] = v;
        continue;
      }
      if (Array.isArray(v)) {
        out[k] = [];
        continue;
      }
      if (v && typeof v === "object") {
        if (AD_OBJECT_KEY.test(k)) {
          out[k] = null;
        } else if (AD_MAP_KEY.test(k)) {
          out[k] = {};
        } else if (depth < 4 && (CONTAINER_KEYS.has(k) || depth === 0)) {
          out[k] = scrubSplash(v, depth + 1);
        } else {
          out[k] = {};
        }
        continue;
      }
      if (typeof v === "boolean") {
        out[k] = DISABLE_BOOL_KEY.test(k) ? false : v;
        continue;
      }
      if (typeof v === "number") {
        out[k] = !KEEP_NUM_KEY.test(k) && ZERO_NUM_KEY.test(k) ? 0 : v;
        continue;
      }
      if (typeof v === "string") {
        out[k] = CLEAR_STR_KEY.test(k) ? "" : v;
        continue;
      }
      out[k] = v;
    }
    return out;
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

  function collectFeatureMatches(value, prefix, depth, out) {
    if (out.length >= 60 || depth > 4 || value === null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (let i = 0; i < Math.min(value.length, 40) && out.length < 60; i++) {
        const item = value[i];
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const idKey = typeof item.key === "string" ? item.key
            : typeof item.name === "string" ? item.name
            : typeof item.id === "string" ? item.id : "";
          if (idKey && FEATURE_KEY.test(idKey)) {
            const valField = Object.prototype.hasOwnProperty.call(item, "value") ? item.value
              : Object.prototype.hasOwnProperty.call(item, "enabled") ? item.enabled
              : Object.prototype.hasOwnProperty.call(item, "enable") ? item.enable
              : Object.prototype.hasOwnProperty.call(item, "status") ? item.status : undefined;
            const desc = valField !== undefined ? safeScalar(idKey, valField) : "obj{" + Object.keys(item).length + "}";
            out.push(prefix + "[" + idKey + "]=" + desc);
          }
        }
      }
      return;
    }
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length && out.length < 60; i++) {
      const k = keys[i];
      const v = value[k];
      const path = prefix ? prefix + "." + k : k;
      if (FEATURE_KEY.test(k)) {
        if (v === null || typeof v !== "object") {
          out.push(path + "=" + safeScalar(k, v));
        } else if (Array.isArray(v)) {
          out.push(path + "=arr[" + v.length + "]");
        } else {
          out.push(path + "=obj{" + Object.keys(v).slice(0, 8).join(",") + "}");
        }
      }
      if (v && typeof v === "object") {
        collectFeatureMatches(v, path, depth + 1, out);
      }
    }
  }

  const resp = typeof $response === "object" && $response ? $response : {};
  const status = Number(resp.status || resp.statusCode || 0);
  const rawBody = typeof resp.body === "string" ? resp.body : "";

  if (mode === "feature-trace") {
    const fm = featurePattern.exec(url);
    if (!fm) return $done({});
    try {
      const parsed = JSON.parse(rawBody);
      const topKeys = Array.isArray(parsed)
        ? ["arr[" + parsed.length + "]"]
        : parsed && typeof parsed === "object" ? Object.keys(parsed) : [typeof parsed];
      const matches = [];
      collectFeatureMatches(parsed, "", 0, matches);
      console.log("Douban feature_switch trace: version=" + VERSION +
        " status=" + status + " bytes=" + rawBody.length +
        " top=" + topKeys.length + " top_keys=" + JSON.stringify(topKeys.slice(0, 25)) +
        " matches=" + JSON.stringify(matches));
    } catch (_) {
      console.log("Douban feature_switch trace: version=" + VERSION +
        " status=" + status + " bytes=" + rawBody.length + " non_json=1");
    }
    return $done({});
  }

  if (mode === "splash-response") {
    const sm = splashPattern.exec(url);
    if (!sm) return $done({});
    const path = sm[1];
    try {
      const parsed = JSON.parse(rawBody);
      const schema = summarizeSchema(parsed, 0, "");
      const cleaned = scrubSplash(parsed, 0);
      const outBody = asciiJson(cleaned);
      console.log("Douban splash response: version=" + VERSION +
        " path=" + path + " status=" + status +
        " raw=" + rawBody.length + " out=" + outBody.length +
        " schema=" + JSON.stringify(schema));
      return $done({ headers: cleanHeaders(resp.headers, outBody.length), body: outBody });
    } catch (_) {
      const fallback = "{}";
      console.log("Douban splash response: version=" + VERSION +
        " path=" + path + " status=" + status +
        " raw=" + rawBody.length + " non_json=1");
      if (status && status !== 200) return $done({});
      return $done({ headers: cleanHeaders(resp.headers, fallback.length), body: fallback });
    }
  }

  $done({});
})();
