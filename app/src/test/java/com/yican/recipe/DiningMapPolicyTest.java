package com.yican.recipe;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import java.util.List;
import static org.junit.Assert.*;

public class DiningMapPolicyTest {
    @Test public void nationwidePayloadRetainsAreasAndPinRequests() throws Exception {
        JSONArray rows=new JSONArray();
        for(int i=0;i<517;i++)rows.put(restaurant().put("id","r"+i).put("approximate",i>=399));
        JSONObject data=DiningMapPolicy.payload(new JSONObject().put("restaurants",rows).toString());
        assertEquals(517,data.getJSONArray("restaurants").length());
        assertTrue(data.getJSONArray("restaurants").getJSONObject(516).getBoolean("approximate"));
        assertFalse(data.getJSONArray("restaurants").getJSONObject(398).getBoolean("approximate"));
        JSONObject pin=DiningMapPolicy.payload(new JSONObject().put("restaurants",new JSONArray()).put("pinId","r").put("center",new JSONArray("[39,116]")).toString());
        assertEquals("r",pin.getString("pinId"));
        assertEquals(116,pin.getJSONArray("center").getInt(1));
    }
    private JSONObject restaurant() throws Exception {
        return new JSONObject().put("id","store:1").put("name","示例饭店（甲分店）")
                .put("city","北京").put("address","示例街1号").put("addressVerified",true)
                .put("latitude",39.91).put("longitude",116.40).put("coordinateSystem","GCJ02");
    }
    @Test public void coordinatesNeedExplicitBranchVerificationAndSystem() throws Exception {
        JSONObject point=restaurant();assertTrue(DiningMapPolicy.hasVerifiedPoint(point));
        point.put("addressVerified",false);assertFalse(DiningMapPolicy.hasVerifiedPoint(point));
        point.put("addressVerified",true).put("coordinateSystem","WGS84");assertFalse(DiningMapPolicy.hasVerifiedPoint(point));
        point.put("coordinateSystem","GCJ02").put("address","");assertFalse(DiningMapPolicy.hasVerifiedPoint(point));
        assertFalse(DiningMapPolicy.isCoordinate(Double.NaN,116));assertFalse(DiningMapPolicy.isCoordinate(0,0));
        assertFalse(DiningMapPolicy.isCoordinate(91,116));assertFalse(DiningMapPolicy.isCoordinate(30,181));
    }
    @Test public void mapPayloadDropsUnverifiedAndDuplicatePoints() throws Exception {
        JSONObject real=restaurant();JSONObject pending=restaurant().put("id","store:2").put("addressVerified",false);
        String data=new JSONObject().put("city","北京").put("restaurants",new JSONArray().put(real).put(pending).put(real)).toString();
        JSONArray result=DiningMapPolicy.payload(data).getJSONArray("restaurants");assertEquals(1,result.length());
        assertEquals("store:1",result.getJSONObject(0).getString("id"));
    }
    @Test public void amapPoiIsUsedOnlyForAnExactDestination() throws Exception {
        JSONObject item=restaurant().put("poiId","B0H17S7JPZ");
        assertTrue(DiningNavigationPolicy.url(item,"amap").contains("&did=B0H17S7JPZ&dev=0"));
        assertFalse(DiningNavigationPolicy.url(item.put("poiId","B0H17S7JPZ&dev=1"),"amap").contains("&did="));
        item.put("poiId","B0H17S7JPZ").put("addressVerified",false);
        String search=DiningNavigationPolicy.url(item,"amap");
        assertTrue(search.startsWith("androidamap://poi?"));
        assertFalse(search.contains("&did="));assertFalse(search.contains("&dlon="));
    }
    @Test public void placeLookupRequiresExplicitValidatedIdAndNeverSendsRouteCoordinates() throws Exception {
        JSONObject input = restaurant().put("addressVerified",false).put("lookupPoiId","B001C8X9BT");
        JSONObject safe = DiningMapPolicy.restaurant(input.toString());
        assertEquals("https://uri.amap.com/poidetail?poiid=B001C8X9BT&src=YiCan&callnative=1",
                DiningNavigationPolicy.url(safe,"amap"));
        assertTrue(DiningNavigationPolicy.url(safe,"web").endsWith("&callnative=0"));
        assertFalse(safe.has("longitude"));
        assertTrue(DiningNavigationPolicy.url(restaurant().put("lookupPoiId","B001C8X9BT"),"amap").startsWith("amapuri://route/plan/"));
        JSONObject bad=DiningMapPolicy.restaurant(input.put("lookupPoiId","B001C8X9BT&url=https://example.org").toString());
        assertFalse(bad.has("lookupPoiId"));
        assertTrue(DiningNavigationPolicy.url(bad,"amap").startsWith("androidamap://poi?"));
    }
    @Test public void injectedUrlsAndOtherFieldsAreNotForwarded() throws Exception {
        JSONObject unsafe=restaurant().put("url","intent://malicious").put("apiKey","secret");
        JSONObject safe=DiningMapPolicy.restaurant(unsafe.toString());
        assertFalse(safe.has("url"));assertFalse(safe.has("apiKey"));
    }
    @Test(expected=IllegalArgumentException.class) public void oversizedPayloadRejected() throws Exception {
        DiningMapPolicy.payload(" ".repeat(DiningMapPolicy.MAX_PAYLOAD_CHARS+1));
    }
    @Test public void clusteringPreservesEveryValidMemberIncludingExactOverlap() {
        List<List<Integer>> groups=DiningMapPolicy.cluster(new double[][]{{4,5},{4,5},{30,31},{101,102},{Double.NaN,0}},56);
        assertEquals(2,groups.size());assertEquals(List.of(0,1,2),groups.get(0));assertEquals(List.of(3),groups.get(1));
    }
    @Test public void navigationUsesGcjCoordinatesWithoutDoubleConversion() throws Exception {
        JSONObject place=restaurant();String amap=DiningNavigationPolicy.url(place,"amap"),baidu=DiningNavigationPolicy.url(place,"baidu"),tencent=DiningNavigationPolicy.url(place,"tencent","test-developer-key");
        assertTrue(amap.contains("dlat=39.9100000&dlon=116.4000000"));assertTrue(amap.contains("dev=0"));
        assertTrue(baidu.contains("coord_type=gcj02"));assertTrue(baidu.contains("39.9100000,116.4000000"));
        assertTrue(tencent.contains("39.9100000,116.4000000"));
        assertFalse(tencent.contains("coord_type=1"));
        assertTrue(DiningNavigationPolicy.url(place,"tencent").startsWith("geo:0,0?q="));
    }
    @Test public void unknownLocationOnlySearchesAndDoesNotNavigate() throws Exception {
        JSONObject pending=restaurant().put("addressVerified",false);
        for(String provider:new String[]{"amap","baidu","tencent","web"}){
            String result=DiningNavigationPolicy.url(pending,provider);
            assertFalse(result.contains("dlat="));assertFalse(result.contains("destination=latlng:"));assertFalse(result.contains("tocoord="));assertFalse(result.contains("position="));
            assertTrue(result.contains("search")||result.contains("keywords=")||result.startsWith("geo:0,0?q="));
        }
    }
    @Test public void externalQueriesAreEncodedAndOnlyKnownProvidersAccepted() throws Exception {
        JSONObject place=restaurant().put("name","A & dlat=1#坏店");
        String url=DiningNavigationPolicy.url(place,"web");assertTrue(url.startsWith("https://uri.amap.com/navigation?to=116.4000000,39.9100000,"));assertFalse(url.contains("&dlat=1"));
        try{DiningNavigationPolicy.url(place,"https://evil.invalid");fail();}catch(IllegalArgumentException expected){}
    }
    @Test public void wgsLocationConvertedOnceAndOutsideChinaRemainsUnshifted() {
        double[] beijing=DiningLocationPolicy.toGcj02(39.908823,116.397470);
        assertEquals(39.910226,beijing[0],.00001);assertEquals(116.403714,beijing[1],.00001);
        assertArrayEquals(new double[]{51.5,-.12},DiningLocationPolicy.toGcj02(51.5,-.12),.00000001);
    }
}
