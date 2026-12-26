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
 const ids=[...P.candidates,...P.points,...P.merchantPoints].map(x=>x.id);
 assert.equal(new Set(ids).size,ids.length);
 assert.ok(P.points.some(p=>p.name==='二境餐厅'));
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
 const recap=restaurants.filter(x=>x.poiId==='B0HU7KVHDE');
 assert.equal(recap.length,2);
 assert.deepEqual(recap.map(x=>P.evidence(x).bv).sort(),['BV1ATnpzzEa7','BV1RirSBKED9']);
 assert.deepEqual(C.pins(recap),[recap]);
 assert.equal(restaurants.find(x=>x.poiId==='B015F0I6EF').addressVerifiedAt,'2026-12-24');
});

test('place links, street lookups and routing stay separate for every stored address',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 for(const r of restaurants.filter(x=>x.address)){
   const clue=P.candidate(r),point=P.evidence(r);
   const target=C.destination(r,clue),url=new URL(C.webUrl(target));
   if(C.verified(r)){
     assert.equal(url.pathname,'/navigation');
     assert.equal(url.searchParams.get('to').split(',')[0],String(r.longitude));
     if(point?.checkedAt)assert.ok(Math.abs(r.latitude*100-Math.round(r.latitude*100))>0.00001);
   }else{
     assert.equal(target.latitude,undefined);
     assert.equal(url.pathname,clue?.lookupPoiId?'/poidetail':'/search');
     if(clue?.lookupPoiId)assert.equal(url.searchParams.get('poiid'),clue.lookupPoiId);
     const byAddress=new URL(C.webUrl(C.destination(r,clue,true)));
     assert.equal(byAddress.pathname,'/search');
     assert.ok(byAddress.searchParams.get('keyword').includes(r.address.split(/[（(]/)[0]));
   }
 }
 assert.equal(new URL(C.webUrl({name:'测试',lookupPoiId:'B001C8X9BT&x=y'})).pathname,'/search');
 for(const x of P.unlinked){
   assert.ok(x.address&&x.reason);
   assert.equal(new URL(C.webUrl(C.destination(x,null,true))).pathname,'/search');
   assert.equal(new URL(C.webUrl(C.destination(x,null,!C.verified(x)))).pathname,x.poiId?'/navigation':'/search');
 }
});
test('video signs disambiguate Nanning, Qingdao and Yanji without changing review identities',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const search=query=>D.filterRestaurants(restaurants,{query},null,{},P.placeName);
 const second=search('侏罗纪 柳沙')[0];
 assert.equal(second.id,'suipo:BV1VxUuBTETo:second');
 assert.equal(second.poiId,'B0GD3Y1D7H');
 const first=search('龙上水 柳沙')[0];assert.ok(C.verified(first));assert.notEqual(first.poiId,second.poiId);
 assert.equal(search('老三李村河底 虎山路')[0].poiId,'B0IUT55D4N');
 assert.equal(search('王排骨汤 河畔花园')[0].name,'二境餐厅');
 assert.equal(search('临沂路387号')[0].name,'姐妹餐厅');
 assert.equal(P.placeName({...second,address:'个人新地址'}),'');
});

test('merchant reference points keep address evidence without inventing AMap identifiers',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 for(const p of P.merchantPoints){
  const r=restaurants.find(row=>row.id===p.id);
  assert.equal(P.evidence(r),p);
  assert.equal(p.merchantOnly,true);
  assert.match(p.merchantSource,/^https:\/\/gs\.ctrip\.com\//);
  assert.equal(r.poiId,'');
  assert.equal(P.evidence({...r,address:'个人新地址'}),null);
  assert.equal(new URL(C.webUrl(r)).pathname,'/navigation');
 }
 const x=restaurants.find(row=>row.poiId==='B0GD3Y1D7H');
 assert.match(P.displayName(x),/侏罗纪/);
 assert.equal(P.displayName({...x,address:'个人新地址'}),x.name);
});

test('street numbers are separate destinations, never verified branches',()=>{
 const doors=[...P.candidates,...P.unlinked].filter(p=>p.door);
 assert.ok(doors.length);
 for(const p of doors){
  assert.equal(C.verified(p),false);
  const target=C.doorDestination(p);
  assert.equal(new URL(C.webUrl(target)).pathname,'/navigation');
  assert.ok(target.name.endsWith('（仅门牌）'));
  assert.equal(target.poiId,undefined);
  assert.equal(C.doorDestination({...p,city:'其他城市'}),null);
  assert.equal(C.doorDestination({...p,door:{...p.door,latitude:null}}),null);
 }
});

