package com.yican.recipe;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import com.amap.api.maps.MapsInitializer;
import com.amap.api.services.core.PoiItem;
import com.amap.api.services.core.ServiceSettings;
import com.amap.api.services.poisearch.PoiResult;
import com.amap.api.services.poisearch.PoiSearch;
import org.json.JSONArray;
import org.json.JSONObject;

/** Entry point for the packaged offline page. No arbitrary URLs are executed. */
final class DiningMapController {
    static final int MAP_REQUEST = 1031;
    static final boolean MAPS_ENABLED = true;
    private static final String PRIVACY_PREFS = "yican_map_privacy_v1";
    private final MainActivity activity;
    private final WebView webView;
    private final DiningLocationController location;
    private volatile boolean destroyed;
    private int searchGeneration;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable searchTimeout;
    private String lastCamera;
    private String lastMapSignature;
    private String openedSignature;

    DiningMapController(MainActivity activity, WebView webView) {
        this.activity = activity; this.webView = webView;
        location = new DiningLocationController(activity, data -> send("onDiningLocation", data));
    }
    private DiningPreview preview;
    private String previewData="";
    private boolean requested, stopped;
    private int[] bounds;
    void focusPreview(double lat,double lng,boolean here){
        activity.runOnUiThread(()->{if(!destroyed&&preview!=null)preview.focus(lat,lng,here);});
    }
    void previewMap(String json,int x,int y,int width,int height,int top,int bottom){
        activity.runOnUiThread(()->{
            if(destroyed)return;
            if(width<=0||height<=0||bottom<=top){
                bounds=null;
                if(preview!=null)preview.hide();
                return;
            }
            if(width>webView.getWidth()+4||height>webView.getHeight()+4||top<0||bottom>height)return;
            if(!json.isEmpty())previewData=json;
            bounds=new int[]{x,y,width,height,top,bottom};
            if(!configured()||previewData.isEmpty()||stopped)return;
            if(!privacyAgreed(activity)){
                if(!requested){
                    requested=true;
                    consent(this::showPreview,()->{});
                }
            }else showPreview();
        });
    }
    private void showPreview(){
        if(destroyed||stopped||bounds==null)return;
        try{
            if(preview==null){
                initializePrivacy();
                preview=new DiningPreview(activity,webView,
                    id->sendRaw("onDiningMapOpen",JSONObject.quote(id)),box->sendRaw("onDiningBounds",box.toString()));
            }
            preview.show(bounds,previewData);
        }catch(Exception|LinkageError ignored){if(preview!=null)preview.hide();}
    }
    void resume(){stopped=false;if(preview!=null){preview.resume();showPreview();}}
    void openMap(String payloadJson) {
        if (!MAPS_ENABLED) { paused(); return; }
        activity.runOnUiThread(() -> {
            if (destroyed) return;
            try {
                JSONObject payload = DiningMapPolicy.payload(payloadJson);
                if (!payload.has("pinId") && payload.getJSONArray("restaurants").length() == 0) { message("暂无已确认地图位置，请先核对具体分店地址"); return; }
                if (!configured()) { message("应用内地图尚未配置高德Key，仍可使用列表和外部地图"); return; }
                consent(() -> {
                    Intent intent = new Intent(activity, DiningMapActivity.class);
                    intent.putExtra(DiningMapActivity.EXTRA_PAYLOAD, payload.toString());
                    openedSignature = payload.toString();
                    if (openedSignature.equals(lastMapSignature) && lastCamera != null) intent.putExtra(DiningMapActivity.EXTRA_CAMERA, lastCamera);
                    activity.startActivityForResult(intent, MAP_REQUEST);
                }, () -> {});
            } catch (Exception error) { message("地图资料无效，请缩小范围或重新核对地址"); }
        });
    }
    void openNavigation(String restaurantJson, String provider) {
        if (!MAPS_ENABLED) { paused(); return; }
        activity.runOnUiThread(() -> {
            if (destroyed) return;
            try { new DiningNavigation(activity).open(DiningMapPolicy.restaurant(restaurantJson), provider == null ? "choose" : provider); }
            catch (Exception error) { message("餐厅资料不完整，无法打开地图"); }
        });
    }
    void locateOnce() { if (!MAPS_ENABLED) { try { send("onDiningLocation", new JSONObject().put("status", "paused").put("message", "地图与定位功能已暂停")); } catch (Exception ignored) {} return; } activity.runOnUiThread(() -> { if (!destroyed) location.locateOnce(); }); }
    private void paused() { try { send("onDiningMapState", new JSONObject().put("status", "paused").put("message", "地图功能已暂停")); } catch (Exception ignored) {} }
    void cancelLocation() { activity.runOnUiThread(() -> location.cancel(true)); }
    boolean onRequestPermissionsResult(int requestCode) { return location.onPermissionsResult(requestCode); }
    void onHostStop() { stopped=true;if(preview!=null)preview.pause();location.onHostStop(); }
    boolean handleActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != MAP_REQUEST) return false;
        if (resultCode == Activity.RESULT_OK && data != null) {
            String pin = data.getStringExtra("pin");
            if(pin!=null && pin.length()<120)try{
                double lat=data.getDoubleExtra("lat",0),lng=data.getDoubleExtra("lng",0);
                if(DiningMapPolicy.isCoordinate(lat,lng))send("onDiningMapPin",new JSONObject().put("id",pin).put("latitude",lat).put("longitude",lng));
            }catch(Exception ignored){}
            String camera = data.getStringExtra(DiningMapActivity.EXTRA_CAMERA);
            if (camera != null && camera.length() < 500) { lastCamera = camera; lastMapSignature = openedSignature; }
            String id = data.getStringExtra(DiningMapActivity.EXTRA_RESTAURANT_ID);
            if (id != null && id.length() <= 120) sendRaw("onDiningMapOpen", JSONObject.quote(id));
        }
        return true;
    }
    void searchPlaces(String requestId, String query, String city) {
        if (!MAPS_ENABLED) { placeResult(requestId, "paused", "地图地点搜索已暂停", new JSONArray()); return; }
        activity.runOnUiThread(() -> {
            if (destroyed) return;
            final int generation = ++searchGeneration;
            clearSearchTimeout();
            if (requestId == null || requestId.length() > 120 || query == null || query.trim().isEmpty() || query.length() > 200 || city == null || city.length() > 80) {
                placeResult(requestId, "invalid", "请输入店名及城市", new JSONArray()); return;
            }
            if (!configured()) { placeResult(requestId, "unavailable", "尚未配置高德Key，请手动填写并核对分店地址", new JSONArray()); return; }
            consent(() -> {
                if (destroyed || generation != searchGeneration) return;
                try {
                    PoiSearch.Query searchQuery = new PoiSearch.Query(query.trim(), "050000", city.trim());
                    searchQuery.setPageNum(0); searchQuery.setPageSize(10); searchQuery.setCityLimit(!city.trim().isEmpty());
                    PoiSearch search = new PoiSearch(activity.getApplicationContext(), searchQuery);
                    search.setOnPoiSearchListener(new PoiSearch.OnPoiSearchListener() {
                        @Override public void onPoiSearched(PoiResult result, int code) {
                            if (destroyed || generation != searchGeneration) return;
                            clearSearchTimeout();
                            JSONArray places = new JSONArray();
                            if (code != 1000 || result == null) { placeResult(requestId, "error", "地点查询失败，请检查网络或地图Key后重试", places); return; }
                            try {
                                if (result.getPois() != null) for (PoiItem item : result.getPois()) {
                                    if (item.getLatLonPoint() == null) continue;
                                    places.put(new JSONObject().put("poiId", item.getPoiId()).put("name", item.getTitle())
                                            .put("province", item.getProvinceName()).put("city", item.getCityName()).put("district", item.getAdName())
                                            .put("address", item.getSnippet()).put("latitude", item.getLatLonPoint().getLatitude()).put("longitude", item.getLatLonPoint().getLongitude())
                                            .put("coordinateSystem", "GCJ02").put("addressVerified", false));
                                }
                                placeResult(requestId, "success", places.length() == 0 ? "未找到候选分店，请手动核对" : "请选择并核对具体分店，候选结果不会自动保存", places);
                            } catch (Exception error) { placeResult(requestId, "error", "无法读取地点候选，请手动核对", new JSONArray()); }
                        }
                        @Override public void onPoiItemSearched(PoiItem item, int code) {}
                    });
                    searchTimeout = () -> {
                        if (destroyed || generation != searchGeneration) return;
                        searchGeneration++;
                        placeResult(requestId, "timeout", "地点查询超时，请稍后重试或手动核对", new JSONArray());
                    };
                    handler.postDelayed(searchTimeout, 25_000L);
                    search.searchPOIAsyn();
                } catch (Exception error) { clearSearchTimeout(); placeResult(requestId, "error", "地点查询暂不可用，请手动核对", new JSONArray()); }
            }, () -> placeResult(requestId, "declined", "未启用地图服务，可手动填写地址", new JSONArray()));
        });
    }
    void cancelPlaces() { activity.runOnUiThread(() -> { searchGeneration++; clearSearchTimeout(); }); }
    void destroy() { destroyed = true; if(preview!=null)preview.destroy();searchGeneration++; clearSearchTimeout(); location.destroy(); }
    private void clearSearchTimeout() { if (searchTimeout != null) handler.removeCallbacks(searchTimeout); searchTimeout = null; }
    private boolean configured() { return !BuildConfig.AMAP_ANDROID_KEY.trim().isEmpty(); }
    private void placeResult(String id, String status, String message, JSONArray places) {
        try { send("onDiningPlaces", new JSONObject().put("requestId", id == null ? "" : id).put("status", status).put("message", message).put("places", places)); }
        catch (Exception ignored) {}
    }
    private void consent(Runnable accepted, Runnable declined) {
        if (activity.getSharedPreferences(PRIVACY_PREFS, Context.MODE_PRIVATE).getBoolean("agreed", false)) { initializePrivacy(); accepted.run(); return; }
        new AlertDialog.Builder(activity).setTitle("启用高德地图服务")
                .setMessage("仅在使用地图或搜索地点时启用高德SDK。高德可能处理搜索词、网络与设备信息，用于地图展示和地点查询。附近位置由系统单次获取，不发送给AI。请阅读高德开放平台隐私政策。拒绝后仍可使用餐厅列表和外部地图。")
                .setPositiveButton("同意并继续", (dialog, which) -> {
                    activity.getSharedPreferences(PRIVACY_PREFS, Context.MODE_PRIVATE).edit().putBoolean("agreed", true).apply();
                    initializePrivacy(); accepted.run();
                }).setNegativeButton("暂不启用", (dialog, which) -> declined.run())
                .setNeutralButton("隐私政策", (dialog, which) -> {
                    try { activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://developer.amap.com/pages/privacy/"))); }
                    catch (android.content.ActivityNotFoundException ignored) {}
                    declined.run();
                }).setOnCancelListener(dialog -> declined.run()).show();
    }
    static void initializePrivacy(Context context) {
        if (!MAPS_ENABLED) return;
        MapsInitializer.updatePrivacyShow(context, true, true); MapsInitializer.updatePrivacyAgree(context, true);
        MapsInitializer.setApiKey(BuildConfig.AMAP_ANDROID_KEY);
        ServiceSettings.updatePrivacyShow(context, true, true); ServiceSettings.updatePrivacyAgree(context, true);
        ServiceSettings.getInstance().setApiKey(BuildConfig.AMAP_ANDROID_KEY);
    }
    private void initializePrivacy() { initializePrivacy(activity.getApplicationContext()); }
    static boolean privacyAgreed(Context context) { return context.getSharedPreferences(PRIVACY_PREFS, Context.MODE_PRIVATE).getBoolean("agreed", false); }
    private void message(String text) { if (!destroyed) new AlertDialog.Builder(activity).setMessage(text).setPositiveButton("知道了", null).show(); }
    private void send(String method, JSONObject data) { sendRaw(method, data.toString()); }
    private void sendRaw(String method, String value) {
        activity.runOnUiThread(() -> {
            if (!destroyed && WebNavigationPolicy.isTrustedOfflineUrl(webView.getUrl())) webView.evaluateJavascript("window.YiCanNative&&window.YiCanNative." + method + "&&window.YiCanNative." + method + "(" + value + ");", null);
        });
    }
}
