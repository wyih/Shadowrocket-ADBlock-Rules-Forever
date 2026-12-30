// Amap promotions. Leave route geometry, transit options and navigation alerts alone.
(function () {
  "use strict";
  const url = typeof $request !== "undefined" && $request.url || "";
  const path = url.split("?")[0].replace(/\/$/, "");
  const res = typeof $response !== "undefined" && $response || {};
  const text = res.body;
  if (!(/^https:\/\/(?:m5|m5-zb|info)\.amap\.com\/ws\/(?:aos\/perception\/publicTravel\/beforeNavi|bus\/plan\/integrate|perception\/drive\/route(?:Info|Plan)|c3frontend\/(?:af-(?:hotel|launch)\/page\/main|af-nearby\/nearby)|faas\/amap-navigation\/(?:card-service-plan-home|main-page)|boss\/(?:car\/order\/content_info|order_web\/friendly_information)|promotion-web\/resource(?:\/home)?|shield\/(?:frogserver\/aocs\/updatable\/1|search_bff\/hotword|search_poi\/(?:mps|search\/sp|sug|tips_operation_location)|dsp\/profile\/index\/nodefaasv3|search\/(?:nearbyrec_smart|common\/coupon\/info|poi\/detail)))$/i.test(path)) || Number(res.status || res.statusCode || 200) !== 200 ||
      typeof text !== "string" || !text || text.length > 4194304) return $done({});

  const object = x => x && typeof x === "object" && !Array.isArray(x);
  const list = x => Array.isArray(x) ? x : [];
  function clean(data) {
    function omit(parent, fields) {
      if (object(parent)) for (const key of fields) delete parent[key];
    }
    function trim(rows, key) {
      if (!Array.isArray(rows?.[key])) return;
      rows[key] = rows[key].filter(item => {
        if (!object(item)) return true;
        const label = item.item_type || item.dataKey || item.type;
        return item.is_ad !== 1 && item.isAd !== true && !/^ads-\d+/.test(item.dynamic_id_s) &&
          !["brandAdCard","toplist_al","advertisement","CouponPortalCard","CouponWidget","ad","adCard"].includes(label);
      });
    }
    const modules = data.modules;
    if (/\/perception\/drive\/route(?:Plan|Info)$/.test(path)) {
      trim(data.tbt, "event");
      trim(data.front_end, "download");
      trim(data.front_end, "guide_tips");
    } else if (path.endsWith("/beforeNavi")) {
      for (const key of ["bus_plan_bottom_event","bus_plan_bottom_tips","bus_plan_segment_event"]) {
        trim(data.common_data?.[key], "data");
      }
    } else if (path.endsWith("/bus/plan/integrate")) {
      for (const key of ["data","tips"]) if (Array.isArray(data.banner_lists?.[key])) data.banner_lists[key] = [];
    } else if (path.endsWith("/content_info")) {
      for (const group of [data.lubanData?.benefitsCard,data.lubanData?.popup,
          data.matrixData?.DiversionCard,data.matrixData?.c3DiversionCard]) {
        if (Array.isArray(group?.dataList)) group.dataList = [];
      }
    } else if (path.endsWith("/friendly_information")) {
      omit(data["105"],["banners","carouselTips","integratedBanners"]);
    } else if (path.includes("/promotion-web/resource")) {
      omit(data,["bubble","charlie","popup","push"]);
    } else if (path.endsWith("/updatable/1")) {
      // Keep the startup filter working even when native body rewriting is unavailable.
      for (const key of ["SplashScreenControl","splashscreen","splashview_config"]) {
        if (key in data) data[key] = {status:1, version:"", value:""};
      }
      omit(data,["route_banner","routeresult_banner","feedback_banner","taxi_activity","nearby_business_popup"]);
    } else if (path.endsWith("/hotword")) {
      if (Array.isArray(data.headerHotWord)) data.headerHotWord = [];
    } else if (path.endsWith("/common/coupon/info") || path.endsWith("/tips_operation_location")) {
      omit(data,["coupon","couponList","coupon_list"]);
    } else if (path.includes("/search_poi/")) {
      for (const group of [data.list_data,modules?.not_parse_result?.data?.list_data,modules?.list_data?.data]) {
        trim(group,"content");
        for (const row of list(group?.content)) omit(row,["tips_operation_info"]);
      }
      trim(data,"tip_list");
    } else {
      omit(modules,["CouponPortalCard","CouponWidget","banner","contentPoster","C1EndNaviEngine"]);
      for (const field of ["children","cardList","mapBizList","modules"]) trim(data,field);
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
