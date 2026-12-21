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
