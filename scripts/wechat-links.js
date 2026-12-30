// Shadowrocket response hook. Only the user can open the destination.
(() => {
  const endpoint = /^https:\/\/(?:weixin110\.qq\.com|security\.wechat\.com)\/cgi-bin\/mmspamsupport-bin\/newredirectconfirmcgi\?/i;
  const warning = /诈骗|欺诈|钓鱼|恶意|危险|风险|停止访问|禁止访问|已拦截|违规|封禁|\b(?:unsafe|blocked|fraud|phishing|malware|dangerous)\b/i;

  function confirmation(html) {
    // Parse one JSON assignment, never evaluate JavaScript from the page.
    const assignment = /\b(?:var|let|const)\s+cgiData\s*=\s*/g;
    const match = assignment.exec(html);
    if (!match) return;
    const open = html.lastIndexOf("<script", match.index);
    if (open < 0 || !/^<script\b[^>]*>\s*$/.test(html.slice(open, match.index))) return;
    const start = assignment.lastIndex;
    const end = html.indexOf("</script>", start);
    if (end < 0 || end - start > 65536 || assignment.test(html)) return;
    const data = JSON.parse(html.slice(start, end).trim().replace(/;$/, ""));
    if (!data || !["gray", "newgray", "empty"].includes(data.type)) return;
    if (warning.test([data.title, data.desc, data.msg, data.tips, data.reason].join(" "))) return;
    if (warning.test(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ""))) return;
    if (typeof data.url === "string" && data.url) return data.url;
    // Some confirmation pages put just the address in the description.
    if (typeof data.desc === "string") {
      return data.desc.trim().replace(/^(?:即将访问|将要访问|即将跳转至)\s*[：:]?\s*/, "");
    }
  }

  function destination(input) {
    if (!input || input.length > 8192) return;
    // Decode HTML separators once. Keep signed parameters and percent escapes intact.
    const url = input.replace(/&(?:amp|#0*38|#x0*26);/gi, "&");
    if (/[\s\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\\<>"']|%(?:00|0a|0d)/i.test(url)) return;
    const parts = /^(https?):\/\/([a-z0-9.-]+)(?=\/|[?#]|$)/i.exec(url);
    if (!parts) return;
    const scheme = parts[1].toLowerCase();
    const host = parts[2].toLowerCase();
    const labels = host.split(".");
    if (host.length > 253 || labels.length < 2 ||
        !labels.every(l => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) ||
        !/^[a-z]{2,63}$/.test(labels[labels.length - 1]) ||
        /(?:^|\.)(?:localhost|local|lan|internal|home\.arpa|weixin110\.qq\.com|security\.wechat\.com)$/.test(host)) return;
    return {url, host, scheme};
  }

  try {
    if (!endpoint.test($request.url) || ($request.method && $request.method !== "GET")) return;
    const status = $response.status ?? $response.statusCode;
    if (status !== undefined && Number(status) !== 200) return;
    const headers = $response.headers || {};
    const type = headers["content-type"] || headers["Content-Type"];
    if (type && !/^text\/html(?:\s*;|$)/i.test(type)) return;
    const html = $response.body;
    if (typeof html !== "string" || html.length > 1024 * 1024) return;
    const link = destination(confirmation(html));
    if (!link) return;
    const alipay = link.host === "qr.alipay.com" && link.scheme === "https";
    const target = alipay
      ? "alipays://platformapi/startapp?appId=20000067&url=" + encodeURIComponent(link.url)
      : link.url;
    // Shadowrocket takes a URL string as its fourth argument. Keep paths out of previews.
    $notification.post("微信外部链接", link.scheme + "://" + link.host,
      alipay ? "点按在支付宝中打开" : "点按在浏览器中打开", target);
  } catch (_) {
    // Unrecognized page or notifications unavailable. Do not log the user's link.
  } finally {
    $done({});
  }
})();
