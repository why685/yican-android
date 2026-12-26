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

test('verified Laofangu recipes have distinct sources and legacy references survive',()=>{
  const records=[...require('../docs/laofangu-review.json'),...[...require('../docs/weekly-20261215.json').entries,...require('../docs/weekly-20261227.json').entries].filter(x=>x.authorMid===419872064 && x.status==='reviewed')];
  const chef=recipes.filter(x=>x.source==='老饭骨');
  assert.equal(chef.length,records.length);
  for(const item of records){
    const r=chef.find(x=>x.id===(item.id??item.items[0].id));
    assert.equal(r.video,item.url);
    assert.equal(r.provenance.kind,'video-reviewed');
    assert.ok(r.steps.every(x=>Number.isInteger(x[3]) && x[3]>=0));
  }
  for(const id of [8,9,10])assert.equal(recipes.find(x=>x.id===id).source,'家常参考');
  const noodles=groups.find(g=>g.some(x=>x.id===9));
  const seafood=noodles.find(x=>x.video?.includes('BV1vf4y1175G'));
  assert.ok(seafood && seafood.id!==9);
  assert.equal(seafood.ingredients.find(x=>x.name==='熬好的酱油').amount,'十几克');
  assert.equal(seafood.steps[1][2],900);
});