test('unconfirmed branch and nearby landmarks never become verified destinations',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const area=restaurants.filter(r=>P.candidate(r)?.areaOnly);
 assert.ok(area.some(r=>r.name.includes('亚明市场')));
 for(const r of restaurants.filter(r=>P.candidate(r)?.reviewOnly)){
   const p=P.candidate(r);
   assert.ok(p.reason);
   assert.equal(C.verified(r),false);
   assert.equal(p.door,undefined);
   assert.equal(C.pins([r]).length,0);
   const target=new URL(C.webUrl(C.destination(r,p)));
   if(p.addressOnly){
     assert.equal(p.lookupPoiId,undefined);
     assert.equal(target.pathname,'/search');
     assert.ok(target.searchParams.get('keyword').includes(p.place));
     const address=new URL(C.webUrl(C.destination(r,p,true)));
     assert.equal(address.pathname,'/search');
     assert.ok(address.searchParams.get('keyword').includes(p.address));
   }else{
     assert.ok(p.lookupPoiId);
     assert.equal(target.pathname,'/poidetail');
   }
   assert.equal(P.candidate({...r,address:'自己的门牌'}),null);
 }
});
test('storefront evidence resolves Pu Xian, preserves old reviews and keeps Jiangxi separate',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const byVideo=bv=>restaurants.find(r=>r.visits.some(v=>v.bvid===bv));
 const pu=byVideo('BV1KToHB7Est');
 assert.ok(C.verified(pu));assert.match(pu.address,/西长南街/);
 const jiangxi=byVideo('BV1uHANzsEEk');
 assert.equal(C.verified(jiangxi),true);
 assert.equal(jiangxi.poiId,'B0KKCDEW3A');
 assert.match(jiangxi.address,/十里河|武圣路52号/);
 assert.doesNotMatch(jiangxi.address,/老君堂/);
 const mia=byVideo('BV1ZyyQzgE6S');
 assert.ok(P.evidence(mia).branchHint);
 const fish=restaurants.filter(r=>r.name==='水一方鱼馆');
 assert.equal(fish.length,2);assert.equal(C.pins(fish).length,1);
 assert.notEqual(fish[0].id,fish[1].id);
 assert.equal(fish[0].poiId,fish[1].poiId);
 assert.match(P.evidence(fish[0]).place,/兆军/);
});

test('storefront and street evidence select the right branch even when search order differs',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 for(const [bv,place,second] of [
   ['BV12Q4y1L7Et','临江街119号',8],
   ['BV1km4y1G7zZ','名辉豪庭',3],
   ['BV1qN411H7Vk','望花路西里',5],
   ['BV1Ew4m1v7jc','花园路2号',8],
   ['BV1vr421T7fM','运河码头3号',4],
   ['BV13z421m7K5','顺源街5号',7],
 ]){
   const r=restaurants.find(x=>x.visits.some(v=>v.bvid===bv));
   assert.ok(C.verified(r)&&!P.building(r),bv);
   assert.ok(r.address.includes(place),bv);
   assert.equal(P.evidence(r).videoSecond,second);
   assert.equal(P.candidate(r),null);
   assert.equal(C.destination(r,P.candidate(r)).poiId,r.poiId);
 }
});
test('a conflicting house number cannot route, and a building remains a building',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const visit=bv=>restaurants.find(x=>x.visits.some(v=>v.bvid===bv));
 const resolved=visit('BV1mj411Y7Wx');
 assert.equal(P.candidate(resolved),null);
 assert.match(resolved.address,/242号.*244号/);
 assert.equal(C.destination(resolved,null).poiId,'B001793TRR');
 assert.ok(P.evidence(resolved).reference.includes('B001793TRR'));
 const conflict=visit('BV1jXSWYbEw2');
 assert.match(P.candidate(conflict).reason,/公园路33号.*团结路/);
 assert.equal(C.verified(conflict),false);
 assert.equal(C.pins([conflict]).length,0);
 assert.ok(P.building(visit('BV13t421L7rf')));
});

