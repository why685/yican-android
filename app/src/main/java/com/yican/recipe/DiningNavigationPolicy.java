package com.yican.recipe;

import org.json.JSONObject;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Builds known destinations only. Caller never provides a raw URL or intent URI. */
final class DiningNavigationPolicy {
    private DiningNavigationPolicy() {}
    private static String encode(String value) {
        try { return URLEncoder.encode(value, StandardCharsets.UTF_8.name()).replace("+", "%20"); }
        catch (java.io.UnsupportedEncodingException impossible) { throw new IllegalStateException(impossible); }
    }
    private static String number(double value) { return String.format(Locale.ROOT, "%.7f", value); }

    static String url(JSONObject restaurant, String provider) {
        return url(restaurant, provider, "");
    }

    static String url(JSONObject restaurant, String provider, String tencentKey) {
        String lookup = restaurant.optString("lookupPoiId");
        if (("amap".equals(provider) || "web".equals(provider)) &&
                !DiningMapPolicy.hasVerifiedPoint(restaurant) && lookup.matches("B[0-9A-Z]{9,15}")) {
            return "https://uri.amap.com/poidetail?poiid=" + lookup + "&src=YiCan&callnative=" +
                    ("amap".equals(provider) ? "1" : "0");
        }
        String name = encode(restaurant.optString("name"));
        String city = restaurant.optString("city");
        String branch = restaurant.optString("branch");
        if (branch.matches(".*(原片|待确认|线索|未明确).*")) branch = "";
        String query = encode(((city.isEmpty() ? restaurant.optString("province") : city) + " " +
                restaurant.optString("name") + " " + branch + " " + restaurant.optString("address")).trim());
        String poi = restaurant.optString("poiId");
        String destinationId = poi.matches("B[0-9A-Z]{9,15}") ? "&did=" + poi : "";
        boolean exact = DiningMapPolicy.hasVerifiedPoint(restaurant);
        String lat = exact ? number(restaurant.optDouble("latitude")) : "";
        String lng = exact ? number(restaurant.optDouble("longitude")) : "";
        switch (provider) {
            case "amap":
                return exact ? "amapuri://route/plan/?sourceApplication=YiCan&dlat=" + lat + "&dlon=" + lng + "&dname=" + name + destinationId + "&dev=0&t=0"
                        : "androidamap://poi?sourceApplication=YiCan&keywords=" + query + "&dev=0";
            case "baidu":
                // URI explicitly accepts GCJ02; do not convert to BD09 then label as GCJ02.
                return exact ? "baidumap://map/direction?destination=latlng:" + lat + "," + lng + "|name:" + name + "&coord_type=gcj02&mode=driving&src=andr.YiCan"
                        : "baidumap://map/place/search?query=" + query + "&region=" + encode(restaurant.optString("city")) + "&src=andr.YiCan";
            case "tencent":
                // Native Tencent URI requires a developer referer Key. Without one,
                // use Android's place-search intent rather than inventing a Key or GPS coordinates.
                if (tencentKey == null || tencentKey.trim().isEmpty()) return "geo:0,0?q=" + query;
                return exact ? "qqmap://map/routeplan?type=drive&to=" + name + "&tocoord=" + lat + "," + lng + "&referer=" + encode(tencentKey)
                        : "qqmap://map/search?keyword=" + query + "&region=" + encode(restaurant.optString("city")) + "&referer=" + encode(tencentKey);
            case "web":
                return exact ? "https://uri.amap.com/navigation?to=" + lng + "," + lat + "," + name + "&mode=car&coordinate=gaode&src=YiCan&callnative=0"
                        : "https://uri.amap.com/search?keyword=" + query + "&city=" + encode(restaurant.optString("city")) + "&view=map&src=YiCan";
            default: throw new IllegalArgumentException("不支持的地图类型");
        }
    }
}
