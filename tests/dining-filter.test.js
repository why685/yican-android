const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('../app/src/main/assets/www/restaurant-core.js');
const {restaurants}=require('../tools/check-weekly-content.cjs').loadBuiltins();

test('餐厅分类覆盖所有门店，不显示冗余标签',()=>{
  const labels=D.cuisineOptions(restaurants);
  assert.ok(labels.length<=23);
  const covered=new Set(labels.flatMap(cuisine=>D.filterRestaurants(restaurants,{cuisine})));
  assert.equal(covered.size,restaurants.length);
  assert.deepEqual(D.cuisineOptions([{cuisine:'北京菜/烤鸭'},{cuisine:'北京菜烤鸭'}]),['京津菜']);
  assert.deepEqual(D.cuisineTags('我的私房配方'),['其他']);
});
test('同店按地方或类型筛选，保留原文搜索',()=>{
  const items=[{...restaurants[0],cuisine:'北京涮肉'}];
  for(const filters of [{cuisine:'京津菜'},{cuisine:'火锅'},{query:'北京涮肉'},{query:'京津菜'}])
    assert.deepEqual(D.filterRestaurants(items,filters),items);
  assert.deepEqual(D.filterRestaurants(items,{cuisine:'粤菜'}),[]);
});