test('branch plaques and address checks take precedence over the first same-name result',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const byId=id=>restaurants.find(r=>r.id===id);
 assert.equal(P.evidence(byId('suipo:BV1vbF6zREWD:biaoer')).videoSecond,134);
 assert.notEqual(byId('suipo:BV1vbF6zREWD:biaoer').poiId,byId('suipo:BV1vbF6zREWD:original').poiId);
 for(const [id,poi,addr] of [
   ["suipo:BV1vbF6zREWD:biaoer", "B02E001YP5", "常德市武陵区育才路169号"],
   ["suipo:BV1FyYSzGEtg:original", "B0FFF3J6YG", "上海市黄浦区黄陂南路376号"],
   ["suipo:BV1Tb42177Lw:original", "B0G1Z443PC", "北京市西城区西四北大街路东张记"],
   ["suipo:BV1Sr4y1o7gY:original", "B0FFF3AK95", "杭州市拱墅区环城北路76号创意"],
   ["suipo:BV1D64y1K7uj:original", "B0FFIEU5Z2", "北京市朝阳区朝外街道工体南路1"],
   ["suipo:BV16w411Y7Yh:original", "B0FFKVYNKD", "济南市历下区经十路11111号"],
   ["suipo:BV1gh4y1T7vA:original", "B0202150S1", "扬州市邗江区长春路1号"],
   ["suipo:BV1uP4y1M7eZ:original", "B0FFIPC3YE", "北京市朝阳区朝阳门外大街20号"],

 ]){
   const r=byId(id);
   assert.equal(P.candidate(r),null);
   assert.equal(P.evidence(r).poiId,poi);
   assert.ok(r.address.includes(addr));
   assert.equal(C.destination(r,null).poiId,poi);
   assert.equal(P.evidence({...r,visits:[]}),null);
 }
 for(const id of ["suipo:BV1wW1FY4Eak:original", "suipo:BV1VJyPYQEL6:original"]){
   const r=byId(id);
   assert.ok(P.candidate(r).lookupPoiId);
   assert.equal(C.verified(r),false);
   assert.equal(C.pins([r]).length,0);
 }
});

test('reviewed venues use the correct GCJ02 destination for the individual video record',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const find=id=>restaurants.find(r=>r.id===id);
 assert.match(find('suipo:BV1do4y1x7cy:original').address,/珍珠路22号/);
 for(const [id,poi,lng,lat] of [
   ["suipo:BV1Bbjp6zEcd:original","B03E40MABX",86.259332,41.357537],
   ["suipo:BV1qq2JYGEpn:original","B0FFIN8BRP",87.589773,43.817191],
   ["suipo:BV1wJx4eKEPW:original","B0MUOR4P0K",87.738818,43.807229],
   ["suipo:BV1nW42197Bd:original","B0FFH3LFCC",125.376872,43.826336],
   ["suipo:BV1Jt421w7Ji:original","B0FFGJY7LZ",116.294006,39.907873],
   ["suipo:BV18a4y1d7qo:original","B0FFJHBXUN",103.704337,29.582022],
   ["suipo:BV1wb4y1W7B5:original","B000A7ZDMB",116.411656,39.900485],
   ["suipo:BV1nG411C7Pr:original","B00170L798",106.515875,29.538567],
   ["suipo:BV18h4y1278T:original","B0FFIK7MKD",120.17666,30.238945],
   ["suipo:BV19x4y1o7GJ:original","B000A7ZTN6",116.47123,39.931924],
   ["suipo:BV1RirSBKED9:wojia","B0HU7KVHDE",120.071884,30.293083],

 ]){
   const r=find(id);
   assert.equal(C.verified(r),true,id);
   assert.equal(P.evidence(r).poiId,poi);
   assert.equal(C.destination(r,null).poiId,poi);
   assert.equal(P.candidate(r),null);
   assert.equal(r.coordinateSystem,'GCJ02');
   const url=new URL(C.webUrl(r));
   assert.equal(url.pathname,'/navigation');
   assert.deepEqual(url.searchParams.get('to').split(',').slice(0,2).map(Number),[lng,lat]);
 }
 assert.match(find('suipo:BV1Bbjp6zEcd:original').address,/尉犁县/);
 assert.match(find('suipo:BV1qq2JYGEpn:original').address,/明园西路66号/);
 for(const id of ["suipo:BV1jXSWYbEw2:original", "suipo:BV18hbSzjEGG:original", "suipo:BV1RN411n7Df:original", "suipo:BV1trUAYpEDF:original"]){
   const r=find(id);
   assert.ok(P.candidate(r),id);
   assert.equal(C.verified(r),false);
   assert.equal(C.pins([r]).length,0);
   assert.equal(new URL(C.webUrl(r)).pathname,'/search');
 }
});

