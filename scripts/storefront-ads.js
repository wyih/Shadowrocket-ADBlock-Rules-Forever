// Response handlers for the specific retail endpoints listed in the modules.
(function () {
  "use strict";
  const url = typeof $request !== "undefined" && $request.url || "";
  const response = typeof $response !== "undefined" && $response || {};
  const raw = response.body;
  if (Number(response.status || response.statusCode || 200) !== 200 ||
      typeof raw !== "string" || !raw || raw.length > 4194304) return $done({});
  const jd = /^https:\/\/api\.m\.jd\.com\/client\.action\?(?:[^&#?]*&)*functionId=([^&#]+)(?:&|$)/i.exec(url);
  const parcel = /^https:\/\/m\.pinduoduo\.net\/mdkd\/package\?(?:[^&#]*&)*from_app_scan(?:=|&|$)/i.test(url);
  const splash = /^https:\/\/guide-acs\.m\.taobao\.com\/gw\/mtop\.taobao\.wireless\.home\.splash\.awesome\.get(?:\/|\?|$)/i.test(url);
  const popup = /^https:\/\/poplayer\.template\.alibaba\.com\/[\w-]+\.json\/?(?:\?|$)/i.test(url);
  if (!(jd || parcel || splash || popup)) return $done({});

  function exclude(parent, key, property, values) {
    if (Array.isArray(parent?.[key])) {
      parent[key] = parent[key].filter(item => !values.includes(item?.[property]));
    }
  }
  function clean(obj) {
    if (jd) {
      switch (jd[1]) {
        case "start":
          if (Array.isArray(obj.images)) obj.images = [];
          if (obj.showTimesDaily != null) obj.showTimesDaily = 0;
          break;
        case "welcomeHome":
          exclude(obj,"floorList","type",["float","photoCeiling","bottomXview","tabBarAtmosphere","searchIcon"]);
          break;
        case "deliverLayer":
        case "orderTrackBusiness":
          delete obj.bannerInfo;
          exclude(obj,"floors","mId",["banner","jdDeliveryBanner"]);
          break;
        case "getTabHomeInfo":
          delete obj.result?.roofTop;
          break;
        case "myOrderInfo":
          exclude(obj,"floors","mId",["bannerFloor","bpDynamicFloor","plusFloor"]);
          break;
        case "personinfoBusiness":
          exclude(obj,"floors","mId",["bigSaleFloor","newBigSaleFloor","recommendfloor","noticeFloor"]);
          if (Array.isArray(obj.floors)) for (const f of obj.floors) {
            if (f?.mId !== "basefloorinfo") continue;
            delete f.data?.floatLayer;
            delete f.data?.commonPopup;
            delete f.data?.commonPopup_dynamic;
          }
      }
    } else if (parcel) {
      // Keep pickup records, codes and unknown server-side components.
      const props = obj.props?.pageProps;
      if (Array.isArray(props?.serverData)) {
        props.serverData = props.serverData.filter(x => {
          const key = x?.key;
          return typeof key !== "string" || !/(?:goodsRecommend|recommendGoods|marketingPopup|advertisement|bannerAd)/i.test(key);
        });
      }
    } else if (splash) {
      const sections = obj.data?.containers?.splash_home_base?.base?.sections;
      if (Array.isArray(sections)) for (const s of sections) {
        const slot = s?.bizData?.["taobao-splash"];
        if (Array.isArray(slot?.data)) slot.data = [];
      }
      for (const k of ["resources","caches"]) if (Array.isArray(obj.data?.[k])) obj.data[k] = [];
    } else if (popup && (Array.isArray(obj.mainRes?.images) || Array.isArray(obj.res?.videos))) {
      if (obj.enable === true) obj.enable = false;
      for (const group of [obj.mainRes, obj.res]) {
        for (const k of ["images","videos"]) if (Array.isArray(group?.[k])) group[k] = [];
      }
    }
  }

  function rewrite(text) {
    // Preserve long numeric order IDs, including numbers inside embedded JSON.
    if (text.includes("\\u0000")) return text;
    const protectedText = text.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
      s => /^-?\d{16,}$/.test(s) ? '"\\u0000' + s + '"' : s);
    const root = JSON.parse(protectedText);
    if (!root || typeof root !== "object" || root.success === false || root.error) return text;
    const before = JSON.stringify(root);
    clean(root);
    const after = JSON.stringify(root);
    if (before === after) return text;
    const result = after.replace(/"\\u0000(-?\d{16,})"/g, "$1");
    return parcel ? result.replace(/</g, "\\u003c") : result;
  }
  let result = raw;
  try {
    result = parcel ? raw.replace(/(<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>)([\s\S]*?)(<\/script>)/i,
      (_, open, body, close) => open + rewrite(body) + close) : rewrite(raw);
  } catch (_) { result = raw; }
  $done(result === raw ? {} : {body:result});
})();
