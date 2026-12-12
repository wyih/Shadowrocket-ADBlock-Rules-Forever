// Default JSCore handler for /api/sns/v1/system_service/config.
// Preserves ad/splash field removal and records desensitized watermark config references.
(function () {
  const rawBody = typeof $response !== "undefined" && $response ? $response.body : "";
  if (typeof rawBody !== "string" || !rawBody) {
    $done({});
    return;
  }

  let obj;
  try {
    obj = JSON.parse(rawBody);
  } catch (_) {
    $done({});
    return;
  }

  const removeKeys = ["app_theme", "loading_img", "splash", "store"];
  const removed = [];
  if (obj && obj.data && typeof obj.data === "object") {
    for (let i = 0; i < removeKeys.length; i++) {
      const key = removeKeys[i];
      if (Object.prototype.hasOwnProperty.call(obj.data, key)) {
        delete obj.data[key];
        removed.push(key);
      }
    }

    // Read-only desensitized scan for watermark URLs or flags (no query strings or tokens).
    try {
      const hits = [];
      const keyRe = /watermark|tiny\d*_|logo_url|save_config/i;
      const valRe = /watermark|tiny\d*_|system_config/i;
      const sensitiveKeyRe = /token|cookie|sign|secret|auth|sid|uid|user_id|device|session/i;

      function sanitizeValue(val) {
        if (typeof val === "string") {
          if (/^https?:\/\//i.test(val)) return val.split("?")[0];
          return val.length > 96 ? val.slice(0, 96) + "..." : val;
        }
        if (typeof val === "boolean" || typeof val === "number" || val === null) return val;
        if (Array.isArray(val)) return "[array:" + val.length + "]";
        if (typeof val === "object") return "{keys:" + Object.keys(val).slice(0, 8).join(",") + "}";
        return typeof val;
      }

      function walk(node, path, depth) {
        if (!node || depth > 6 || hits.length >= 25) return;
        if (Array.isArray(node)) {
          for (let i = 0; i < node.length && i < 30 && hits.length < 25; i++) {
            walk(node[i], path + "[" + i + "]", depth + 1);
          }
          return;
        }
        if (typeof node !== "object") return;
        const keys = Object.keys(node);
        for (let i = 0; i < keys.length && hits.length < 25; i++) {
          const k = keys[i];
          if (sensitiveKeyRe.test(k)) continue;
          const v = node[k];
          const p = path ? path + "." + k : k;
          const keyMatch = keyRe.test(k);
          const strMatch = typeof v === "string" && valRe.test(v);
          if (keyMatch || strMatch) {
            hits.push({ path: p, value: sanitizeValue(v) });
          }
          if (v && typeof v === "object") {
            walk(v, p, depth + 1);
          }
        }
      }

      walk(obj.data, "data", 0);
      if (typeof console !== "undefined" && typeof console.log === "function") {
        console.log(
          "RedNote config watermark scan: version=20261212.1 removed=" +
            JSON.stringify(removed) +
            " hits=" +
            hits.length +
            " " +
            JSON.stringify(hits)
        );
      }
    } catch (_) {}
  }

  $done({ body: JSON.stringify(obj) });
})();
