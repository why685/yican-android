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
