package com.yican.recipe;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.List;

final class DiningNavigation {
    private final Activity activity;
    DiningNavigation(Activity activity) { this.activity = activity; }

    void open(JSONObject restaurant, String provider) {
        if ("copy".equals(provider)) { copy(restaurant); return; }
        if ("amap".equals(provider)) {
            if (!start(restaurant, "amap")) startWeb(restaurant);
            return;
        }
        if (("baidu".equals(provider) || "tencent".equals(provider)) && start(restaurant, provider)) return;
        if ("web".equals(provider)) { startWeb(restaurant); return; }
        List<String> names = new ArrayList<>(), providers = new ArrayList<>();
        for (String type : new String[]{"amap", "baidu", "tencent"}) {
            Intent intent = intent(restaurant, type);
            if (intent.resolveActivity(activity.getPackageManager()) != null) {
                providers.add(type); names.add(type.equals("amap") ? "高德地图" : type.equals("baidu") ? "百度地图" : "腾讯地图");
            }
        }
        providers.add("web"); names.add("网页地图");
        providers.add("copy"); names.add("复制名称和地址");
        String title = DiningMapPolicy.hasVerifiedPoint(restaurant) ? "去这里" : "分店位置待确认，请核对搜索结果";
        new AlertDialog.Builder(activity).setTitle(title).setItems(names.toArray(new String[0]), (dialog, which) -> {
            String selected = providers.get(which);
            if (selected.equals("copy")) copy(restaurant);
            else if (selected.equals("web")) startWeb(restaurant);
            else if (!start(restaurant, selected)) startWeb(restaurant);
        }).setNegativeButton("取消", null).show();
    }

    private Intent intent(JSONObject restaurant, String provider) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(DiningNavigationPolicy.url(restaurant, provider, BuildConfig.TENCENT_URI_KEY)));
        switch (provider) {
            case "amap":
                // HTTPS place links let the official page open the app, with a browser fallback.
                if (!"https".equals(intent.getData().getScheme())) intent.setPackage("com.autonavi.minimap");
                break;
            case "baidu": intent.setPackage("com.baidu.BaiduMap"); break;
            case "tencent": intent.setPackage("com.tencent.map"); break;
            default: break;
        }
        return intent;
    }
    private boolean start(JSONObject restaurant, String provider) {
        try { activity.startActivity(intent(restaurant, provider)); return true; }
        catch (android.content.ActivityNotFoundException | SecurityException ignored) { return false; }
    }
    private void startWeb(JSONObject restaurant) {
        if (!start(restaurant, "web")) {
            Toast.makeText(activity, "没有可打开地图的应用，已复制地址", Toast.LENGTH_LONG).show(); copy(restaurant);
        }
    }
    private void copy(JSONObject restaurant) {
        ClipboardManager clipboard = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboard != null) clipboard.setPrimaryClip(ClipData.newPlainText("餐厅地址", restaurant.optString("city") + " " + restaurant.optString("name") + " " + restaurant.optString("address")));
        Toast.makeText(activity, "已复制名称和地址", Toast.LENGTH_SHORT).show();
    }
}
