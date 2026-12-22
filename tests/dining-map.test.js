const test=require('node:test'), assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../app/src/main/assets/www/dining-map-core.js');
const D=require('../app/src/main/assets/www/restaurant-core.js');
const r={id:'suipo:demo',name:'某店',city:'上海市',address:'示范路',latitude:31.196165,longitude:121.710042,addressVerified:true,coordinateSystem:'GCJ02',visits:[{authorMid:'1462401621',url:'https://www.bilibili.com/video/BV0000000000'}]};
test('only verified branches can be navigated, no notes or visits leave via map payload',()=>{
 assert.equal(C.verified(r),true);
 assert.equal(C.compact({...r,note:'private'}).note,undefined);
 assert.equal(C.compact(r).visits,undefined);
 for(const patch of [{address:''},{addressVerified:false},{latitude:null},{latitude:95},{longitude:NaN},{coordinateSystem:'WGS84'}]){
  assert.equal(C.verified({...r,...patch}),false);
  assert.equal(C.compact({...r,...patch}).latitude,undefined);
 }
});
test('GCJ02 and WGS84 agree with the device fix conversion and preserve coordinates',()=>{
 for(const a of [[31.196165,121.710042],[23.121747,113.251518],[39.9,116.4],[48,2]]){
  const p=C.wgs({latitude:a[0],longitude:a[1]});
  C.gcj(...p).forEach((n,i)=>assert.ok(Math.abs(n-a[i])<0.000001));
 }
 assert.deepEqual(C.gcj(48,2),[48,2]);
 const p=C.gcj(39.9,116.4);
 assert.ok(Math.abs(p[0]-39.9014)<.0002&&Math.abs(p[1]-116.4062)<.0002);
});
test('city counts, distinct authors and missing city do not fabricate restaurants',()=>{
 const other={...r,id:'suipo:second',visits:[{authorMid:'3546888255048212'},...r.visits]};
 const rows=[r,other,{...r,id:'custom:third',city:'',visits:[]}];
 assert.deepEqual(C.group(rows).map(([n,a])=>[n,a.length]),[['上海市',2],['地区待确认',1]]);
 assert.equal(C.byAuthor(rows,'blog').length,2);
 assert.equal(C.byAuthor(rows,'3546888255048212').length,1);
 assert.equal(C.byAuthor(rows,'1462401621').length,2);
});
test('map city centres cover the known city labels and are separate from shop coordinates',()=>{
 const ctx={window:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app/src/main/assets/www/dining-cities.js'),'utf8'),ctx);
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const groups=C.group(restaurants);
 assert.equal(groups.reduce((n,[,a])=>n+a.length,0),restaurants.length);
 for(const [name] of groups){
  if(name==='地区待确认')continue;
  const centre=ctx.window.DiningCities[name];assert.ok(centre,name);
  assert.ok(centre[0]>15&&centre[0]<55&&centre[1]>72&&centre[1]<140);
 }
});
test('personal point override survives backup with its original review and favorite',()=>{
 const old={personal:{[r.id]:{favorite:true,note:'我的备注'}}};
 const s=D.mergeStores(old,JSON.parse(JSON.stringify({overrides:[r]})));
 const out=D.records([{...r,addressVerified:false}],s)[0];
 assert.ok(C.verified(out));assert.equal(out.visits[0].url,r.visits[0].url);
 assert.equal(s.personal[r.id].note,'我的备注');assert.equal(s.personal[r.id].favorite,true);
});

const P=require('../app/src/main/assets/www/dining-points.js');
test('every linked destination resolves to its original restaurant and video without overwriting manual addresses',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const map=new Map(restaurants.map(raw=>[raw.id,raw]));
 assert.equal(new Set(P.points.map(p=>p.id)).size,P.points.length);
 for(const p of P.points){
  const live=map.get(p.id);
  assert.ok(C.verified(live),p.id);
  const original={...live,addressVerified:false,address:'',latitude:null,longitude:null,poiId:''};
  assert.ok(original,p.id);
  assert.ok(original.visits.some(v=>v.bvid===p.bv&&v.url.includes(p.bv)),p.id);
  assert.match(p.poiId,/^B[0-9A-Z]{9,15}$/);
  const record=D.normalizeRestaurant(P.enrich(original));
  assert.ok(C.verified(record),p.id);
  assert.equal(record.locationSource,'https://'+new URL(p.locationSource).hostname+'/place/'+p.poiId);
  assert.equal(record.longitude,p.longitude);assert.equal(record.latitude,p.latitude);
  assert.equal(P.enrich(record),record);
  for(const patch of [{name:'同名另一家'},{branch:'其他分店'},{city:'其他城市'},{visits:[]},{address:'我的地址'}, {addressVerified:true}]){
   const changed={...original,...patch};assert.equal(P.enrich(changed),changed);
  }
 }
 const all=restaurants.map(P.enrich).map(D.normalizeRestaurant);
 assert.equal(all.filter(C.verified).length,restaurants.filter(x=>C.verified(x)&&!P.points.some(p=>p.id===x.id)).length+P.points.length);
 assert.deepEqual(all.map(x=>x.id),restaurants.map(x=>x.id));
 const manual={...all.find(x=>P.points.some(p=>p.id===x.id)),address:'用户修订',latitude:30.21,longitude:108.2,poiId:''};
 assert.equal(D.records(all,{overrides:[manual]}).find(x=>x.id===manual.id).address,'用户修订');
});
test('AMap web fallback passes GCJ02 longitude first and cannot route to an unverified point',()=>{
 const url=new URL(C.webUrl({...r,name:'一号店 & mode=坏参数'}));
 assert.equal(url.origin,'https://uri.amap.com');
 assert.equal(url.pathname,'/navigation');
 assert.equal(url.searchParams.get('mode'),'car');
 assert.equal(url.searchParams.get('to'),'121.710042,31.196165,一号店 & mode=坏参数');
 for(const change of [{latitude:null},{coordinateSystem:'WGS84'},{addressVerified:false}]){
  const u=new URL(C.webUrl({...r,...change,branch:'原片位置线索',poiId:'B0H17S7JPZ'}));
  assert.equal(u.pathname,'/search');assert.equal(u.searchParams.get('keyword'),'上海市 某店 示范路');
  assert.ok(!u.href.includes('121.710042')&&!u.href.includes('B0H17S7JPZ'));
 }
});

