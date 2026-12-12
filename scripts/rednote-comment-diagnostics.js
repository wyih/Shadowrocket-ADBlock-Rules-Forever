// Keep fmz200's pinned comment filter and record desensitized video & picture watermark metadata.
(function () {
  const revision = "5d5f63fcf98bc69d5f8f1b1bae6f86a01ee4bb97";
  const cacheKey = "wyih.rednote.comments.source." + revision;
  const videoAnchor = "const picObj = JSON.parse(picture.video_info);";
  const commentAnchor = "replaceRedIdWithFmz200(obj.data);";
  const videoDiagnostic = `
      try {
        const media = { keys: Object.keys(picObj) };
        for (const key of Object.keys(picObj)) {
          if (/stream|consumer|origin|media|water|url|key/i.test(key)) media[key] = picObj[key];
        }
        console.log("RedNote live candidates: version=20261212.1 " +
          JSON.stringify({ video_id: picture.video_id, media }));
      } catch (_) {}
  `;
  const pictureDiagnostic = `
      try {
        const summary = { comment_count: 0, picture_comments: 0, sample: null, data_wm_keys: [] };
        const wmKeyRe = /water|mark|save|logo|tiny|disable/i;
        function safeUrlPattern(u) {
          if (typeof u !== "string" || !/^https?:\\/\\//i.test(u)) return null;
          const noQuery = u.split("?")[0];
          const m = noQuery.match(/^(https?:\\/\\/[^/]+)(\\/[^!]*)(!.*)?$/i);
          if (!m) return noQuery.slice(0, 64);
          const segs = m[2].split("/").filter(Boolean);
          const prefix = segs.length > 1 ? "/" + segs[0] + "/<id>" : "/<id>";
          return m[1] + prefix + (m[3] || "");
        }
        if (obj && obj.data && typeof obj.data === "object") {
          for (const k of Object.keys(obj.data)) {
            if (wmKeyRe.test(k)) summary.data_wm_keys.push(k);
          }
          const list = Array.isArray(obj.data.comments) ? obj.data.comments : [];
          summary.comment_count = list.length;
          for (const c of list) {
            const pics = Array.isArray(c && c.pictures) ? c.pictures : [];
            if (!pics.length) continue;
            summary.picture_comments++;
            if (!summary.sample) {
              const p = pics[0] || {};
              const urlShapes = {};
              for (const uk of ["url_default", "url_pre", "url", "origin_url"]) {
                const s = safeUrlPattern(p[uk]);
                if (s) urlShapes[uk] = s;
              }
              if (Array.isArray(p.info_list)) {
                urlShapes.info_list = p.info_list.slice(0, 4).map(it => ({
                  scene: it && it.image_scene,
                  url: safeUrlPattern(it && it.url)
                }));
              }
              const wmFields = {};
              for (const pk of Object.keys(p)) {
                if (wmKeyRe.test(pk)) {
                  const pv = p[pk];
                  wmFields[pk] = typeof pv === "string" ? (safeUrlPattern(pv) || pv.slice(0, 40)) : pv;
                }
              }
              const cWmKeys = Object.keys(c || {}).filter(k => wmKeyRe.test(k));
              summary.sample = {
                comment_type: c.comment_type,
                media_source_type: c.media_source_type,
                comment_wm_keys: cWmKeys,
                picture_keys: Object.keys(p),
                url_shapes: urlShapes,
                picture_wm_fields: wmFields
              };
            }
          }
        }
        if (summary.picture_comments > 0 || summary.data_wm_keys.length > 0) {
          console.log("RedNote comment picture diag: version=20261212.1 " + JSON.stringify(summary));
        }
      } catch (_) {}
  `;

  function execute(source) {
    // Instrument the known extraction points read-only; leave selection and replacement unchanged.
    if (source.split(videoAnchor).length === 2) source = source.replace(videoAnchor, videoAnchor + videoDiagnostic);
    else console.log("RedNote live candidates: extraction point unavailable");
    if (source.split(commentAnchor).length === 2) source = source.replace(commentAnchor, commentAnchor + pictureDiagnostic);
    try { eval(source); } catch (_) {
      console.log("RedNote comment filter: execution failed");
      $done({});
    }
  }

  const cached = $persistentStore.read(cacheKey);
  if (typeof cached === "string" && cached) return execute(cached);
  const url = "https://raw.githubusercontent.com/fmz200/wool_scripts/" + revision +
    "/Scripts/xiaohongshu/xiaohongshu.js";
  $httpClient.get({ url, timeout: 3 }, (error, response, source) => {
    if (error || !response || response.status !== 200 || typeof source !== "string" || !source.trim()) {
      console.log("RedNote comment filter: upstream download failed");
      return $done({});
    }
    $persistentStore.write(source, cacheKey);
    execute(source);
  });
})();
