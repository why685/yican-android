package com.yican.recipe;

import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Coordinate validation shared by markers, location and generated navigation links. */
final class DiningMapPolicy {
    static final int MAX_PAYLOAD_CHARS = 192_000;
    static final int MAX_PLACES = 800;
    private DiningMapPolicy() {}

    static String text(JSONObject value, String key, int limit) {
        Object raw = value.opt(key);
        if (!(raw instanceof String)) return "";
        String result = ((String) raw).trim();
        return result.length() > limit ? result.substring(0, limit) : result;
    }

    static boolean isCoordinate(double latitude, double longitude) {
        return Double.isFinite(latitude) && Double.isFinite(longitude)
                && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180
                && !(Math.abs(latitude) < .001 && Math.abs(longitude) < .001);
    }

    static boolean hasVerifiedPoint(JSONObject restaurant) {
        return restaurant != null && restaurant.optBoolean("addressVerified", false)
                && "GCJ02".equals(text(restaurant, "coordinateSystem", 12).replace("-", "").toUpperCase(java.util.Locale.ROOT))
                && !text(restaurant, "address", 500).isEmpty()
                && restaurant.opt("latitude") instanceof Number && restaurant.opt("longitude") instanceof Number
                && isCoordinate(restaurant.optDouble("latitude"), restaurant.optDouble("longitude"));
    }

    static JSONObject restaurant(String json) throws Exception {
        if (json == null || json.length() > 12_000) throw new IllegalArgumentException("餐厅资料过大");
        JSONObject source = new JSONObject(json);
        if (text(source, "name", 120).isEmpty()) throw new IllegalArgumentException("缺少餐厅名称");
        JSONObject safe = new JSONObject();
        for (String key : new String[]{"id", "name", "branch", "address", "province", "city", "district", "poiId"}) {
            safe.put(key, text(source, key, key.equals("address") ? 500 : 120));
        }
        String lookup = source.optString("lookupPoiId");
        if (lookup.matches("B[0-9A-Z]{9,15}") && !hasVerifiedPoint(source)) safe.put("lookupPoiId", lookup);
        if (hasVerifiedPoint(source)) {
            safe.put("latitude", source.optDouble("latitude"));
            safe.put("longitude", source.optDouble("longitude"));
            safe.put("coordinateSystem", "GCJ02");
            safe.put("addressVerified", true);
        } else safe.put("addressVerified", false);
        return safe;
    }

    static JSONObject payload(String json) throws Exception {
        if (json == null || json.length() > MAX_PAYLOAD_CHARS) throw new IllegalArgumentException("地图资料过大");
        JSONObject source = new JSONObject(json), safe = new JSONObject();
        JSONArray input = source.optJSONArray("restaurants"), output = new JSONArray();
        if (input == null || input.length() > MAX_PLACES) throw new IllegalArgumentException("地图最多展示800个地点，请缩小地区范围");
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < input.length(); i++) {
            JSONObject entry = input.optJSONObject(i);
            if (entry == null || !hasVerifiedPoint(entry)) continue;
            JSONObject item = restaurant(entry.toString());
            String id = item.optString("id");
            if (id.isEmpty() || !ids.add(id)) continue;
            item.put("approximate", entry.optBoolean("approximate",false));
            output.put(item);
        }
        if(!source.optString("pinId").isEmpty()){
            safe.put("pinId",text(source,"pinId",120));
            JSONArray center=source.optJSONArray("center");
            if(center!=null && isCoordinate(center.optDouble(0),center.optDouble(1)))
                safe.put("center",new JSONArray().put(center.getDouble(0)).put(center.getDouble(1)));
        }
        safe.put("restaurants", output);
        safe.put("city", text(source, "city", 80));
        safe.put("selectedId", text(source, "selectedId", 120));
        return safe;
    }

    /** Stable screen grid clustering; exact-overlap points remain a selectable group. */
    static List<List<Integer>> cluster(double[][] points, double gridSize) {
        if (!(gridSize > 0) || !Double.isFinite(gridSize)) throw new IllegalArgumentException("Invalid grid size");
        java.util.Map<String, List<Integer>> groups = new java.util.LinkedHashMap<>();
        for (int i = 0; i < points.length; i++) {
            if (points[i].length < 2 || !Double.isFinite(points[i][0]) || !Double.isFinite(points[i][1])) continue;
            String key = (long) Math.floor(points[i][0] / gridSize) + ":" + (long) Math.floor(points[i][1] / gridSize);
            groups.computeIfAbsent(key, ignored -> new ArrayList<>()).add(i);
        }
        return new ArrayList<>(groups.values());
    }
}