test('two Qiqihar restaurants in the same video retain different addresses and pins',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const pair=['original','second'].map(part=>restaurants.find(r=>r.id==='suipo:BV1fvSzBvEot:'+part));
 assert.deepEqual(pair.map(r=>C.destination(r,null).poiId),['B01C40O6XY','B0FFGSCI3M']);
 assert.match(pair[0].address,/中华西路38号/);
 assert.match(pair[1].address,/朝阳路131号/);
 assert.match(P.displayName(pair[1]),/付胖子/);
 assert.equal(C.pins(pair).length,2);
 assert.equal(P.unlinked.some(r=>r.poiId===pair[1].poiId),false);
});

test('branch review keeps restaurant, building and search destinations distinct',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const find=id=>restaurants.find(x=>x.id===id);
 for(const [id,poi,lng,lat] of [
   ["suipo:BV1JQ4y1h7PQ:original","B00178XD3J",106.58404,29.559132],
   ["suipo:BV18v4y1c7qT:original","B000A2C7FE",116.460924,39.996731],
   ["suipo:BV1do4y1x7cy:original","B0FFIXY69F",111.286101,30.713145],
   ["suipo:BV14tHWetEki:original","B0K62RCV6E",116.321418,39.845004],
   ["suipo:BV1Jm421G72m:original","B0I33MOM4K",116.47667,39.950225],
   ["suipo:BV1Jr421c7ii:original","B0JU41BGO8",116.460623,39.933004],
   ["suipo:BV19F411k77r:original","B020200265",119.433022,32.39715],
   ["suipo:BV1Po4y1K7go:original","B0G2RHJ57K",106.713915,26.575193],
   ["suipo:BV1Lh411c72s:original","B000A84D4N",116.410673,39.927481],
   ["suipo:BV1LT41127T5:original","B00160CRL5",117.160536,39.151281],
   ["suipo:BV1ad4y177Uz:original","B001605UH7",117.198932,39.124989],
   ["suipo:BV18U4y1Y7r2:original","B0FFGLZEWK",116.462879,39.921089],
   ["suipo:BV1r14y1b7MF:original","B0H1V5SLJO",116.518265,39.924497],
   ["suipo:BV1BR4y1K7R3:original","B0H26C27DO",116.397916,39.896432],

 ]){
   const r=find(id);
   assert.ok(r,id);
   assert.equal(P.candidate(r),null);
   assert.equal(P.evidence(r).poiId,poi);
   assert.equal(C.verified(r),true);
   assert.equal(r.coordinateSystem,'GCJ02');
   assert.equal(P.building(r),poi==='B020200265');
   const dest=C.destination(r,null);
   assert.equal(dest.poiId,poi);
   const url=new URL(C.webUrl(dest));
   assert.equal(url.pathname,'/navigation');
   assert.deepEqual(url.searchParams.get('to').split(',').slice(0,2).map(Number),[lng,lat]);
   assert.equal(P.evidence({...r,visits:[]}),null);
   assert.equal(P.evidence({...r,address:'本机地址'}),null);
 }
 assert.match(find('suipo:BV1JQ4y1h7PQ:original').address,/道门口9号附5号2楼/);
 assert.equal(find('suipo:BV18v4y1c7qT:original').city,'北京市');
 assert.match(find('suipo:BV1Lh411c72s:original').address,/大佛寺东街47号/);
 assert.equal(C.verified(find('suipo:BV1CS411w7nq:original')),false);
 for(const id of ["suipo:BV1jXSWYbEw2:original","suipo:BV1RN411n7Df:original","suipo:BV15S4y1A7bK:original"]){
   const r=find(id);
   assert.ok(r,id);
   assert.equal(C.verified(r),false);
   assert.equal(C.pins([r]).length,0);
   assert.equal(new URL(C.webUrl(r)).pathname,'/search');
 }
});

