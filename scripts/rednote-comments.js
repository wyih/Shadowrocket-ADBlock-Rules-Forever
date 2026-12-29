// Shared by the regular, nested and preloaded comment lists. Preserve the
// existing fmz200 live/video cache layout and H.265-first selection.
(function () {
  "use strict";
  const url = typeof $request === "object" && $request && $request.url || "";
  const match = /^https:\/\/edith\.xiaohongshu\.com\/api\/sns\/(v5\/note\/comment\/list|v3\/note\/comment\/sub_comments|v1\/interaction\/backup\/comment\/page\/l1|v1\/interaction\/comment\/video\/download)\/?(?:\?|$)/i.exec(url);
  const response = typeof $response === "object" && $response || {};
  if (!match || Number(response.status || response.statusCode || 200) !== 200 ||
      typeof response.body !== "string") return $done({});
  let root;
  try { root = JSON.parse(response.body); } catch (_) { return $done({}); }
  if (!root || !root.data || root.success === false || (root.code != null && Number(root.code) !== 0)) {
    return $done({});
  }
  const data = root.data;
  const liveKey = "fmz200.xiaohongshu.comments.rsp";
  const videoKey = "fmz200.xiaohongshu.comments.videos.rsp";
  const array = value => Array.isArray(value) ? value : [];
  const validUrl = value => typeof value === "string" && /^https?:\/\//i.test(value);
  function read(key) {
    try { return JSON.parse($persistentStore.read(key)) || {}; } catch (_) { return {}; }
  }
  if (/\/download$/i.test(match[1])) {
    const video = data.video;
    if (!video || !video.video_id) return $done({});
    const candidates = array(read(liveKey).livePhotos).concat(array(read(videoKey).videos));
    const item = candidates.find(v => v && v.videId === video.video_id && validUrl(v.videoUrl));
    if (!item || video.video_url === item.videoUrl) return $done({});
    video.video_url = item.videoUrl;
    return $done({ body: JSON.stringify(root) });
  }

  let changed = false;
  let count = 0;
  let noteId = "";
  const live = [], videos = [];
  function collect(media, output) {
    if (!media || !media.video_id || !media.video_info) return;
    let info = media.video_info;
    if (typeof info === "string") {
      try { info = JSON.parse(info); } catch (_) { return; }
    }
    if (!info || !info.stream) return;
    for (const codec of ["h265", "h264"]) {
      let best, area = -1;
      for (const row of array(info.stream[codec])) {
        if (!row || !validUrl(row.master_url)) continue;
        const size = (row.width || 0) * (row.height || 0);
        if (!best || size > area || (size === area && (row.avg_bitrate || 0) > (best.avg_bitrate || 0))) {
          best = row;
          area = size;
        }
      }
      if (best) {
        output.push({ videId: media.video_id, videoUrl: best.master_url });
        return;
      }
    }
  }
  function save(key, field, items) {
    if (!items.length) return;
    const previous = read(key);
    const rows = previous.noteId === noteId && noteId ? items.concat(array(previous[field])) : items;
    const seen = new Set();
    const unique = rows.filter(row => {
      if (!row || !row.videId || seen.has(row.videId)) return false;
      seen.add(row.videId);
      return true;
    });
    try { $persistentStore.write(JSON.stringify({ noteId, [field]: unique.slice(0, 100) }), key); }
    catch (_) { /* Storage errors must not prevent processing still images. */ }
  }
  function disableOverlay(item) {
    const config = item && item.media_save_config;
    if (config && typeof config === "object" && !Array.isArray(config) && config.disable_watermark !== true) {
      config.disable_watermark = true;
      changed = true;
    }
  }
  function visit(comment) {
    if (!comment || typeof comment !== "object") return;
    if (!noteId && comment.note_id) noteId = comment.note_id;
    const pictures = array(comment.pictures);
    if (pictures.length) {
      count += pictures.length;
      disableOverlay(comment);
      if (comment.user && Object.prototype.hasOwnProperty.call(comment.user, "red_id")) {
        delete comment.user.red_id;
        changed = true;
      }
      if (comment.comment_type === 3) { comment.comment_type = 2; changed = true; }
      if (comment.media_source_type === 1) { comment.media_source_type = 0; changed = true; }
      for (const picture of pictures) {
        disableOverlay(picture);
        collect(picture, live);
      }
    }
    for (const video of array(comment.videos)) collect(video, videos);
    for (const reply of array(comment.sub_comments)) visit(reply);
  }
  const comments = Array.isArray(data) ? data : array(data.comments).concat(array(data.sub_comments), array(data.items));
  for (const entry of comments) {
    visit(entry && entry.comment && typeof entry.comment === "object" ? entry.comment : entry);
  }
  save(liveKey, "livePhotos", live);
  save(videoKey, "videos", videos);
  if (count) console.log("RedNote comments 20261230.1 pictures=" + count + " live=" + live.length);
  $done(changed ? { body: JSON.stringify(root) } : {});
})();
