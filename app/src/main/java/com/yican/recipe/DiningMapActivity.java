package com.yican.recipe;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Point;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.amap.api.maps.AMap;
import com.amap.api.maps.CameraUpdateFactory;
import com.amap.api.maps.MapView;
import com.amap.api.maps.model.BitmapDescriptor;
import com.amap.api.maps.model.BitmapDescriptorFactory;
import com.amap.api.maps.model.CameraPosition;
import com.amap.api.maps.model.LatLng;
import com.amap.api.maps.model.LatLngBounds;
import com.amap.api.maps.model.Marker;
import com.amap.api.maps.model.MarkerOptions;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Native SDK screen deliberately isolated from the WebView's JavaScript bridge. */
public class DiningMapActivity extends Activity {
    static final String EXTRA_PAYLOAD = "diningMapPayload";
    static final String EXTRA_RESTAURANT_ID = "diningRestaurantId";
    static final String EXTRA_CAMERA = "diningMapCamera";
    private MapView mapView;
    private AMap map;
    private JSONArray restaurants = new JSONArray();
    private JSONObject payload;
    private FrameLayout content;
    private final List<Marker> markers = new ArrayList<>();
    private final Map<Integer, BitmapDescriptor> icons = new HashMap<>();
    private boolean mapReady;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!DiningMapController.MAPS_ENABLED) { finish(); return; }
        getWindow().setStatusBarColor(Color.rgb(251, 247, 240));
        getWindow().setNavigationBarColor(Color.rgb(251, 247, 240));
        LinearLayout page = new LinearLayout(this); page.setOrientation(LinearLayout.VERTICAL); page.setBackgroundColor(Color.rgb(251,247,240));
        page.setOnApplyWindowInsetsListener((view,insets)->{
            view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        LinearLayout toolbar = new LinearLayout(this); toolbar.setGravity(Gravity.CENTER_VERTICAL); toolbar.setPadding(dp(10), dp(4), dp(10), dp(4));
        Button back = new Button(this); back.setText("返回"); back.setTextColor(Color.rgb(157,62,43)); back.setOnClickListener(v -> finishMap(null));
        toolbar.addView(back, new LinearLayout.LayoutParams(dp(88), dp(48)));
        TextView title = new TextView(this); title.setText("寻味地图"); title.setTextSize(18); title.setGravity(Gravity.CENTER_VERTICAL); title.setTextColor(Color.rgb(47,34,28));
        toolbar.addView(title, new LinearLayout.LayoutParams(0, dp(48), 1));
        page.addView(toolbar);
        TextView summary = new TextView(this); summary.setTextSize(12); summary.setPadding(dp(18), dp(2), dp(18), dp(10)); summary.setTextColor(Color.rgb(114,103,94));
        page.addView(summary);
        content = new FrameLayout(this); page.addView(content, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(page);
        page.requestApplyInsets();
        try {
            payload = DiningMapPolicy.payload(getIntent().getStringExtra(EXTRA_PAYLOAD)); restaurants = payload.getJSONArray("restaurants");
            boolean pin=payload.has("pinId");
            summary.setText(pin?"放大到街道后长按标注，返回时确认地址":(payload.optString("city").isEmpty() ? "当前地区" : payload.optString("city")) + " · " + restaurants.length() + "条 · 橙圈为大致位置 · 点击标点查看");
            if (!pin && restaurants.length() == 0) { unavailable("暂无已确认位置，请返回列表核对分店地址。"); return; }
            if (BuildConfig.AMAP_ANDROID_KEY.isEmpty()) { unavailable("应用内地图尚未配置高德Key，可以继续使用列表和外部地图。"); return; }
            if (!DiningMapController.privacyAgreed(this)) { unavailable("尚未启用高德服务，请返回寻味页面选择是否同意。"); return; }
            android.app.ActivityManager manager = getSystemService(android.app.ActivityManager.class);
            if (manager == null || manager.getDeviceConfigurationInfo().reqGlEsVersion < 0x30000) {
                unavailable("当前设备不支持高德底图需要的 OpenGL ES 3.0。请返回列表，使用餐厅的高德导航。");
                return;
            }
            DiningMapController.initializePrivacy(getApplicationContext());
            mapView = new MapView(this); mapView.onCreate(savedInstanceState);
            content.addView(mapView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            map = mapView.getMap(); map.setMyLocationEnabled(false); map.getUiSettings().setMyLocationButtonEnabled(false); map.getUiSettings().setScaleControlsEnabled(true);
            AMap active=map;
            map.setOnMapLoadedListener(() -> {
                if(map!=active)return;
                mapReady = true; positionCamera(); drawClusters();
            });
            content.postDelayed(()->{
                if(!isFinishing()&&!isDestroyed()&&map==active&&!mapReady)
                    unavailable("高德底图加载超时，请检查网络后重试。");
            },20000);
            if(pin)map.setOnMapLongClickListener(point->{
                if(!mapReady||map==null||map.getCameraPosition().zoom<16){
                    summary.setText("请继续放大到街道级，再长按标注");return;
                }
                setResult(RESULT_OK,new Intent().putExtra("pin",payload.optString("pinId"))
                        .putExtra("lat",point.latitude).putExtra("lng",point.longitude));finish();
            });
            map.setOnCameraChangeListener(new AMap.OnCameraChangeListener() {
                @Override public void onCameraChange(CameraPosition position) {}
                @Override public void onCameraChangeFinish(CameraPosition position) { drawClusters(); }
            });
            map.setOnMarkerClickListener(marker -> {
                Object data = marker.getObject();
                if (!(data instanceof int[])) return true;
                int[] members = (int[]) data;
                if (members.length == 1) showRestaurant(restaurants.optJSONObject(members[0]));
                else {
                    String[] names = new String[members.length];
                    for (int i=0;i<members.length;i++) names[i]=caption(restaurants.optJSONObject(members[i]));
                    new AlertDialog.Builder(this).setTitle(members.length + "家餐厅").setItems(names, (d, which) -> showRestaurant(restaurants.optJSONObject(members[which]))).setNegativeButton("取消",null).show();
                }
                return true;
            });
        } catch (Exception | LinkageError error) { unavailable("地图暂时无法显示，请检查网络、设备兼容性或地图Key；仍可使用外部地图。"); }
    }
    private void positionCamera() {
        try {
            if(payload.has("pinId")){
                JSONArray center=payload.optJSONArray("center");
                if(center!=null)map.moveCamera(CameraUpdateFactory.newLatLngZoom(new LatLng(center.getDouble(0),center.getDouble(1)),restaurants.length()>0?16:11));
                return;
            }
            String previous = getIntent().getStringExtra(EXTRA_CAMERA);
            if (previous != null && previous.length() < 500) {
                JSONObject camera = new JSONObject(previous);
                double lat=camera.optDouble("latitude"), lng=camera.optDouble("longitude"), zoom=camera.optDouble("zoom");
                if (DiningMapPolicy.isCoordinate(lat,lng) && zoom>=3 && zoom<=20) { map.moveCamera(CameraUpdateFactory.newLatLngZoom(new LatLng(lat,lng),(float)zoom));return; }
            }
            LatLngBounds.Builder bounds = LatLngBounds.builder();
            for (int i=0;i<restaurants.length();i++) {
                JSONObject item=restaurants.getJSONObject(i); LatLng point=new LatLng(item.getDouble("latitude"),item.getDouble("longitude")); bounds.include(point);
                if (item.optString("id").equals(payload.optString("selectedId"))) { map.moveCamera(CameraUpdateFactory.newLatLngZoom(point,16));return; }
            }
            if(restaurants.length()==1) { JSONObject item=restaurants.getJSONObject(0);map.moveCamera(CameraUpdateFactory.newLatLngZoom(new LatLng(item.getDouble("latitude"),item.getDouble("longitude")),15)); }
            else map.moveCamera(CameraUpdateFactory.newLatLngBounds(bounds.build(),dp(45)));
        } catch (Exception ignored) { /* Markers still remain available if a viewport cannot be restored. */ }
    }
    private void drawClusters() {
        if (!mapReady || map == null) return;
        try {
            for(Marker marker:markers) marker.remove(); markers.clear();
            double[][] screen=new double[restaurants.length()][2];
            for(int i=0;i<restaurants.length();i++) { JSONObject r=restaurants.getJSONObject(i);Point p=map.getProjection().toScreenLocation(new LatLng(r.getDouble("latitude"),r.getDouble("longitude")));screen[i]=new double[]{p.x,p.y}; }
            for(List<Integer> group:DiningMapPolicy.cluster(screen,dp(56))) {
                double lat=0,lng=0;int[] indexes=new int[group.size()];
                for(int k=0;k<group.size();k++){indexes[k]=group.get(k);JSONObject r=restaurants.getJSONObject(group.get(k));lat+=r.getDouble("latitude");lng+=r.getDouble("longitude");}
                boolean rough=group.size()==1&&restaurants.getJSONObject(indexes[0]).optBoolean("approximate");
                Marker marker=map.addMarker(new MarkerOptions().position(new LatLng(lat/group.size(),lng/group.size())).icon(icon(rough?0:group.size())).anchor(.5f,.5f));
                marker.setObject(indexes);markers.add(marker);
            }
        } catch(Exception ignored) { /* A gesture can invalidate a projection before the next camera callback. */ }
    }
    private BitmapDescriptor icon(int count) {
        if(icons.containsKey(count))return icons.get(count);
        int size=dp(count>1?44:28);Bitmap bitmap=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(bitmap);Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(count==0?Color.rgb(207,112,14):Color.rgb(165,65,43));canvas.drawCircle(size/2f,size/2f,size/2f,paint);
        paint.setColor(Color.rgb(255,250,245));
        if(count>1){paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(dp(15));paint.setFakeBoldText(true);canvas.drawText(String.valueOf(count),size/2f,size/2f-(paint.ascent()+paint.descent())/2,paint);}else canvas.drawCircle(size/2f,size/2f,dp(5),paint);
        BitmapDescriptor result=BitmapDescriptorFactory.fromBitmap(bitmap);icons.put(count,result);return result;
    }
    private String caption(JSONObject r){return r.optString("name")+(r.optBoolean("approximate")?" · 大致位置":"");}
    private void showRestaurant(JSONObject restaurant) {
        if(restaurant==null)return;
        new AlertDialog.Builder(this).setTitle(caption(restaurant)).setMessage(restaurant.optString("address"))
                .setPositiveButton("查看详情",(dialog,which)->finishMap(restaurant.optString("id")))
                .setNeutralButton(restaurant.optBoolean("approximate")?"高德去这一带":"打开高德",(dialog,which)->new DiningNavigation(this).open(restaurant,"amap"))
                .setNegativeButton("返回地图",null).show();
    }
    private void unavailable(String message) {
        mapReady = false;
        map = null;
        if (mapView != null) { try { mapView.onDestroy(); } catch (RuntimeException | LinkageError ignored) {} mapView = null; }
        content.removeAllViews();LinearLayout fallback=new LinearLayout(this);fallback.setOrientation(LinearLayout.VERTICAL);fallback.setPadding(dp(24),dp(30),dp(24),dp(20));
        TextView text=new TextView(this);text.setText(message);text.setTextSize(16);text.setTextColor(Color.rgb(80,61,47));fallback.addView(text);
        Button retry=new Button(this);retry.setText("重新加载");retry.setOnClickListener(v->recreate());fallback.addView(retry);
        if(restaurants.length()==1){Button button=new Button(this);button.setText("在高德地图中查看");button.setOnClickListener(v->new DiningNavigation(this).open(restaurants.optJSONObject(0),"amap"));fallback.addView(button);}
        content.addView(fallback);
    }
    private void finishMap(String restaurantId) {
        Intent result=new Intent();if(restaurantId!=null)result.putExtra(EXTRA_RESTAURANT_ID,restaurantId);
        if(map!=null)try{CameraPosition camera=map.getCameraPosition();result.putExtra(EXTRA_CAMERA,new JSONObject().put("latitude",camera.target.latitude).put("longitude",camera.target.longitude).put("zoom",camera.zoom).toString());}catch(Exception ignored){}
        setResult(RESULT_OK,result);finish();
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    @Override public void onBackPressed(){finishMap(null);}
    @Override protected void onResume(){super.onResume();if(mapView!=null)try{mapView.onResume();}catch(RuntimeException | LinkageError ignored){}}
    @Override protected void onPause(){if(mapView!=null)try{mapView.onPause();}catch(RuntimeException | LinkageError ignored){}super.onPause();}
    @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);if(mapView!=null)try{mapView.onSaveInstanceState(out);}catch(RuntimeException | LinkageError ignored){}}
    @Override protected void onDestroy(){mapReady=false;markers.clear();icons.clear();if(mapView!=null)try{mapView.onDestroy();}catch(RuntimeException | LinkageError ignored){}super.onDestroy();}
}