test('cross-checked branches navigate to the audited GCJ-02 coordinates',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const find=id=>restaurants.find(r=>r.id===id);
 for(const [id,poi,lng,lat] of [
   ["suipo:BV1u6421c71j:original","B000AA1AMW",116.352819,39.910901],
   ["suipo:BV1wU4y167Tn:original","B0FFJSBUZH",116.462036,39.886808],
   ["suipo:BV1e34y1s7os:original","B000A8VODP",116.408573,39.953954],
   ["suipo:BV1i34y1p7uF:original","B0FFKYRBL8",116.460339,39.910375],
   ["suipo:BV11v4y1C7om:original","B0FFHK25UV",116.449977,39.94062],
   ["suipo:BV1Yy41187bz:original","B0FFFQLGJY",113.607042,34.754763],
   ["suipo:BV18U421o7kJ:original","B0G2ZHEA5Z",117.202766,34.2902],
   ["suipo:BV1qXztYUE1i:original","B000A811IK",116.466285,39.924688],
   ["suipo:BV1gQtpeyEAr:original","B0HDOX8DUY",113.299933,40.106062],
   ["suipo:BV1eN411m7gx:original","B0FFFQ0OPR",116.46112,39.899744],
   ["suipo:BV1nA4y1Q7bc:original","B0FFH12UEF",116.417689,39.898278],
   ["suipo:BV1k3411n7do:original","B0FFG9V1R9",116.402873,39.914525],
   ["suipo:BV1Hg2RYmEhy:ice-cream","B0LRSR400M",81.309183,43.931239],
   ["suipo:BV1gP41137zz:original","B0HU7KWCH4",116.456159,39.930854],
   ["suipo:BV1Xd4y1N7sH:original","B0FFJ3PAT4",116.715478,39.950714],
   ["suipo:BV1vd4y1c7so:original","B0JRRCTYDY",116.459954,39.937636],
   ["suipo:BV1qVBYYoEne:original","B000A88EG4",116.454338,39.934875],
   ["suipo:BV1LxH9zDEfG:original","B017A00HXU",114.353164,34.794336],
   ["suipo:BV1rFYBzkEwt:original","B0FFK6NWHL",121.498458,31.226455],
   ["suipo:BV1Bh411c7UA:original","B0LGP5LF31",123.416958,41.788983],
   ["suipo:BV1zF3ez6Erw:original","B0IATNEJ96",117.155269,39.186945],
   ["suipo:BV12j411x7ah:original","B0I36U6YY0",116.405896,40.005523],
   ["suipo:BV1sT411q7Jz:original","B0HUU5SQF2",112.979774,28.2532],
   ["suipo:BV1ha4y187po:original","B0FFF4XU83",116.740714,23.640519],
   ["suipo:BV1dj411M78f:original","B0FFFA8TEX",117.205251,39.105357],
   ["suipo:BV1pF4m1u7T8:original","B020401LYF",117.167168,34.250803],
   ["suipo:BV1Ri4y1U7nM:original","B000A7CC6R",116.394674,39.890833],
   ["suipo:BV1mj411Y7Wx:original","B001793TRR",106.513585,29.597746],
   ["suipo:BV1Hh8fzwESu:original","B01C30123E",126.625682,45.736522],
   ["suipo:BV1vk4y1H7GE:original","B0GK2SG9EV",106.715733,26.573972],
   ["suipo:BV15M411w7QQ:original","B0M6SZ33UA",117.160712,39.15103],
   ["suipo:BV19bhpzSEyv:original","B0FFFAHU5P",126.601707,45.770538],
   ["suipo:BV1GJUbYYEpK:original","B0IAGZ3TVA",116.488139,39.889764],
   ["suipo:BV1fspMeMEW3:original","B0HRN5VKTW",116.293095,39.78063],
   ["suipo:BV1Tw4116793:original","B0KKHU8KPS",116.418198,39.910111],
   ["suipo:BV1FtTGzMEEb:original","B0IGUZVUOY",104.081092,30.666931],
   ["suipo:BV1hi421Y7P4:original","B0FFHOGT5Y",125.416964,43.824437],
   ["suipo:BV1Hx421m79J:original","B013801LEK",115.502241,38.863703],
   ["suipo:BV1xZ421b7zJ:original","B0FFLC1HXA",104.626014,28.756449],
   ["suipo:BV1jc411r7gF:original","B0FFHMRJDU",106.571236,29.555569],
   ["suipo:BV1PF411r7x9:original","B0FFIVS64K",116.408555,39.916248],
   ["suipo:BV1AX4y1S7tQ:original","B0FFGI8XYN",117.222091,39.119059],
   ["suipo:BV1Cs4y1t7jg:original","B0FFLCC2TW",117.212134,39.115396],
   ["suipo:BV1ka411n7Nd:original","B000A84Y6Y",116.373788,39.920467],
   ["suipo:BV14N4y157tC:original","B0K6N70TVV",116.462782,39.893901],
   ["suipo:BV1v8411e7S9:original","B000A9MELP",116.372787,39.93141],
   ["suipo:BV1EB7G62EGE:lijie","B0FFHMRJDU",106.571236,29.555569],
 ]){
   const r=find(id);
   assert.ok(r,id);
   assert.equal(P.candidate(r),null);
   assert.equal(P.evidence(r).poiId,poi);
   const dest=C.destination(r,null);
   assert.equal(dest.poiId,poi);
   assert.equal(r.coordinateSystem,'GCJ02');
   const url=new URL(C.webUrl(dest));
   assert.equal(url.pathname,'/navigation');
   assert.deepEqual(url.searchParams.get('to').split(',').slice(0,2).map(Number),[lng,lat]);
 }
 assert.match(find('suipo:BV1u6421c71j:original').address,/南礼士路58号/);
 assert.equal(P.building(find('suipo:BV1eN411m7gx:original')),false);
 assert.equal(P.building(find('suipo:BV1nA4y1Q7bc:original')),true);
 assert.equal(P.building(find('suipo:BV1k3411n7do:original')),false);
 assert.equal(P.building(find('suipo:BV1Hg2RYmEhy:ice-cream')),false);
 assert.equal(P.building(find('suipo:BV1gP41137zz:original')),false);
 assert.equal(P.building(find('suipo:BV1Xd4y1N7sH:original')),false);
 assert.equal(P.building(find('suipo:BV1vd4y1c7so:original')),true);
 assert.equal(P.building(find('suipo:BV1qVBYYoEne:original')),true);
 assert.equal(P.building(find('suipo:BV1LxH9zDEfG:original')),false);
 assert.equal(P.building(find('suipo:BV1rFYBzkEwt:original')),false);
 assert.equal(P.building(find('suipo:BV1Bh411c7UA:original')),false);
 assert.equal(P.building(find('suipo:BV1zF3ez6Erw:original')),false);
 assert.equal(P.building(find('suipo:BV12j411x7ah:original')),false);
 assert.equal(P.building(find('suipo:BV1sT411q7Jz:original')),false);
 assert.equal(P.building(find('suipo:BV1ha4y187po:original')),false);
 assert.equal(P.building(find('suipo:BV1dj411M78f:original')),false);
 assert.equal(P.building(find('suipo:BV1pF4m1u7T8:original')),false);
 assert.equal(P.building(find('suipo:BV1Ri4y1U7nM:original')),false);
 assert.equal(P.building(find('suipo:BV1mj411Y7Wx:original')),false);
 assert.equal(P.building(find('suipo:BV1Hh8fzwESu:original')),false);
 assert.equal(P.building(find('suipo:BV1vk4y1H7GE:original')),false);
 assert.equal(P.building(find('suipo:BV15M411w7QQ:original')),false);
 assert.equal(P.building(find('suipo:BV19bhpzSEyv:original')),false);
 assert.equal(P.building(find('suipo:BV1GJUbYYEpK:original')),false);
 assert.equal(P.building(find('suipo:BV1fspMeMEW3:original')),false);
 assert.match(find('suipo:BV1Tw4116793:original').address,/东单北大街120号/);
 assert.match(find('suipo:BV1hi421Y7P4:original').address,/博硕路1138号.*125号房/);
 assert.match(find('suipo:BV1Hx421m79J:original').address,/中华小区/);
 assert.match(find('suipo:BV1xZ421b7zJ:original').address,/长江大道西段9号/);
 assert.match(P.displayName(find('suipo:BV14N4y157tC:original')),/乐成中心SPACE3/);
});

