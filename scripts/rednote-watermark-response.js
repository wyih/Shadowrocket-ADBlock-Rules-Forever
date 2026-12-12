// Shadowrocket: use engine=webview so the binary response crosses the JSON bridge as Base64.
// Replaces static watermark assets under /system_config/watermark (tiny3_100.jpg, tiny2_100.jpg, etc.).
const watermarkPattern = /^https:\/\/ci\.(?:xiaohongshu|rnote)\.com\/system_config\/watermark(?:\/[^?]*)?(?:\?|$)/i;
const requestUrl = String(($request && $request.url) || "");
if (watermarkPattern.test(requestUrl)) {
  if (typeof console !== "undefined" && typeof console.log === "function") {
    console.log("RedNote watermark asset replaced: version=20261212.1 path=" + requestUrl.split("?")[0]);
  }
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
