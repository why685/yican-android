package com.yican.recipe;

import android.app.Activity;
import android.app.ActivityManager;
import android.graphics.*;
import android.view.*;
import android.webkit.WebView;
import android.widget.FrameLayout;
import com.amap.api.maps.*;
import com.amap.api.maps.model.*;
import org.json.*;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.List;

/** Native map clipped to the visible portion of the scrolling restaurant list. */
final class DiningPreview {
    interface Open { void restaurant(String id); }
    private final TextureMapView view;
    private final WebView host;
    private final AMap map;
    private final Map<Integer,BitmapDescriptor> icons=new HashMap<>();
    private JSONArray rows=new JSONArray();
    private String signature="";
    private boolean loaded,closed;
    private int dp(int n){return Math.round(n*host.getResources().getDisplayMetrics().density);}

    DiningPreview(Activity activity,WebView web,Open open,java.util.function.Consumer<JSONArray> region){
        ActivityManager am=activity.getSystemService(ActivityManager.class);
        if(am==null||am.getDeviceConfigurationInfo().reqGlEsVersion<0x30000)throw new IllegalStateException();
        host=web;
        view=new TextureMapView(activity);
        view.onCreate(null);
        map=view.getMap();
        map.getUiSettings().setZoomControlsEnabled(true);
        map.getUiSettings().setAllGesturesEnabled(true);
        map.getUiSettings().setRotateGesturesEnabled(false);
        map.getUiSettings().setTiltGesturesEnabled(false);
        map.setOnMapTouchListener(event->{
            if(event.getActionMasked()==MotionEvent.ACTION_DOWN)interacting=true;
        });
        map.setOnMapLoadedListener(()->{if(!closed){loaded=true;fit();}});
        map.setOnCameraChangeListener(new AMap.OnCameraChangeListener(){
            public void onCameraChange(CameraPosition p){}
            public void onCameraChangeFinish(CameraPosition p){
                draw();
                if(interacting&&!closed&&view.isShown()){
                    interacting=false;
                    LatLngBounds b=map.getProjection().getVisibleRegion().latLngBounds;
                    region.accept(new JSONArray(java.util.Arrays.asList(b.southwest.latitude,b.southwest.longitude,b.northeast.latitude,b.northeast.longitude)));
                }
            }
        });
        map.setOnMarkerClickListener(m->{
            if(m.getObject() instanceof String)open.restaurant((String)m.getObject());
            else map.animateCamera(CameraUpdateFactory.newLatLngZoom(m.getPosition(),Math.min(map.getMaxZoomLevel(),map.getCameraPosition().zoom+2f)));
            return true;
        });

        activity.addContentView(view,new FrameLayout.LayoutParams(1,1));
        view.onResume();
        view.postDelayed(()->{if(!loaded&&!closed)hide();},20000);
    }
    private boolean interacting;
    private LatLng origin;
    void focus(double lat,double lng,boolean here){
        if(closed||!view.isShown()||!(lat>=-90&&lat<=90&&lng>=-180&&lng<=180))return;
        interacting=false;
        LatLng target=new LatLng(lat,lng);
        if(here)origin=target;
        map.animateCamera(CameraUpdateFactory.newLatLngZoom(target,here?14f:16f));
    }
    void show(int[] b,String data)throws Exception{
        boolean changed=!signature.equals(data);
        if(changed){
            interacting=false;origin=null;
            rows=DiningMapPolicy.payload(data).getJSONArray("restaurants");
            signature=data;
        }
        View parent=(View)view.getParent();
        int[] p=new int[2],q=new int[2];
        host.getLocationInWindow(p);parent.getLocationInWindow(q);
        view.setX(p[0]-q[0]+b[0]);view.setY(p[1]-q[1]+b[1]);
        ViewGroup.LayoutParams lp=view.getLayoutParams();
        if(lp.width!=b[2]||lp.height!=b[3]){
            lp.width=b[2];lp.height=b[3];view.setLayoutParams(lp);changed=true;
        }
        view.setClipBounds(new Rect(0,b[4],b[2],b[5]));
        view.setVisibility(View.VISIBLE);
        if(changed)view.post(this::fit);
    }
    private LatLng point(int i)throws JSONException{
        JSONObject r=rows.getJSONObject(i);
        return new LatLng(r.getDouble("latitude"),r.getDouble("longitude"));
    }
    private void fit(){
        if(closed||!loaded||rows.length()==0)return;
        try{
            LatLngBounds.Builder builder=LatLngBounds.builder();
            for(int i=0;i<rows.length();i++)builder.include(point(i));
            LatLngBounds box=builder.build();
            if(box.northeast.equals(box.southwest))map.moveCamera(CameraUpdateFactory.newLatLngZoom(point(0),16));
            else map.moveCamera(CameraUpdateFactory.newLatLngBounds(box,dp(24)));
            draw();
        }catch(Exception e){hide();}
    }
    private void draw(){
        if(closed||!loaded)return;
        try{
            map.clear();
            if(origin!=null)map.addCircle(new CircleOptions().center(origin).radius(55).strokeColor(Color.WHITE).strokeWidth(3).fillColor(0xcc2786d8));
            double[][] xy=new double[rows.length()][2];
            for(int i=0;i<rows.length();i++){
                Point p=map.getProjection().toScreenLocation(point(i));
                xy[i]=new double[]{p.x,p.y};
            }
            List<List<Integer>> groups=DiningMapPolicy.cluster(xy,dp(42));
            // Grid neighbours may have nearly identical centroids across a cell edge.
            for(int i=0;i<groups.size();i++){
                for(int j=i+1;j<groups.size();j++){
                    List<Integer> a=groups.get(i),b=groups.get(j);
                    double dx=mean(xy,a,0)-mean(xy,b,0),dy=mean(xy,a,1)-mean(xy,b,1);
                    if(Math.hypot(dx,dy)<dp(36)){
                        a.addAll(b);groups.remove(j);i=-1;break;
                    }
                }
            }
            for(List<Integer> group:groups){
                double lat=0,lng=0;
                for(int i:group){LatLng pt=point(i);lat+=pt.latitude;lng+=pt.longitude;}
                int n=group.size();JSONObject r=rows.getJSONObject(group.get(0));
                Marker m=map.addMarker(new MarkerOptions().position(new LatLng(lat/n,lng/n))
                    .anchor(.5f,.5f).icon(icon(n==1&&r.optBoolean("approximate")?0:n)));
                if(n==1)m.setObject(r.getString("id"));
            }
        }catch(Exception e){hide();}
    }
    private double mean(double[][] xy,List<Integer> members,int axis){
        double total=0;
        for(int i:members)total+=xy[i][axis];
        return total/members.size();
    }
    void hide(){view.setVisibility(View.INVISIBLE);}
    void pause(){view.onPause();}
    void resume(){view.onResume();}
    void destroy(){closed=true;view.onDestroy();icons.clear();}
    private BitmapDescriptor icon(int count) {
        if(icons.containsKey(count))return icons.get(count);
        int size=dp(count>1?34:22);Bitmap bitmap=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(bitmap);Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(count==0?Color.rgb(207,112,14):Color.rgb(165,65,43));canvas.drawCircle(size/2f,size/2f,size/2f,paint);
        paint.setColor(Color.rgb(255,250,245));
        if(count>1){paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(dp(12));paint.setFakeBoldText(true);canvas.drawText(String.valueOf(count),size/2f,size/2f-(paint.ascent()+paint.descent())/2,paint);}else canvas.drawCircle(size/2f,size/2f,dp(5),paint);
        BitmapDescriptor result=BitmapDescriptorFactory.fromBitmap(bitmap);icons.put(count,result);return result;
    }
}