test('Chongqing repeat visits share a pin without mixing in the first venue',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const pair=['suipo:BV1jc411r7gF:original','suipo:BV1EB7G62EGE:lijie'].map(id=>restaurants.find(r=>r.id===id));
 assert.deepEqual(C.pins(pair),[pair]);
 assert.ok(P.evidence(pair[1]).videoSecond>130);
 const other=restaurants.find(r=>r.id!==pair[1].id && r.visits.some(v=>v.bvid==='BV1EB7G62EGE'));
 assert.ok(other);
 assert.notEqual(other.poiId,pair[1].poiId);
 assert.equal(C.pins([...pair,other]).length,2);
});

test('Jinan storefront alias is searchable without navigating to a relocated entrance',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const r=restaurants.find(r=>r.id==='suipo:BV1RN411n7Df:original');
 const clue=P.candidate(r);
 assert.equal(clue.lookupPoiId,undefined);
 assert.equal(clue.addressOnly,true);
 assert.match(clue.place,/刘小忙/);
 assert.equal(C.verified(r),false);
 const url=new URL(C.webUrl(C.destination(r,clue)));
 assert.equal(url.pathname,'/search');
 assert.match(url.searchParams.get('keyword'),/刘小忙/);
});

test('CaicaiGO shop and adjacent garage do not share a street number',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const r=restaurants.find(x=>x.id==='suipo:BV1VW421R7yJ:original');
 assert.equal(P.candidate(r),null);
 assert.equal(r.poiId,'B03A30Z3ZA');
 assert.match(P.evidence(r).reference,/B0FFG62RPS$/);
 assert.match(r.address,/靖远路179-191号/);
 assert.doesNotMatch(r.address,/401号/);
 const to=new URL(C.webUrl(C.destination(r,null))).searchParams.get('to');
 assert.deepEqual(to.split(',').slice(0,2).map(Number),[103.828557,36.067977]);
 assert.equal(P.evidence({...r,address:'我的地址'}),null);
 const noodles=restaurants.find(x=>x.id==='suipo:BV12z421h77w:original');
 assert.equal(C.verified(noodles),false);
 assert.ok(P.candidate(noodles).door);
});
test('A street landmark never replaces the position of a stall',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const stalls=restaurants.filter(r=>r.visits.some(v=>v.bvid==='BV1Hg2RYmEhy')&&P.candidate(r)?.areaOnly);
 assert.equal(stalls.length,4);
 for(const r of stalls){
  const clue=P.candidate(r);
  assert.equal(clue.lookupPoiId,'B0HDZC0DT7');
  assert.equal(C.verified(r),false);
  assert.equal(C.destination(r,clue).longitude,undefined);
  assert.equal(new URL(C.webUrl(C.destination(r,clue))).pathname,'/poidetail');
 }
 assert.deepEqual(C.pins(stalls),[]);
});
test('Checked address details keep historic branches and building destinations distinct',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const poi=id=>restaurants.find(r=>r.poiId===id);
 assert.ok(P.building(poi('B00154DRA8')));
 assert.match(poi('B00154DRA8').address,/南京东路20号/);
 assert.match(poi('B01AF124K1').address,/西安大路5722号/);
 assert.match(P.placeName(poi('B0JBAY7KAD')),/暂停营业/);
 for(const id of ['B0FFLKB1I3','B001555K2A','B0FFIN8BRP'])assert.match(P.placeName(poi(id)),/历史店址/);
 assert.match(P.unlinked.find(x=>x.name==='广州酒家').address,/骏美二巷/);
});

