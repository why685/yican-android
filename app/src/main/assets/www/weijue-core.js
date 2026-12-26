(function(root){
  'use strict';
  const normalize=s=>String(s??'').trim().toLowerCase();
  const allowed=(parts,avoid)=>!avoid.some(term=>parts.some(value=>normalize(value).includes(normalize(term))));
  function course(recipe){
    const name=recipe.name.replace(/[（(【].*$/,'').trim();
    if(/(?:酸梅汤|绿豆沙|冰淇淋|糕|腊八蒜|三不沾|菜蟒|粽子?|包|花卷|凉皮|拉条子|锅巴|蒸饺|馍|炒牛河|玉米汁|香蕉|薯片|馒头片|驴打滚|辣片|菜团子|油条|酱咸菜|咸菜)$/.test(name))return -1;
    if(/(?:汤|羹|汤煲|汤品)$/.test(name)&&!/^(?:高汤|清汤|浓汤|糖水)$/.test(name))return 2;
    if(/(?:酱|酱汁|蘸料|高汤|汤底|卤水|油|粉料|面团|饭|面|粥|饼|馒头|包子|饺子|米粉|面条|面包|蛋糕|馄饨|汤圆|饮品|奶茶)$/.test(name))return -1;
    if(/(?:肉段|鸡架|牛腩|鸭舌|羊蝎子|叉烧肉|筋头巴脑|生蚝|花甲粉丝煲)$/.test(name))return 0;
    if(/(?:土豆丝|土豆片|老奶洋芋|白菜片|娃娃菜|冬瓜|土豆泥|海带|菜花|辣白菜|萝卜块|萝卜泡菜|地三鲜)$/.test(name))return 1;
    return recipe.category==='素'?1:0;
  }
  function choose(items,prior,refresh,random){
    const kept=items.find(item=>item.key===prior);
    if(kept&&(!refresh||items.length===1))return kept;
    const alternatives=items.filter(x=>x.key!==prior);
    const different=alternatives.filter(x=>!kept?.recipe||kept.recipe.name!==x.recipe.name);
    const pool=different.length?different:alternatives;
    return pool[Math.floor(random()*pool.length)];
  }
  function meal(recipes,ref,avoid,previous=[],refresh=false,random=Math.random){
    const pools=[[],[],[]];
    for(const r of recipes){
      const group=course(r);
      if(group<0||!allowed([r.name,...r.mainIngredients,...r.ingredients.flatMap(x=>[x.name,x.note]),...r.steps.map(s=>s[1])],avoid))continue;
      pools[group].push({key:ref(r),recipe:r});
    }
    return pools.map((items,i)=>{
      const old=previous[i];
      const pick=choose(items,old?.key,refresh&&!old?.locked,random);
      return pick?{...pick,locked:!!old?.locked&&old.key===pick.key}:null;
    });
  }
  function localSpot(shops,city,avoid,previous,refresh=false,random=Math.random){
    const pool=[];
    for(const r of shops){
      if(r.city!==city||r.sentiment!=='recommended')continue;
      for(const visit of r.visits){
        if(visit.sentiment!=='recommended')continue;
        const dish=visit.reviewedDishes?.find(d=>d.sentiment==='recommended'&&d.comment&&allowed([d.name,d.comment],avoid));
        if(dish){pool.push({key:r.id,shop:r,visit,dish});break;}
      }
    }
    return choose(pool,previous?.key,refresh,random);
  }
  function groups(items,label){
    const map=new Map();
    for(const x of items){
      const key=label(x)||'其他';
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(x);
    }
    return Array.from(map);
  }

  // Only explicit aliases: matching ingredients or partial names do not imply the same dish.
  const aliases=new Map(Object.entries({
    '干贝海鲜葱油拌面':'葱油拌面','不腻红烧肉':'红烧肉','西红柿炒鸡蛋':'番茄炒蛋','番茄炒鸡蛋':'番茄炒蛋',
    '北方版鱼香肉丝':'鱼香肉丝','青蒜回锅肉':'回锅肉','东北地三鲜':'地三鲜',
    '新疆大盘鸡':'大盘鸡','大盘鸡（不炒糖色）':'大盘鸡','东北老式溜肉段':'东北溜肉段'
  }));
  const dishKey=r=>{const n=r.name.normalize('NFKC').replace(/\s+/g,'').replace(/\(/g,'（').replace(/\)/g,'）');return aliases.get(n)||n};
  // Exact names only. See docs/recipe-comparison.md for references and exceptions.
  const regions={
    '川菜':['水煮牛肉','水煮肉片','家庭版口水鸡','鱼香茄子','蚂蚁上树','麻婆豆腐','四川回锅肉','鱼香肉丝','夫妻肺片','开水白菜','鸡豆花','回锅肉'],
    '鲁菜':['爆炒腰花','九转大肠','葱烧海参','糖醋里脊','滑炒里脊丝'],
    '苏菜':['清炖狮子头','红烧狮子头','松鼠鳜鱼','大煮干丝','无锡酱排骨','金陵盐水鸭','水晶肴肉'],
    '粤菜':['豉汁排骨','家庭版蜜汁叉烧肉','白切鸡','客家酿豆腐','客家手撕盐焗鸡','潮汕卤鹅'],
    '湘菜':['剁椒鱼头','毛氏红烧肉','腊味合蒸'],'闽菜':['佛跳墙','海蛎煎'],
    '浙菜':['西湖醋鱼','龙井虾仁'],'新疆菜':['新疆大盘鸡'],
    '黔菜':['贵州酸汤火锅'],'陕菜':['陕西凉皮辣椒油'],'东北菜':['锅包肉','手擀面配东北鸡蛋酱']
  };
  const regionByName=new Map(Object.entries(regions).flatMap(([region,names])=>names.map(name=>[name,region])));
  function cuisine(r){
    if(r.cuisineEdited)return r.cuisine||'';
    if(r.cuisine)return r.cuisine;
    if(r.custom||r.override)return '';
    if(r.name.startsWith('东北')||r.name==='老式东北烧茄子')return '东北菜';
    return regionByName.get(r.name)||'';
  }
  function bookEntries(recipe,index=root.WJ_COOKBOOK){
    if(recipe.custom || !index || !Object.hasOwnProperty.call(index,recipe.name))return [];
    return index[recipe.name];
  }
  function inCuisine(recipe,filter,index){
    if(filter==='all')return true;
    if(filter.startsWith('book:')){
      return bookEntries(recipe,index).some(row=>row.region===filter.slice(5));
    }
    return filter===(cuisine(recipe)||'unknown');
  }
  const canonicalCuisine=name=>name==='陕菜'?'陕西菜':name;
  function cuisineTags(recipe,index){
    if(recipe.cuisineEdited)return [canonicalCuisine(recipe.cuisine)||'未确定'];
    const tags=new Set(bookEntries(recipe,index).map(x=>canonicalCuisine(x.region)));
    const own=cuisine(recipe);
    if(own)tags.add(canonicalCuisine(own));
    return tags.size?[...tags]:['未确定'];
  }
  function matchesTags(recipe,selected,index){
    return !selected.length || cuisineTags(recipe,index).some(n=>selected.includes(n));
  }
  // Count visible cards, including a dish just once even when several versions match.
  function cuisineOptions(all,visible,usage={},index){
    const counts=new Map();
    for(const r of all)for(const name of cuisineTags(r,index)){
      if(!counts.has(name))counts.set(name,new Set());
    }
    for(const r of visible)for(const name of cuisineTags(r,index))counts.get(name).add(dishKey(r));
    return [...counts].map(([name,keys])=>({value:name,label:name,count:keys.size})).sort((a,b)=>
      Number(a.value==='未确定')-Number(b.value==='未确定') ||
      (Number(usage[b.value])||0)-(Number(usage[a.value])||0) ||
      b.count-a.count || a.label.localeCompare(b.label,'zh-CN'));
  }
  function dishes(rows){
    const map=new Map();
    for(const r of rows){
      const k=dishKey(r);
      if(!map.has(k))map.set(k,[]);
      map.get(k).push(r);
    }
    return [...map.values()];
  }
  const api={meal,course,localSpot,groups,dishes,dishKey,cuisine,bookEntries,inCuisine,cuisineTags,matchesTags,cuisineOptions,canonicalCuisine};
  if(typeof module!=='undefined')module.exports=api;
  else root.WeijueCore=api;
})(globalThis);
