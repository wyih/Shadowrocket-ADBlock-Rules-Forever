// The gateway also handles sign-in, availability, bookings and payments.
// A matching URL alone must never be sufficient to replace a response.
(function () {
  "use strict";
  const req = typeof $request === "object" && $request || {};
  if (!/^https:\/\/mobile\.12306\.cn\/otsmobile\/app\/mgs\/mgw\.htm\/?(?:\?|$)/i.test(req.url || "")) return $done({});
  const headers = req.headers || {};
  const keys = Object.keys(headers).filter(k => k.toLowerCase() === "operation-type");
  if (keys.length !== 1 || !["com.cars.otsmobile.integration.activityBanner",
        "com.cars.otsmobile.paySuccBuss.bussEntryShow"].includes(headers[keys[0]])) return $done({});
  $done({response:{status:200,headers:{"Content-Type":"application/json","Cache-Control":"no-store"},body:"{}"}});
})();
