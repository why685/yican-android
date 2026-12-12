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
  const api={meal,course,localSpot,groups};
  if(typeof module!=='undefined')module.exports=api;
  else root.WeijueCore=api;
})(globalThis);
