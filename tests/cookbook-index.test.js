const test=require('node:test');
const assert=require('node:assert/strict');
const {build}=require('../tools/build-cookbook-index.cjs');
const model=require('../app/src/main/assets/www/weijue-core.js');
const data=require('../tools/check-weekly-content.cjs').loadBuiltins();
const ctx={window:{}};
require('node:vm').runInNewContext(require('node:fs').readFileSync(require('node:path').join(__dirname,'../app/src/main/assets/www/cookbook-index.js'),'utf8'),ctx);
const index=ctx.window.WJ_COOKBOOK;
test('cookbook citations are unique by region and only refer to existing dishes',()=>{
  assert.ok(Object.keys(index).length);
  for(const [name,rows] of Object.entries(index)){
    assert.ok(data.recipes.some(x=>x.name===name));
    assert.equal(new Set(rows.map(x=>x.region)).size,rows.length);
    for(const row of rows){
      assert.ok(row.region && row.title);
      assert.match(row.id,/^[a-f0-9]{24}$/);
      assert.equal(row.dish.replaceAll('熘','溜'),name.replaceAll('熘','溜'));
    }
  }
});
test('multi-region lookup retains recipe attribution and excludes personal copies',()=>{
  const r=data.recipes.find(x=>x.name==='麻婆豆腐');
  assert.equal(model.cuisine(r),'川菜');
  assert.ok(model.inCuisine(r,'book:川菜',index));
  assert.ok(model.inCuisine(r,'book:鲁菜',index));
  assert.ok(!model.inCuisine(r,'鲁菜',index));
  assert.ok(!model.inCuisine({...r,custom:true},'book:川菜',index));
  assert.ok(!model.inCuisine({...r,name:'北方版麻婆豆腐'},'book:川菜',index));
  assert.equal(model.bookEntries({name:'constructor'},index).length,0);
});
test('missing queries block regeneration, missing cuisine and unrelated hits are never inferred',()=>{
  assert.throws(()=>build(['菜'],{},[]));
  const rows=[['a'.repeat(24),'','热菜','书','菜'],['b'.repeat(24),'川菜','热菜','书','其他菜']];
  assert.equal(Object.keys(build(['菜'],{菜:rows},['川菜'])).length,0);
});

test('补录按做法匹配，异写仅用于筛选，个人修改不受影响',()=>{
  const r=data.recipes.find(x=>x.name==='老奶洋芋');
  assert.equal(model.cuisine(r),'滇菜');
  for(const changed of [{custom:true},{override:true},{id:0},{name:'土豆泥'},{cuisineEdited:true,cuisine:''}]){
    assert.deepEqual(model.cuisineTags({...r,...changed},index),['未确定']);
  }
  const variant=data.recipes.find(x=>x.name==='三不沾');
  assert.deepEqual(model.cuisineTags(variant,index),['鲁菜','北京菜']);
  assert.equal(model.bookEntries(variant,index).length,0);
  assert.deepEqual(model.cuisineTags({...variant,cuisineEdited:true,cuisine:'家乡菜'},index),['家乡菜']);
  assert.deepEqual(model.cuisineTags({...variant,custom:true},index),['未确定']);
  const additions=new Set([...data.nextBatch.recipes,...data.freshBatch.recipes].map(r=>r.id));
  const unknown=data.recipes.filter(r=>model.matchesTags(r,['未确定'],index));
  assert.ok(model.dishes(unknown.filter(r=>!additions.has(r.id)&&!data.historyRecipes.some(x=>x.id===r.id))).length<=250);
  assert.deepEqual(unknown.filter(r=>additions.has(r.id)).map(r=>r.name),[
    '老面鲜肉小包子','咖喱牛肉盖饭','马爷牛肉拌饭','波罗的海面包配巧克力黑慕斯',
    '万紫千红焖鸭','盐水牛腱子','懒龙','鱼香鸡蛋','醋椒羊肉','拍蒜尖椒羊肉丝','荷塘小炒'
  ]);
});
test('视频使用当前版本链接，无地址及不安全协议不生成入口',()=>{
  const r=data.recipes.find(x=>x.name==='黄金虾饼');
  assert.equal(model.recipeVideo(r),'https://www.bilibili.com/video/BV1NT421r7EK/');
  assert.equal(model.recipeVideo({...r,video:''}),'');
  assert.equal(model.recipeVideo({...r,video:'javascript:void(0)'}),'');
  const videos=data.recipes.map(model.recipeVideo).filter(x=>x.includes('/video/'));
  assert.ok(videos.length>=498);
  videos.forEach(url=>assert.match(url,/^https:\/\/www\.bilibili\.com\/video\/BV[a-zA-Z0-9]{10}\/$/));
  const versions=data.recipes.filter(x=>x.name==='辣椒炒肉');
  assert.equal(new Set(versions.map(model.recipeVideo)).size,2);
});
