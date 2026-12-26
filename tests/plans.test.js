const test=require('node:test');
const assert=require('node:assert/strict');
const dir='../app/src/main/assets/www/';
const P=require(dir+'plans.js');
global.Core=require(dir+'app-core.js');
global.WeijueCore=require(dir+'weijue-core.js');
global.localStorage={setItem(){}};
global.escapeHtml=s=>s;
test('per person price uses cents and leaves missing prices out of subtotal',()=>{
  assert.equal(P.total([{price:78},{price:38}],2),'参考合计 ¥116 · 人均 ¥58');
  assert.match(P.total([{price:29.9},{price:10.1},{}],2),/已知小计 ¥40 · 已知人均 ¥20.*1 道未标价/);
  assert.doesNotMatch(P.total([{}],1),/¥/);
});
test('shopping keeps incompatible quantities separate',()=>{
 const rows=P.merge(['2g','3克','1勺','适量',''].map(amount=>({amount,name:'盐'})));
 assert.deepEqual(rows.map(r=>r.amount),['5克','1勺','适量 + 未注明']);
});
test('stock uses required ingredients and optional pantry exclusions',()=>{
 const r={ingredients:[{name:'鸡蛋'},{name:'盐'},{name:'葱',optional:true}]};
 assert.deepEqual(P.missing(r,['鸡蛋'],true),[]);
 assert.deepEqual(P.missing(r,['鸡蛋'],false),['盐']);
});
test('time links preserve URL and allow second zero',()=>{
 const v={url:'https://www.bilibili.com/video/BV1BRQNBrEcB/?p=2',reviewedDishes:[{name:'菜',sentiment:'unknown',sourceTimestampSeconds:0}]};
 assert.match(P.dishRows(v,0),/p=2&t=0/);
 delete v.reviewedDishes[0].sourceTimestampSeconds;
 assert.doesNotMatch(P.dishRows(v,0),/href/);
});
test('single swap and recent meals preserve other courses and locks',()=>{
 const {recipes}=require('../tools/check-weekly-content.cjs').loadBuiltins();
 const rows=P.refresh(recipes,[],[],false);
 rows[1].locked=true;
 const changed=P.refresh(recipes,[],rows,true,0);
 assert.notEqual(rows[0].key,changed[0].key);
 assert.equal(rows[1].key,changed[1].key);
 assert.equal(rows[2].key,changed[2].key);
 const record={id:changed[0].key,name:changed[0].recipe.name};
 P.mark([record,record],{});
 const backup=JSON.parse(JSON.stringify(P.exportData()));
 P.restore(backup);
 assert.equal(P.exportData().history.length,1);
 assert.notEqual(P.refresh(recipes,[],changed,false)[0].recipe.name,record.name);
});
test('every restaurant and visit has individually selectable dishes and independent price evidence',()=>{
 const all=require('../tools/check-weekly-content.cjs').loadBuiltins().restaurants;
 const D=require(dir+'restaurant-core.js');
 for(const raw of all){
  const r=D.normalizeRestaurant(raw);
  const ids=new Set();
  for(const [i,v] of P.withDishes(r).entries()){
   const html=P.dishRows(v,i);
   assert.ok(v.reviewedDishes.length>0);
   assert.ok(v.url);
   v.reviewedDishes.forEach((dish,j)=>{
     const id=i+'-'+j;
     assert.ok(html.includes('data-pick="'+id+'"'));
     assert.ok(!ids.has(id));ids.add(id);
     assert.ok(html.includes(dish.name));
     assert.ok(html.includes(Number.isFinite(dish.price)?'¥'+Number(dish.price.toFixed(2)):'未标价'));
   });
  }
 }
});
test('local records with no video use plain dish names and unknown prices',()=>{
 const v=P.withDishes({visits:[],dishes:['家常面']})[0];
 assert.match(P.dishRows(v,0),/家常面.*未标价/);
 assert.doesNotMatch(P.dishRows(v,0),/href/);
});