test('same location groups two visits without losing individual records or mixing branches',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const visits=restaurants.filter(x=>x.poiId==='B0IA59F7CM');
 assert.equal(visits.length,2);
 assert.notEqual(visits[0].id,visits[1].id);
 assert.notEqual(visits[0].visits[0].bvid,visits[1].visits[0].bvid);
 const branch={...visits[0],id:'custom:other',longitude:119.5};
 const pending={...visits[0],addressVerified:false};
 const grouped=C.pins([...visits,branch,pending]);
 assert.deepEqual(grouped,[visits,[branch]]);
 assert.equal(P.evidence(branch),null);
 assert.equal(P.evidence(pending),null);
 assert.equal(P.evidence({...visits[0],address:'新地址'}),null);
 for(const p of P.points.filter(x=>x.videoSecond!=null)){
  const r=restaurants.find(x=>x.id===p.id);
  assert.equal(P.evidence(r),p);
  assert.ok(Number.isInteger(p.videoSecond)&&p.videoSecond>=0);
  assert.match(p.reference,/^https:\/\//);
 }
});

test('reference addresses are searchable but cannot create a pin or overwrite personal data',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const ids=[...P.candidates,...P.points].map(x=>x.id);
 assert.equal(new Set(ids).size,ids.length);
 assert.ok(P.candidates.some(p=>p.name==='晓彭肥肠鸡'));
 for(const p of P.candidates){
  const r=restaurants.find(x=>x.id===p.id);
  assert.equal(P.candidate(r),p,p.id);
  assert.equal(C.verified(r),false);
  assert.equal(C.compact(r).longitude,undefined);
  assert.equal(new URL(C.webUrl(r)).pathname,'/search');
  assert.equal(P.evidence(r),null);
  assert.equal(P.enrich(r),r);
  for(const patch of [{address:'我的地址'},{name:'另一家'},{city:'外市'},{visits:[]},{branch:'其他分店'},{poiId:'local'}]){
   const changed={...r,...patch};
   assert.equal(P.candidate(changed),null);
   assert.equal(P.enrich(changed),changed);
  }
 }
 const x=restaurants.find(r=>r.name==='晓彭肥肠鸡');
 assert.equal(D.filterRestaurants([x],{query:'西来寺'}).length,1);
 assert.equal(D.filterRestaurants([x],{query:'不存在的地址'}).length,0);
 assert.equal(D.records([x],{overrides:[{...x,address:'本机位置'}]})[0].address,'本机位置');
});
test('review and original use one POI, conflicting addresses stay distinct',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const pair=restaurants.filter(x=>x.poiId==='B001C7UCNH');
 assert.equal(pair.length,2);
 assert.equal(C.pins(pair).length,1);
 assert.notEqual(pair[0].id,pair[1].id);
 const old=restaurants.find(x=>x.poiId==='B0FFJ090C0');
 assert.match(old.address,/大坪正街2号/);
 assert.equal(P.candidate(old),null);
 assert.equal(restaurants.filter(x=>x.poiId==='B0HU7KVHDE').length,1);
 assert.equal(restaurants.find(x=>x.poiId==='B015F0I6EF').addressVerifiedAt,'2026-12-22');
});
