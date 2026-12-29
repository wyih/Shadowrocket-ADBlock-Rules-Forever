// Only the dedicated overlay is redirected. A stable version changes the old
// image cache key once. Both RedNote modules serve this URL locally.
(function () {
  const version = "20261230.1";
  const overlay = "https://ci.xiaohongshu.com/system_config/watermark/tiny3_100.jpg?rn_blank=" + version;
  const response = typeof $response === "object" && $response || {};
  const rawBody = response.body;
  if (Number(response.status || response.statusCode || 200) !== 200 ||
      typeof rawBody !== "string" || !rawBody) return $done({});

  let obj;
  try {
    obj = JSON.parse(rawBody);
  } catch (_) {
    $done({});
    return;
  }

  const data = obj && obj.data;
  if (!data || Array.isArray(data) || typeof data !== "object" || obj.success === false ||
      (obj.code != null && Number(obj.code) !== 0)) return $done({});

  let changed = false;
  for (const key of ["app_theme", "loading_img", "splash", "store"]) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      delete data[key];
      changed = true;
    }
  }
  const path = data.watermark_pic_path;
  const replace = typeof path === "string" && /^(?:https?:)?\/\/ci\.(?:xiaohongshu|rnote)\.com\/system_config\/watermark(?:[/?]|$)/i.test(path);
  if (replace && path !== overlay) {
    data.watermark_pic_path = overlay;
    changed = true;
  }
  console.log("RedNote config " + version + " overlay=" + (replace ? "local" : path ? "unknown" : "absent"));
  $done(changed ? { body: JSON.stringify(obj) } : {});
})();