test('area overlays respect identity, keep local edits and never become verified restaurants',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 assert.equal(new Set(P.areas.map(a=>a.id)).size,P.areas.length);
 for(const a of P.areas){
   const r=restaurants.find(x=>x.id===a.id);
   assert.equal(P.area(r),a,a.name);
   assert.equal(r.city,a.city);
   assert.ok(a.reason&&a.bv);
   assert.equal(C.verified(r),false);
   assert.equal(C.compact(r).latitude,undefined);
   assert.equal(P.evidence(r),null);
   for(const edit of [{name:'新店名'},{address:'个人标注'},{branch:'个人分店'},{city:'其他城市'},{poiId:'other'},{latitude:30},{visits:[]}]){
     const local={...r,...edit};
     assert.equal(P.area(local),null);
     assert.deepEqual(P.enrich(local),local);
   }
   const target=C.areaDestination(a);
   if(!a.latitude){assert.equal(target,null);continue;}
   assert.ok(a.area&&a.longitude);
   assert.ok(C.verified(target));
   assert.match(target.name,/大致位置/);
   assert.equal(target.poiId,undefined);
   assert.equal(target.visits,undefined);
   const url=new URL(C.webUrl(target));
   assert.equal(url.pathname,'/navigation');
   assert.equal(url.searchParams.get('to'),[a.longitude,a.latitude,target.name].join(','));
   assert.equal(C.areaDestination({...a,coordinateSystem:'WGS84'}),null);
   assert.equal(C.areaDestination({...a,longitude:0}),null);
 }
});
test('market references share one map circle; districts and city clues are searchable without fake coordinates',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const group=restaurants.filter(r=>P.area(r)?.area==='亚明市场');
 const geo=r=>C.verified(r)?r:C.areaDestination(P.area(r));
 assert.equal(group.length,6);
 assert.equal(C.pins(group).length,0);
 assert.deepEqual(C.pins(group,geo),[group]);
 const names=q=>D.filterRestaurants(restaurants,{query:q},null,{},P.placeName).map(x=>x.name);
 assert.ok(names('徐泾菜市场').some(n=>n.includes('煎包')));
 assert.ok(names('县西巷').includes('魁盛居'));
 assert.ok(names('飞凤峡').includes('叶家大院'));
 const district=restaurants.find(r=>r.name.startsWith('gaga（深圳站'));
 assert.equal(P.area(district).area,'南山区');
 assert.equal(C.pins([district],geo).length,0);
 assert.ok(names('南山区').includes(district.name));
 assert.ok(names('马南路').includes('玉米地烧烤'));
 const duck=restaurants.filter(r=>P.area(r)?.area==='前门至和平门一带');
 assert.equal(duck.length,2);
 assert.equal(new Set(duck.map(r=>r.id)).size,2);
 assert.deepEqual(C.pins(duck,geo),[duck]);
 const skipped=restaurants.filter(r=>['BV19S4y1a7n4','BV1jj411a7tZ'].includes(r.visits[0].bvid));
 assert.equal(skipped.length,8);
 assert.equal(C.pins(skipped,geo).length,0);
 const user={...group[0],address:'我的标注',latitude:41.8,longitude:123.4,addressVerified:true,coordinateSystem:'GCJ02'};
 assert.equal(geo(user),user);
 assert.equal(P.area(user),null);
});

