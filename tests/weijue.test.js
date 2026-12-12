const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../app/src/main/assets/www/weijue-core.js');
const recipes=['红烧肉','清蒸鱼','炒白菜','凉拌藕片','鸡汤','冬瓜汤'].map((name,i)=>({
  name,id:i,category:i===2||i===3?'素':'荤',mainIngredients:[],ingredients:[{name:i===1?'鱼':'盐'}],steps:[['调味',i===2?'放香菜':'加盐']]
}));
const ref=r=>'builtin:'+r.id;
const pick=(old=[],refresh=false,avoid=[])=>model.meal(recipes,ref,avoid,old,refresh,()=>0);
test('recommendation retains two locks, avoids same name, and unlock does not reroll',()=>{
  const before=pick();
  before[0].locked=before[2].locked=true;
  const next=pick(before,true);
  assert.deepEqual(next.map(x=>x.key),['builtin:0','builtin:3','builtin:4']);
  next[0].locked=false;
  assert.equal(pick(next)[0].key,'builtin:0');
  assert.equal(pick(next,true)[0].key,'builtin:1');
  assert.equal(model.meal([recipes[0],{...recipes[0],id:8},recipes[1]],ref,[],before.map(x=>({...x,locked:false})),true,()=>0)[0].key,'builtin:1');
});
test('a changed preference invalidates a lock, missing courses stay empty',()=>{
  const old=pick();old[1].locked=true;
  const rows=pick(old,false,['香菜','肉','鱼']);
  assert.equal(rows[0],null);
  assert.equal(rows[1].key,'builtin:3');
  assert.equal(rows[1].locked,false);
  assert.equal(model.meal([],ref,[],rows)[2],null);
  for(const name of ['绿豆沙','冰淇淋','酸梅汤','炒饭','牛肉面'])assert.equal(model.course({name}),-1);
});
test('local recommendations require a matching visit and positive dish, preserve source and never widen the city',()=>{
  const dish={name:'烧麦',sentiment:'recommended',comment:'皮薄'};
  const visit={sentiment:'recommended',reviewedDishes:[{...dish,sentiment:'mixed'},dish]};
  const a={id:'a',city:'上海市',sentiment:'recommended',visits:[visit]};
  const rows=[{...a,sentiment:'unknown'},{...a,visits:[{...visit,sentiment:'mixed'}]},a];
  const first=model.localSpot(rows,'上海市',[]);
  assert.equal(first.shop,a);assert.equal(first.dish,dish);assert.equal(first.visit,visit);
  assert.equal(model.localSpot(rows,'上海市',['烧麦']),undefined);
  assert.equal(model.localSpot(rows,'北京市',[]),undefined);
  assert.equal(model.localSpot([...rows,{...a,id:'b'}],'上海市',[],first,true).key,'b');
});
test('continuous grouping preserves every record including duplicates and unclassified items',()=>{
  const items=Array.from({length:566},(_,i)=>({key:i%3?'上海':''}));
  const result=model.groups(items,x=>x.key);
  assert.equal(result.length,2);
  assert.equal(result.flatMap(x=>x[1]).length,566);
});
