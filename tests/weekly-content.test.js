const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../app/src/main/assets/www/app-core.js');
const dining = require('../app/src/main/assets/www/restaurant-core.js');
const model = require('../app/src/main/assets/www/weijue-core.js');
const {loadBuiltins, validate} = require('../tools/check-weekly-content.cjs');
const ledger = require('../docs/weekly-20261215.json');
const data = loadBuiltins();
test('future weekly batches include the exact cooking channel without changing historical sources',()=>{
  const {accountsFor}=require('../tools/check-weekly-content.cjs');
  const current=accountsFor({run:'20261228-090000'});
  assert.equal(current.size,6);
  assert.equal(current.get(686309549),'手艺人-隋坡');
  assert.equal(current.has(321274468),false);
  for(const frozen of [ledger,require('../docs/weekly-20261227.json')]){
    assert.equal(accountsFor(frozen).size,5);
    assert.equal(accountsFor(frozen).has(686309549),false);
  }
});
const {recipes,restaurants} = data.batch;
test('Dec 27 continuation preserves historical and incremental sources, prices and variants',()=>{
  const entries=require('../docs/weekly-20261227.json').entries;
  assert.equal(entries.length,22);
  assert.equal(entries.filter(x=>x.history).length,12);
  assert.equal(entries.filter(x=>x.status==='reviewed').length,20);
  assert.deepEqual(entries.filter(x=>x.status!=='reviewed').map(x=>x.status),['excluded','excluded']);
  const {recipes,restaurants}=data.nextBatch;
  assert.equal(recipes.filter(x=>x.source==='村驴').length,3);
  assert.equal(recipes.filter(x=>x.source==='老饭骨').length,16);
  assert.equal(model.dishes(recipes).find(g=>g.some(x=>x.name==='乾隆白菜')).length,2);
  const lamb=recipes.find(x=>x.name==='烧羊肉');
  assert.equal(lamb.ingredients[0].amount,'3公斤');
  assert.equal(lamb.ingredients.find(x=>x.name==='盐').amount,'105克');
  assert.equal(recipes.find(x=>x.name==='唐山煨肘子').steps.some(x=>x[1].includes('20分钟')),true);
  assert.equal(restaurants.length,1);
  const r=data.restaurants.find(x=>x.id===restaurants[0].id);
  assert.equal(r.name,'老来顺');
  assert.equal(r.visits[0].totalCost,347);
  assert.deepEqual(r.visits[0].reviewedDishes.map(x=>x.price??null),[null,80,90,null,80,25]);
  assert.equal(r.addressVerified,false);
});
const byName = name => recipes.find(x=>x.name===name);

test('weekly sources resolve to the actual built-in lists and preserve frozen counts',()=>{
  validate(data);
  assert.equal(ledger.entries.length,21);
  assert.equal(recipes.length,14);
  assert.equal(restaurants.length,1);
  assert.equal(data.recipes.length,513+recipes.length+19+6+data.historyRecipes.length+require('../docs/laofangu-review.json').length);
  assert.equal(data.restaurants.length,566+restaurants.length+1);
  assert.equal(data.restaurants.flatMap(x=>x.visits).flatMap(x=>x.reviewedDishes).length,2734+6+6);
  assert.equal(new Set(data.recipes.map(core.recipeRef)).size,data.recipes.length);
  for (const e of ledger.entries) {
    const rows=data.recipes.filter(x=>x.video===e.url);
    const visits=data.restaurants.flatMap(r=>r.visits.filter(v=>v.bvid===e.bvid));
    assert.equal(rows.length+visits.length,e.items.length,e.bvid);
  }
});

test('weekly review fails closed on duplicate IDs, missing loads or changed content',()=>{
  const duplicate=structuredClone(data);
  duplicate.recipes.push(recipes[0]);
  assert.throws(()=>validate(duplicate),/ID/);
  const missing=structuredClone(data);
  missing.restaurants.pop();
  assert.throws(()=>validate(missing));
  const changed=structuredClone(data);
  changed.batch.recipes[0].steps[0][2]=999;
  assert.throws(()=>validate(changed),/BV1XMCXzfESZ/);
});

test('same source has independently addressable noodles and chicken',()=>{
  const e=ledger.entries.find(x=>x.bvid==='BV1eRCsz9EoK');
  assert.equal(e.status,'reviewed');
  assert.ok(ledger.entries.every(x=>x.status!=='pending'));
  assert.equal(byName('大盘鸡（不炒糖色）').id,5034680223);
  const noodles=byName('手工扯面');
  assert.equal(noodles.ingredients[1].amount,'6克');
  assert.match(noodles.ingredients[1].note,/7克/);
  assert.deepEqual(noodles.steps.filter(s=>s[2]).map(s=>s[2]),[900,600,5400,60]);
  assert.deepEqual(recipes.filter(x=>x.video===e.url).map(x=>x.name),['大盘鸡（不炒糖色）','手工扯面']);
  assert.ok(data.recipes.some(x=>x.video?.includes('BV1kn4y1X72E')));
  assert.equal(ledger.entries.find(x=>x.bvid==='BV1h9yfzjESf').items.length,0);
  assert.equal(ledger.entries.filter(x=>x.status==='excluded').length,7);
});

