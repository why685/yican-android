package com.yican.recipe;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;

final class DiningLocationController {
    static final int PERMISSION_REQUEST = 1032;
    interface Callback { void onResult(JSONObject result); }
    private final Activity activity;
    private final Callback callback;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private LocationManager manager;
    private LocationListener listener;
    private Runnable timeout;
    private boolean waitingPermission;
    private boolean destroyed;
    private boolean foreground = true;

    DiningLocationController(Activity activity, Callback callback) { this.activity = activity; this.callback = callback; }

    void locateOnce() {
        if (destroyed) return;
        cancel(false);
        if (!activity.hasWindowFocus()) { result("unavailable", "请回到寻味页面后点击附近"); return; }
        foreground = true;
        if (!permitted()) {
            waitingPermission = true;
            activity.requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, PERMISSION_REQUEST);
            return;
        }
        start();
    }
    boolean onPermissionsResult(int requestCode) {
        if (requestCode != PERMISSION_REQUEST) return false;
        boolean requested = waitingPermission;
        waitingPermission = false;
        if (!requested || destroyed) return true;
        if (!permitted()) result("denied", "未授权定位，仍可手动选择城市"); else start();
        return true;
    }
    private boolean permitted() {
        return activity.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }
    @SuppressWarnings("MissingPermission")
    private void start() {
        if (!foreground || destroyed) return;
        try {
            manager = (LocationManager) activity.getSystemService(Context.LOCATION_SERVICE);
            if (manager == null) { result("unavailable", "当前设备无法定位，请手动选择城市"); return; }
            listener = new LocationListener() {
                @Override public void onLocationChanged(Location location) {
                    if (listener != this || destroyed || !DiningMapPolicy.isCoordinate(location.getLatitude(), location.getLongitude())) return;
                    double[] converted = DiningLocationPolicy.toGcj02(location.getLatitude(), location.getLongitude());
                    cancel(false);
                    try {
                        JSONObject out = new JSONObject().put("status", "success").put("latitude", converted[0]).put("longitude", converted[1])
                                .put("coordinateSystem", "GCJ02").put("accuracyMeters", Math.max(0, location.getAccuracy()))
                                .put("approximate", activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED)
                                .put("message", "仅使用本次位置筛选附近餐厅");
                        callback.onResult(out);
                    } catch (Exception ignored) { result("error", "无法读取位置，请手动选择城市"); }
                }
                @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
                @Override public void onProviderEnabled(String provider) {}
                @Override public void onProviderDisabled(String provider) {}
            };
            int requested = 0;
            for (String provider : new String[]{LocationManager.NETWORK_PROVIDER, "fused", LocationManager.GPS_PROVIDER}) {
                if (!manager.getAllProviders().contains(provider) || !manager.isProviderEnabled(provider)) continue;
                if (LocationManager.GPS_PROVIDER.equals(provider) && activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) continue;
                try { manager.requestLocationUpdates(provider, 1000L, 0f, listener, Looper.getMainLooper()); requested++; }
                catch (SecurityException | IllegalArgumentException ignored) { /* Try the other foreground provider. */ }
            }
            if (requested == 0) { cancel(false); result("unavailable", "系统定位不可用或已关闭，请手动选择城市"); return; }
            result("locating", "正在获取本次位置…");
            timeout = () -> { cancel(false); result("timeout", "定位超时，请稍后重试或手动选择城市"); };
            handler.postDelayed(timeout, 12_000L);
        } catch (RuntimeException error) { cancel(false); result("error", "定位失败，请手动选择城市"); }
    }
    void onHostStop() {
        boolean active = listener != null || waitingPermission;
        foreground = false;
        waitingPermission = false;
        cancel(active);
    }
    void cancel(boolean notify) {
        if (manager != null && listener != null) {
            try { manager.removeUpdates(listener); } catch (RuntimeException ignored) {}
        }
        listener = null;
        if (timeout != null) handler.removeCallbacks(timeout);
        timeout = null;
        if (notify && !destroyed) result("cancelled", "已停止本次定位");
    }
    void destroy() { destroyed = true; waitingPermission = false; cancel(false); }
    private void result(String status, String message) {
        if (destroyed) return;
        try { callback.onResult(new JSONObject().put("status", status).put("message", message)); } catch (Exception ignored) {}
    }
}
