// Shadowrocket: use engine=webview so the binary response crosses the JSON bridge as Base64.
// Replaces static watermark assets under /system_config/watermark (tiny3_100.jpg, tiny2_100.jpg, etc.).
const watermarkPattern = /^https:\/\/ci\.(?:xiaohongshu|rnote)\.com\/system_config\/watermark(?:\/[^?]*)?(?:\?|$)/i;
const requestUrl = String(($request && $request.url) || "");
if (watermarkPattern.test(requestUrl)) {
  console.log("RedNote overlay 20261230.1 transparent=" + (/\brn_blank=20261230\.1\b/.test(requestUrl) ? "versioned" : "original"));
  $done({
    response: {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": "313"
      },
      body: "iVBORw0KGgoAAAANSUhEUgAAAIoAAABICAYAAAApp23bAAAAAXNSR0IArs4c6QAAAPNJREFUeJztzrEJADAQxLDL/ktnhe+MwYV6bdtLDvBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBAHPBABD5ZdSbRtmSyIgAAAABJRU5ErkJggg==",
      "body-base64": true
    }
  });
} else {
  $done({});
}
