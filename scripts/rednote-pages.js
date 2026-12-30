// RedNote feeds and photo metadata. Leave the separate comment, launch and PNG handlers intact.
(function () {
  "use strict";
  const url = typeof $request !== "undefined" && $request.url || "";
  const path = url.split("?")[0].replace(/\/$/, "");
  const res = typeof $response !== "undefined" && $response || {};
  const text = res.body;
  if (!(/^https:\/\/edith\.xiaohongshu\.com\/api\/sns\/(?:v1\/(?:note\/(?:imagefeed|live_photo\/save)|system\/service\/ui\/config)|v2\/(?:note\/(?:feed|widgets)|user\/followings\/followfeed)|v3\/note\/videofeed|v4\/followfeed|v5\/recommend\/user\/follow_recommend|v10\/search\/notes)$/.test(path)) || Number(res.status || res.statusCode || 200) !== 200 ||
      typeof text !== "string" || !text || text.length > 4194304) return $done({});

  const object = x => x && typeof x === "object" && !Array.isArray(x);
  const list = x => Array.isArray(x) ? x : [];
  function clean(data) {
    const key = "redBookLivePhoto";
    const isMedia = value => typeof value === "string" && /^https?:\/\/[^/\s]+\/\S+$/i.test(value);
    if (path.endsWith("/live_photo/save")) {
      let stored;
      try { stored = list(JSON.parse($persistentStore.read(key) || "[]")); } catch (_) { return; }
      for (const out of list(data.datas)) {
        if (!out?.file_id || !isMedia(out.url)) continue;
        const source = stored.find(p => p?.file_id === out.file_id && isMedia(p.url));
        if (source) out.url = source.url;
      }
    } else if (/\/note\/(imagefeed|feed|videofeed)$/.test(path)) {
      const live = [];
      function visit(note) {
        if (!object(note)) return;
        if (object(note.media_save_config)) {
          note.media_save_config.disable_watermark = true;
          if ("disable_weibo_cover" in note.media_save_config) note.media_save_config.disable_weibo_cover = true;
        }
        for (const image of list(note.images_list || note.image_list)) {
          const file = image?.live_photo_file_id;
          const media = image?.live_photo?.media;
          if (!file || !media) continue;
          const row = list(media.stream?.h265).concat(list(media.stream?.h264)).find(x => isMedia(x?.master_url));
          if (row && !live.some(x => x.file_id === file)) {
            live.push({file_id:file, video_id:media.video_id, url:row.master_url});
          }
        }
      }
      for (const group of Array.isArray(data) ? data : [data]) {
        visit(group);
        list(group?.note_list).forEach(visit);
      }
      if (live.length) {
        try { $persistentStore.write(JSON.stringify(live.slice(0, 60)), key); } catch (_) {}
      }
    } else if (path.endsWith("/ui/config")) {
      for (const group of [data.sideConfigHomepage, data.sideConfigPersonalPage]) {
        if (object(group?.componentConfig)) delete group.componentConfig.sidebar_config_cny_2025;
      }
    } else if (path.endsWith("/note/widgets")) {
      delete data.cooperate_binds;
      delete data.note_next_step;
    } else if (path.endsWith("/user/follow_recommend")) {
      if (data.title === "你可能感兴趣的人" && Array.isArray(data.rec_users)) data.rec_users = [];
    } else if (Array.isArray(data.items)) {
      data.items = data.items.filter(row => {
        const info = row?.ads_info;
        return !(row?.recommend_reason === "recommend_user" || row?.is_ad === 1 ||
          row?.is_ad === true || row?.has_ads_tag === true || /^(ad|ads|ads_note)$/i.test(row?.model_type) ||
          (object(info) && Object.keys(info).length > 0));
      });
    }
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
