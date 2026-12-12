// Default JSCore handler for /api/sns/v1/system_service/config.
// Removes splash/theme/store ad fields while preserving business config (including watermark_pic_path).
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
  if (obj && obj.data && typeof obj.data === "object") {
    for (let i = 0; i < removeKeys.length; i++) {
      delete obj.data[removeKeys[i]];
    }
  }

  $done({ body: JSON.stringify(obj) });
})();
