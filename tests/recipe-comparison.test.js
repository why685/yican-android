const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../app/src/main/assets/www/weijue-core.js');
const core=require('../app/src/main/assets/www/app-core.js');
const {recipes}=require('../tools/check-weekly-content.cjs').loadBuiltins();
const groups=model.dishes(recipes);
test('recipe grouping preserves references and original versions',()=>{
  assert.equal(groups.flat().length,recipes.length);
  assert.equal(new Set(groups.flat().map(core.recipeRef)).size,recipes.length);
  const versions=groups.find(g=>g.some(x=>x.name==='红烧肉'));
  assert.ok(versions.some(x=>x.source==='老饭骨' && x.video.includes('BV1XCUPzuEmN')));
  assert.ok(versions.some(x=>x.source==='村驴'));
  assert.ok(versions.every(r=>!r.name.includes('鲍鱼')));
  assert.ok(groups.some(g=>g.filter(x=>x.name==='葱油拌面').length>=2));
  assert.equal(model.dishes([{name:'土豆丝'},{name:' 土豆 丝'},{name:'酸辣土豆丝'}]).length,2);
});
test('cuisine is per version, with an explicit unknown fallback',()=>{
  const versions=groups.find(g=>g.some(x=>x.name==='鱼香肉丝'));
  assert.ok(versions.some(x=>model.cuisine(x)==='川菜'));
  assert.equal(model.cuisine(versions.find(x=>x.name==='北方版鱼香肉丝')),'');
  assert.equal(model.cuisine({name:'红烧肉'}),'');
  assert.equal(model.cuisine({name:'九转大肠'}),'鲁菜');
  assert.equal(model.cuisine({name:'九转大肠',custom:true}),'');
  assert.equal(model.cuisine({name:'九转大肠',override:true,cuisine:'家常菜'}),'家常菜');
});
test('selected author stays first after filtering and merging',()=>{
  const hits=core.searchRecipesByKeyword(recipes,'老饭骨 红烧肉').map(x=>x.recipe);
  assert.equal(model.dishes(hits)[0][0].source,'老饭骨');
});