test('native AMap passes GCJ02 directly and keeps distinct reviews and rough locations',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const payload=C.nativePayload(restaurants,r=>P.area(r));
 const rows=payload.restaurants;
 assert.equal(rows.length,517);
 assert.equal(rows.filter(r=>r.approximate).length,118);
 assert.ok(JSON.stringify(payload).length<192000);
 for(const p of rows){
  const r=restaurants.find(x=>x.id===p.id),target=p.approximate?P.area(r):r;
  assert.equal(p.latitude,target.latitude);
  assert.equal(p.longitude,target.longitude);
  assert.equal(p.coordinateSystem,'GCJ02');
  assert.ok(p.address && p.name && !p.visits);
 }
});

test('reviewed city-only rows keep their city and reason without creating map points',()=>{
 const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const unplaced=restaurants.filter(r=>r.city&&!C.verified(r)&&!P.area(r)?.latitude);
 assert.equal(unplaced.filter(r=>r.id!=='suipo:BV1XGmmzxEFX:original').length,42);
 assert.equal(unplaced.length,43);
 assert.match(P.locationNote(unplaced.find(r=>r.id==='suipo:BV1XGmmzxEFX:original')),/廊坊/);
 assert.equal(restaurants.filter(P.locationNote).length,43);
 assert.equal(C.nativePayload(unplaced,r=>P.area(r)).restaurants.length,0);
 for(const r of unplaced){
  assert.ok(P.locationNote(r));
  assert.equal(P.locationNote({...r,visits:[]}), '');
  assert.equal(P.locationNote({...r,address:'本机标注',addressVerified:true}), '');
 }
});
