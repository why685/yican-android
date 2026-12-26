const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Core=require('../app/src/main/assets/www/app-core.js');
const W=require('../app/src/main/assets/www/weijue-core.js');
const {recipes,restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();
test('packaged visits have offline WebP covers and source captions',()=>{
  for(const r of restaurants)for(const v of r.visits){
    assert.match(v.bvid,/^BV[a-zA-Z0-9]{10}$/);
    assert.ok(v.title.trim());
    const data=fs.readFileSync('app/src/main/assets/www/covers/'+v.bvid+'.webp');
    assert.equal(data.toString('ascii',8,12),'WEBP');
  }
});
test('custom cuisine survives personal and built-in edits and replaces automatic tags',()=>{
  const raw={...recipes[0],cuisine:'家乡风味',cuisineEdited:true};
  const index={[raw.name]:[{region:'苏菜'}]};
  for(const r of [Core.normalizeRecipeOverride(raw),Core.normalizeImportedRecipe(raw,0,true)]){
    assert.deepEqual(W.cuisineTags(r,index),['家乡风味']);
    assert.equal(W.cuisineOptions([r],[r],{},index)[0].count,1);
    assert.deepEqual(W.cuisineTags({...r,cuisine:''},index),['未确定']);
  }
});

test('backup retains manually assigned cuisine for both recipe types',()=>{
  const base={...recipes[0],cuisine:'融合菜',cuisineEdited:true};
  const copy=Core.normalizeImportedRecipe({...base,id:700001},0,true);
  const override=Core.normalizeRecipeOverride(base);
  const backup=Core.createBackup([copy],[],[],undefined,'1.13.1',[override]);
  const restored=Core.mergeBackup({customRecipes:[],recipeOverrides:[],favorites:[],recent:[]},JSON.parse(JSON.stringify(backup)),new Set(['builtin:'+base.id]));
  assert.equal(restored.customRecipes[0].cuisine,'融合菜');
  assert.equal(restored.recipeOverrides[0].cuisineEdited,true);
  assert.equal(restored.recipeOverrides[0].cuisine,'融合菜');
});

const Dining=require('../app/src/main/assets/www/restaurant-core.js');
test('shop orders keep missing dates and coordinates last without mutating the store',()=>{
  const rows=[{id:1},{id:2,km:4,publishedAt:'2024-03-01',sentiment:'recommended'},{id:3,km:0,publishedAt:'2025-01-01'}];
  const sorted=mode=>Dining.orderVisits(rows,mode,r=>r.km,r=>r).map(r=>r.id);
  assert.deepEqual(sorted('recent'),[3,2,1]);
  assert.deepEqual(sorted('distance'),[3,2,1]);
  assert.deepEqual(sorted('best'),[2,1,3]);
  assert.deepEqual(sorted('city'),[1,2,3]);
});
test('visit captions only remove leading channel text',()=>{
  assert.equal(Dining.caption('特厨探店｜天津'), '天津');
  assert.equal(Dining.caption('北京特厨探店'), '北京特厨探店');
  assert.equal(Dining.caption('特厨探店'), '特厨探店');
  for(const r of restaurants)for(const v of r.visits)assert.match(Dining.sourceUrl(v.url),/^https:/);
});
test('changing trip status keeps favorite and note',()=>{
  for(const status of ['want','visited','']){
    const data={favorite:true,status,note:'午市'};
    assert.deepEqual(Dining.normalizeStore({personal:{'custom:1':data}}).personal['custom:1'],data);
  }
});