test('card amounts, allocations and cooking timers remain distinct from seek positions',()=>{
  const amount=(name,item)=>byName(name).ingredients.find(x=>x.name===item).amount;
  assert.equal(amount('猪蹄冻','清水（炖煮）'),'10斤');
  assert.ok(byName('猪蹄冻').tips.some(x=>x.includes('薄盐20克')));
  assert.equal(amount('虾仁三鲜汤','清水（熬汤）'),'900克');
  assert.equal(amount('青椒虾滑酿肉','蚝油（馅）'),'8克');
  assert.equal(amount('青椒虾滑酿肉','蚝油（汁）'),'15克');
  assert.equal(amount('胡椒猪肚鸡','粗盐（搓洗）'),'80克');
  assert.equal(amount('胡椒猪肚鸡','盐（出锅）'),'2克');
  assert.equal(amount('砂锅芋头煲','清水'),'700克');
  assert.equal(amount('河蟹豆腐','味精'),'8克');
  assert.equal(amount('锅包牛肉','玉米淀粉'),'2勺');
  assert.deepEqual(byName('胡椒猪肚鸡').steps.find(s=>s[0]==='煲汤').slice(2),[5400,298]);
  assert.deepEqual(byName('照烧鸡肉麦多馅饼').steps.slice(-3).map(s=>s[2]),[600,600,600]);
  assert.equal(model.course(byName('虾仁三鲜汤')),2);
});

test('Tianjin historical prices, unknown branch and per-visit evidence survive normalization',()=>{
  const r=data.restaurants.find(x=>x.id===restaurants[0].id);
  assert.deepEqual([r.name,r.city,r.branch,r.price,r.addressVerified,r.latitude,r.longitude],
    ['惠宾餐厅','天津市','',null,true,39.100196,117.174642]);
  const [v]=r.visits;
  assert.equal(v.totalCost,550);
  assert.deepEqual(v.reviewedDishes.map(d=>[d.name,d.price,d.sourceTimestampSeconds]),[
    ['招牌爆腰花',78,14],['烧扒大肠',158,42],['清炒手剥虾仁',118,91],
    ['蒸羊羔',48,113],['鸡油冬瓜',58,150],['黄焖两样',68,219]]);
  assert.equal(v.reviewedDishes.reduce((n,d)=>n+d.price,0),528);
  assert.equal(v.reviewedDishes[1].sentiment,'mixed');
  assert.equal(model.localSpot([r],'天津市',[]).visit.url,v.url);
  assert.deepEqual(dining.filterRestaurants([r],{query:'惠宾 冬瓜'}),[r]);
});

test('weekly and legacy favorites, history, overrides, steps and visit evidence round-trip',()=>{
  const refs=new Set(data.recipes.map(core.recipeRef));
  const favorites=[data.recipes[0],...recipes].map(core.recipeRef);
  const recent=favorites.slice(-3);
  const [shop]=restaurants;
  const backup=core.createBackup([],favorites,recent,undefined,undefined,recipes,[],
    {overrides:[shop],personal:{[shop.id]:{favorite:true}}});
  const restored=core.mergeBackup({},JSON.parse(JSON.stringify(backup)),refs);
  assert.deepEqual(restored.favorites,favorites);
  assert.deepEqual(restored.recent,recent);
  assert.equal(restored.recipeOverrides.length,recipes.length);
  for(const r of recipes){
    const saved=restored.recipeOverrides.find(x=>x.id===r.id);
    assert.deepEqual(saved.steps,r.steps);
    assert.deepEqual(saved.provenance,r.provenance);
    assert.equal(saved.video,r.video);
  }
  assert.ok(restored.dining.personal[shop.id].favorite);
  assert.deepEqual(restored.dining.overrides[0].visits[0].reviewedDishes,shop.visits[0].reviewedDishes);
});

test('annual selection keeps the appendix separate and points at existing visits',()=>{
  const [top,previous]=data.freshBatch.annual;
  assert.deepEqual([top.items.length,top.extras.length,previous.items.length,previous.extras.length],[10,0,11,10]);
  assert.equal(top.bvid,'BV1eT2EzVEDT');
  assert.equal(previous.bvid,'BV1RirSBKED9');
  assert.ok(previous.extras.every(x=>x.at===369 && !x.reason));
  const names=book=>book.items.concat(book.extras).map(x=>data.restaurants.find(r=>r.id===x.id).name);
  assert.deepEqual(names(top),['老常德土锅土灶','口未餐家常菜','老兵私房菜','惠宾餐厅','荫营矿铜火锅（视频称呼）','如院','姐妹餐厅','蒲鲜菜馆','毛毛饭店','小六子饺面店']);
  assert.ok(previous.items.every(x=>x.id.endsWith(':original')));
  assert.deepEqual(names(previous).slice(11),['喜鼎','粤·向群饭店','老三篇','平平898','驼子饭店','卖鱼佬砂锅粥','食庐餐厅','食贵','好再来饭店','丘大恒仔酒家']);
  const changed=structuredClone(data);
  changed.freshBatch.annual[1].extras.pop();
  assert.throws(()=>validate(changed));
});
test('five lamb variants have separate identities, recipe timings and one original video',()=>{
  const recipes=data.freshBatch.recipes;
  const lamb=recipes.filter(r=>r.source==='手艺人-隋坡');
  assert.equal(lamb.length,5);
  assert.equal(new Set(lamb.map(core.recipeRef)).size,5);
  assert.ok(lamb.every(x=>x.video.endsWith('/BV1MPUpzSEiU/')));
  assert.deepEqual(lamb.map(x=>x.steps.map(s=>s[2]).filter(Boolean)),[[1500,2400],[1500],[],[],[600]]);
  assert.equal(recipes.find(x=>x.source==='村驴').name,'荷塘小炒');
});
