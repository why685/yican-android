(function(root){
  'use strict';
  const normalize=s=>String(s??'').trim().toLowerCase();
  const allowed=(parts,avoid)=>!avoid.some(term=>parts.some(value=>normalize(value).includes(normalize(term))));
  function course(recipe){
    const name=recipe.name.replace(/[（(【].*$/,'').trim();
    if(/(?:懒龙|慕斯|酸梅汤|绿豆沙|冰淇淋|糕|腊八蒜|三不沾|菜蟒|粽子?|包|花卷|凉皮|拉条子|锅巴|蒸饺|馍|炒牛河|玉米汁|香蕉|薯片|馒头片|驴打滚|辣片|菜团子|油条|酱咸菜|咸菜)$/.test(name))return -1;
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
    '乾隆白菜（青芥版）':'乾隆白菜','干贝海鲜葱油拌面':'葱油拌面','不腻红烧肉':'红烧肉','西红柿炒鸡蛋':'番茄炒蛋','番茄炒鸡蛋':'番茄炒蛋',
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
  // Stable ID + title restricts each decision to the reviewed versions.
  function versionLookup(rows){
    const byId=new Map();
    for(const [name,value,...ids] of rows)for(const id of ids)byId.set(id,{name,value});
    return recipe=>{
      if(recipe.custom||recipe.override)return;
      const row=byId.get(recipe.id);
      return row?.name===recipe.name?row?.value:undefined;
    };
  }
  const regionalStyle=versionLookup([
    ['葱油拌面','上海菜',9,4739118331,5380187912],
    ['葱烧大排','上海菜',4069615114],
    ['干贝海鲜葱油拌面','上海菜',7979730609],
    ['皮蛋肉丸','湘菜',1008],
    ['剁椒蒸鸡','湘菜',1077],
    ['辣椒炒肉汤泡饭','湘菜',1081],
    ['剁椒炒鸡蛋','湘菜',1126],
    ['皮蛋擂椒茄子拌面','湘菜',2319421579],
    ['农家一碗香（省油版）','湘菜',3103917407],
    ['辣椒炒肉','湘菜',4320916104,4976021688],
    ['擂辣椒烧排骨','湘菜',4662368105],
    ['土匪猪肝','湘菜',4927188505],
    ['辣椒炒肉粉','湘菜',6007363138],
    ['芝士菠萝咕佬肉','粤菜',1022],
    ['龙腾盛世麒麟鱼','粤菜',1069],
    ['煲仔饭','粤菜',2087941552],
    ['港式萝卜牛肉煲','粤菜',2186852472],
    ['白灼菜心','粤菜',2948321827],
    ['皮蛋瘦肉粥','粤菜',3595218800],
    ['干蒸排骨','粤菜',3785893279,5450955868],
    ['XO酱','粤菜',5125008747],
    ['菠萝炒排骨','粤菜',5451847522],
    ['避风塘大虾','粤菜',5454313594],
    ['干炒牛河','粤菜',6060646846],
    ['清汤牛腩','粤菜',6224270821],
    ['胡椒猪肚鸡','粤菜',4430409565],
    ['海鲜砂锅粥','潮州菜',2631227108],
    ['烧椒猪肝','川菜',1046],
    ['鱼香土豆泥','川菜',1048],
    ['炝炒莲花白','川菜',1070],
    ['椒麻腰花','川菜',1092],
    ['麻辣香锅','川菜',1107],
    ['怪味花生豆','川菜',2111356801],
    ['青蒜回锅肉','川菜',2299366963],
    ['宫保虾球','川菜',2326069246],
    ['老妈蹄花','川菜',2773028873],
    ['冷吃牛肉','川菜',3013181536],
    ['泡椒牛肉','川菜',3767624519],
    ['酸辣鸡丝凉面（无芝麻酱）','川菜',4153694015],
    ['泡椒凤爪','川菜',4694168485],
    ['沸腾水煮鱼','川菜',5177472749],
    ['锅巴土豆','川菜',5390456229],
    ['鱼香杏鲍菇','川菜',5944678595],
    ['家庭版钵钵鸡','川菜',5946606119],
    ['鱼香鸡蛋','川菜',6041629610],
    ['麻辣小龙虾','川菜',1088],
    ['酸汤肥牛','川菜',1117,2571515336],
    ['干拌麻辣烫','川菜',2363353336],
    ['大虾炒白菜','鲁菜',1051,5928069681],
    ['葱烧豆腐','鲁菜',1055,4572892710],
    ['芫爆蜇头','鲁菜',1057],
    ['风味茄子','鲁菜',1066,3481715802],
    ['家庭版临沂炒鸡','鲁菜',2261326056],
    ['把子肉配虎皮鸡蛋','鲁菜',3674133670],
    ['黄瓜拌油条','鲁菜',4164656560],
    ['老厨白菜','鲁菜',5539300891],
    ['水炒鲜贝鸡蛋','鲁菜',7134855845],
    ['老醋蛰头','鲁菜',4666832114],
    ['洋芋擦擦','陕西菜',1060],
    ['洗面凉皮','陕西菜',2183639378],
    ['家庭版手扯油泼面','陕西菜',3049736428],
    ['免洗凉皮','陕西菜',3111992990],
    ['家庭版肉夹馍','陕西菜',5472335951],
    ['葱爆羊肉（李总版）','北京菜',1085],
    ['驴打滚','北京菜',4598902910],
    ['香辣羊蝎子','北京菜',4984086602],
    ['古法酸梅汤','北京菜',5557705199],
    ['醋溜木须','北京菜',1128],
    ['菜蟒','豫菜',1091],
    ['八宝葫芦鸭&扒肉条','豫菜',1106],
    ['鸡蛋灌饼','豫菜',2280696502],
    ['红焖羊肉与羊肉锅','豫菜',3541249034],
    ['羊肉烩面','豫菜',3866036157],
    ['塌菜馍','豫菜',4256945018],
    ['孜然羊肉','新疆菜',1041],
    ['辣皮子拌面','新疆菜',1111],
    ['过油肉拌面','新疆菜',3991434336],
    ['手工拉条子（附炒制方法）','新疆菜',4115713302],
    ['大盘鸡（不炒糖色）','新疆菜',5034680223],
    ['辣皮子炖牛排骨','新疆菜',2982196707],
    ['手工扯面','新疆菜',5869062845],
    ['尖椒干豆腐','东北菜',1112,3430895739],
    ['蒸咸菜','东北菜',2044038206],
    ['锅包大虾','东北菜',2124622359],
    ['猪肉白菜炖粉条','东北菜',2241270241,4563455324],
    ['大碗豆腐','东北菜',2318128124,5217055745],
    ['生炒甜辣鸡架','东北菜',2420780736],
    ['酱趴茄子','东北菜',2877898337],
    ['辣炖地三鲜','东北菜',2969813623],
    ['糖醋凉拌鸡架','东北菜',3366485129],
    ['地锅鸡','东北菜',3372364941],
    ['茄子土豆酱','东北菜',3435926512],
    ['榛蘑小鸡炖粉条','东北菜',3477468612],
    ['土豆炖豆角','东北菜',3734358886],
    ['油焖双合','东北菜',3804433907],
    ['五花肉炖豆角','东北菜',3937117934],
    ['爽口大拌菜','东北菜',4158638954],
    ['烤冷面','东北菜',4209685437],
    ['酸菜猪油渣大蒸饺','东北菜',4371992238],
    ['油焖双盒','东北菜',4500908175],
    ['熏肉大饼','东北菜',4939385420],
    ['酱大骨','东北菜',6253305372],
    ['锅包牛肉','东北菜',10676570006],
    ['老奶洋芋','滇菜',2519728845],
    ['面筋塞肉','苏菜',2790635625],
    ['蒜爆鱼','苏菜',3045483864],
    ['东河肉饼','浙菜',3199620259],
    ['莲藕大骨汤','鄂菜',4689540863],
    ['福鼎肉片','闽菜',4789627728],
    ['盐曲爆汁鸡胸肉','日本菜',2874883915],
    ['一夜渍小黄瓜','日本菜',3573336992],
    ['便利店风味关东煮','日本菜',3650758731],
    ['温泉蛋肥牛饭','日本菜',4491639562],
    ['寿喜烧','日本菜',5932137290],
    ['自制牛排','西餐',3003181672],
    ['番茄肉酱意面','西餐',6124892805],
    ['朝鲜族牛肉汤饭与苏子酱','朝鲜族菜',4141591348],
    ['朝鲜族风味辣萝卜块','朝鲜族菜',5766332560],
    ['辣炖排骨','韩式',3730554090],
    ['土豆脊骨汤','韩式',4122816809],
    ['辣白菜嫩豆腐汤','韩式',5517826018],
    ['辣炖鸡','韩式',5879986891],
    ['韩式炸酱面','韩式',6007118921],
    ['春川鸡排','韩式',6245668549],
    ['海鲜泡菜饼','韩式',6248980439],
    ['火辣猪蹄年糕','韩式',2222453085],
    ['豆角焖面','山西菜',2351150513,2445841427],
  ]);
  // Related dishes are filter references only, never identical book entries.
  const relatedRegions=versionLookup([
    ['腐乳红烧肉',["淮扬菜"],1021],
    ['咸蛋黄茄子',["湘菜"],1024],
    ['隋式酱牛肉',["北京菜"],1031],
    ['红烧带鱼',["北京菜"],1043],
    ['番茄炖牛腩',["鄂菜"],1044],
    ['土豆炖牛肉',["东北菜"],7],
    ['三不沾',["鲁菜","北京菜"],1080],
    ['酸辣鸡蛋汤',["川菜"],1093],
    ['冬瓜薏米老鸭汤',["粤菜"],1101],
    ['板栗扒白菜',["天津菜"],1119],
    ['水晶皮冻',["东北菜"],2081683180,5613009046],
    ['豆角丝炒肉',["天津菜"],2138094761],
    ['醋溜白菜片',["东北菜","天津菜"],2157997164],
    ['拉丝脆皮大肠',["粤菜"],2553323377],
    ['发面千层饼',["山西菜","豫菜"],2975967936],
    ['北方版鱼香肉丝',["川菜"],3013785400],
    ['可乐三杯鸡',["赣菜"],3053432797],
    ['脆皮糖油饼',["淮扬菜"],3432061876],
    ['糖醋排骨（不炒糖色）',["上海菜","浙菜"],3443195834],
    ['炸油条',["山西菜","北京菜"],3580572533],
    ['牛肉水煎包',["豫菜"],3996738597],
    ['花生酱黄焖鸡',["鲁菜"],4223633562],
    ['蒸花卷',["山西菜"],4790513578],
    ['绉纱馄饨',["湘菜"],5210851333],
    ['老式豆腐脑',["北京菜","鲁菜"],5216745097],
    ['不腻红烧肉',["淮扬菜","苏菜"],6277221605],
    ['猪蹄冻',["粤菜"],5249293831],
  ]);
  function cuisine(r){
    if(r.cuisineEdited)return r.cuisine||'';
    if(r.cuisine)return r.cuisine;
    if(r.custom||r.override)return '';
    if(r.name.startsWith('东北')||r.name==='老式东北烧茄子')return '东北菜';
    return regionByName.get(r.name)||regionalStyle(r)||'';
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
    if(!tags.size)for(const label of relatedRegions(recipe)||[])tags.add(label);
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
  function recipeVideo(recipe){
    const url=recipe.video||'';
    return /^https:\/\//i.test(url)?url:'';
  }
  const api={recipeVideo,meal,course,localSpot,groups,dishes,dishKey,cuisine,bookEntries,inCuisine,cuisineTags,matchesTags,cuisineOptions,canonicalCuisine};
  if(typeof module!=='undefined')module.exports=api;
  else root.WeijueCore=api;
})(globalThis);
