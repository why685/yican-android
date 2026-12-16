'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../app/src/main/assets/www/weijue-core.js');
const {loadBuiltins} = require('../tools/check-weekly-content.cjs');

test('当前配方与书籍的同义菜系合为一项，保留异地收录',()=>{
  const book = {'陕西凉皮辣椒油':[{region:'陕西菜'},{region:'川菜'}]};
  const recipe = {name:'陕西凉皮辣椒油'};
  assert.deepEqual(core.cuisineTags(recipe,book),['陕西菜','川菜']);
  assert.deepEqual(core.cuisineTags({...recipe,custom:true},book),['未确定']);
  assert.deepEqual(core.cuisineTags({...recipe,custom:true,cuisine:'陕菜'},book),['陕西菜']);
});

test('多选取并集，同菜多种做法、跨菜系收录均只计一张卡片',()=>{
  const recipes = [{name:'鱼香肉丝'},{name:'北方版鱼香肉丝',cuisine:'川菜'},{name:'剁椒鱼头'},{name:'白切鸡'}];
  const book = {'鱼香肉丝':[{region:'湘菜'}]};
  const results = tags=>core.dishes(recipes.filter(r=>core.matchesTags(r,tags,book))).length;
  assert.equal(results([]),3);
  assert.equal(results(['川菜']),1);
  assert.equal(results(['湘菜']),2);
  assert.equal(results(['湘菜','川菜']),2);
  assert.equal(results(['未确定']),0);
});

test('菜系数量跟随其他筛选，常用优先，未确定始终排末尾',()=>{
  const recipes = [{name:'白切鸡'},{name:'豉汁排骨'},{name:'剁椒鱼头'},{name:'水煮肉片'},{name:'家常汤'}];
  const opts = core.cuisineOptions(recipes,recipes.filter(r=>r.name!=='水煮肉片'),{'湘菜':2,'未确定':7});
  assert.deepEqual(opts.map(x=>[x.label,x.count]),[['湘菜',1],['粤菜',2],['川菜',0],['未确定',1]]);
});

test('完整内置菜谱的每项显示数与实际命中卡片数一致',()=>{
  const {recipes}=loadBuiltins();
  const context={window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app/src/main/assets/www/cookbook-index.js'),'utf8'),context);
  const index=context.window.WJ_COOKBOOK;
  assert.ok(Object.keys(index).length>0);
  const opts=core.cuisineOptions(recipes,recipes,{},index);
  assert.ok(opts.some(o=>o.value==='陕西菜'));
  assert.ok(!opts.some(o=>o.value==='陕菜'));
  for(const {value,count} of opts){
    const hits=recipes.filter(r=>core.matchesTags(r,[value],index));
    assert.equal(count,core.dishes(hits).length,value);
  }
});
