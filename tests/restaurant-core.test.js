const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../app/src/main/assets/www/restaurant-core.js'),Core=require('../app/src/main/assets/www/app-core.js');
const make=(id,patch={})=>D.normalizeRestaurant({id:'custom:'+id,name:'同名餐厅',city:'广州市',province:'广东省',address:'测试街1号',addressVerified:true,cuisine:'粤菜',price:80,sentiment:'recommended',latitude:23.12,longitude:113.26,coordinateSystem:'GCJ02',...patch});
test('unknown price and unconfirmed coordinates remain unknown',()=>{
 const r=make('unknown',{price:'',latitude:'',longitude:'',sentiment:'invented',apiKey:'never-export'});
 assert.equal(r.price,null);assert.equal(r.latitude,null);assert.equal(r.sentiment,'unknown');assert.equal(r.apiKey,undefined);
 assert.equal(make('wrong',{coordinateSystem:'BD09'}).latitude,null);
 assert.equal(D.normalizeRestaurant({id:'invalid',name:'x'}),null);
});
test('default list includes every opinion without requiring a confirmed branch',()=>{
 const records=[make('yes'),make('pending',{addressVerified:false}),make('mixed',{sentiment:'mixed'}),make('no',{sentiment:'not_recommended'})];
 assert.equal(D.filterRestaurants(records).length,4);
 assert.deepEqual(D.filterRestaurants(records,{sentiment:'recommended'}).map(r=>r.id).sort(),['custom:pending','custom:yes']);
 assert.equal(D.filterRestaurants(records,{sentiment:'all'}).length,4);
});
test('keyword, region and budget constraints are intersected; unknown prices are not cheap',()=>{
 const records=[make('yes',{dishes:['烧鹅']}),make('unknown',{price:null,dishes:['烧鹅']}),make('city',{city:'北京市',dishes:['烧鹅']})];
 assert.deepEqual(D.filterRestaurants(records,{query:'餐厅 烧鹅',city:'广州市',budget:'100'}).map(r=>r.id),['custom:yes']);
 assert.equal(D.filterRestaurants(records,{query:'不存在'}).length,0);
});
test('nearby needs compatible coordinates and does not silently expand radius',()=>{
 const here={latitude:23.12,longitude:113.26,coordinateSystem:'GCJ02'};
 const records=[make('near'),make('far',{latitude:39.9,longitude:116.4}),make('missing',{latitude:null})];
 assert.equal(D.filterRestaurants(records,{nearby:true},null).length,0);
 assert.deepEqual(D.filterRestaurants(records,{nearby:true},here).map(r=>r.id),['custom:near']);
 assert.equal(D.distanceKm(here,records[0]),0);
});
test('help me choose returns at most three distinct recommended matches and no invented fallback',()=>{
 const records=[make('one'),make('two'),make('three'),make('four'),make('bad',{sentiment:'not_recommended'})];
 const picked=D.chooseRestaurants(records,{city:'广州市'},null,{},()=>0);
 assert.equal(picked.length,3);assert.equal(new Set(picked.map(r=>r.id)).size,3);
 assert.deepEqual(D.chooseRestaurants(records,{city:'不存在'}),[]);
});
test('backup merges same branch and maps personal refs without merging different branches',()=>{
 const current={restaurants:[make('old')],personal:{'custom:old':{favorite:false,status:'visited',note:'我的备注'}}};
 const incoming={restaurants:[make('same'),make('other',{branch:'二店',address:'测试街2号'})],personal:{'custom:same':{favorite:true,status:'want',note:'另一台备注'}}};
 const merged=D.mergeStores(current,incoming);
 assert.equal(merged.restaurants.length,2);assert.deepEqual(merged.personal['custom:old'],{favorite:true,status:'visited',note:'我的备注'});
 assert.equal(merged.personal['custom:same'],undefined);
 const unknown=D.mergeStores({restaurants:[make('a',{address:'',branch:''})]},{restaurants:[make('b',{address:'',branch:''})]});
 assert.equal(unknown.restaurants.length,2);
});
test('format1 backup roundtrip preserves dining but never AI config or credential fields',()=>{
 const dining={restaurants:[make('one')],personal:{'custom:one':{favorite:true,note:'保留'}},apiKey:'do-not-copy',aiConfig:{key:'secret'}};
 const backup=Core.createBackup([],[],[],undefined,'1.10.0',[],[],dining);
 assert.equal(backup.formatVersion,1);assert.doesNotMatch(JSON.stringify(backup),/do-not-copy|secret|aiConfig/);
 const restored=Core.mergeBackup({},JSON.parse(JSON.stringify(backup)),new Set());
 assert.equal(restored.dining.restaurants[0].id,'custom:one');assert.equal(restored.dining.personal['custom:one'].note,'保留');
 const legacy=Core.createBackup([],[],[]);
 assert.equal(Core.mergeBackup({dining:restored.dining},legacy,new Set()).dining.restaurants.length,1);
});
test('built-in overrides preserve references and personal fields without modifying original',()=>{
 const original=make('x',{id:'suipo:BV1234567890:main'}),changed={...original,name:'本机店名'};
 const store={overrides:[changed],personal:{[original.id]:{favorite:true}}};
 assert.equal(D.records([original],store)[0].name,'本机店名');assert.equal(original.name,'同名餐厅');
 assert.equal(D.records([original],{...store,overrides:[]})[0].id,original.id);
});
test('damaged data, untrusted URLs and out of range coordinates cannot become valid map entries',()=>{
 assert.deepEqual(D.normalizeStore(null),{restaurants:[],overrides:[],personal:{}});
 assert.equal(D.sourceUrl('javascript:alert(1)'), '');
 assert.equal(D.sourceUrl('https://bilibili.com.evil.example/video/test'),'');
 assert.equal(make('out',{latitude:1000}).latitude,null);
 assert.equal(D.normalizeDraft({sourceText:'x'.repeat(40000)}).sourceText.length,30000);
});

test('one damaged source cannot erase otherwise valid restaurants and personal data',()=>{
 const store=D.normalizeStore({restaurants:[make('one',{visits:[null,false,{url:'https://www.bilibili.com/video/BV1Uthv6fEKw/',summary:'真实资料'}]}),make('two')],personal:{'custom:one':{favorite:true,note:'保留'}}});
 assert.equal(store.restaurants.length,2);assert.equal(store.restaurants[0].visits.length,1);assert.equal(store.personal['custom:one'].note,'保留');
 assert.equal(make('bool',{price:true,latitude:true,longitude:true}).price,null);assert.equal(make('bool',{latitude:true}).latitude,null);
});
test('merging separate videos retains independent reviews even through remapped overrides',()=>{
 const one={url:'https://www.bilibili.com/video/BV1Uthv6fEKw/',summary:'第一条'},two={url:'https://www.bilibili.com/video/BV1dehw61EwH/',summary:'第二条'};
 const a=make('a',{poiId:'same-poi',visits:[one]}),b=make('b',{poiId:'same-poi',visits:[two]});
 const merged=D.mergeStores({restaurants:[a]},{restaurants:[b],overrides:[{...b,name:'本机更正'}]});
 const displayed=D.records([],merged)[0];assert.equal(displayed.id,a.id);assert.equal(displayed.name,'本机更正');assert.equal(displayed.visits.length,2);
 const removedSource=D.mergeStores({restaurants:[a],overrides:[{...a,visits:[]}]},{restaurants:[b]});
 assert.deepEqual(D.records([],removedSource)[0].visits.map(v=>v.url),[two.url]);
});
test('draft roundtrip is scoped by restaurant and strips credentials',()=>{
 const store=D.normalizeStore({drafts:{'custom:one':{name:'第一家',editingId:'custom:one',sourceText:'原始资料',apiKey:'private'},new:{name:'第二家'}}});
 const backup=Core.createBackup([],[],[],undefined,'1.10.0',[],[],store);
 const restored=Core.mergeBackup({},backup,new Set()).dining;
 assert.equal(restored.drafts['custom:one'].name,'第一家');assert.equal(restored.drafts.new.name,'第二家');assert.doesNotMatch(JSON.stringify(backup),/private/);
});
test('text limits never create a half emoji',()=>{
 const name='菜'.repeat(119)+'🍜';const normalized=make('unicode',{name});
 assert.equal(normalized.name,name);assert.equal(normalized.name.codePointAt(119),0x1f35c);
});

test('evidence provider never treats a video link as the full video content',async()=>{
 const payload={sourceUrl:'https://www.bilibili.com/video/BV1Uthv6fEKw/',sharedText:'https://www.bilibili.com/video/BV1Uthv6fEKw/'};
 assert.equal((await D.collectEvidence(payload)).status,'needs_material');
 const text='这里是可核对的探店字幕，包括店名菜品以及明确的评价依据。';
 const supplied=await D.collectEvidence({...payload,ocrText:text},{fetchTranscript(){throw Error('Should not call when materials exist');}});
 assert.equal(supplied.status,'ready');assert.equal(supplied.origin,'provided');
 const transcript=await D.collectEvidence(payload,{async fetchTranscript(){return {text,language:'zh'};}});
 assert.equal(transcript.origin,'transcript');
 const failed=await D.collectEvidence(payload,{async fetchTranscript(){throw Error('unavailable');}});
 assert.equal(failed.status,'unavailable');assert.ok(failed.text.includes('bilibili.com'));
});

test('review evidence hashes, quoted text and total bills survive backup normalization',()=>{
 const url='https://www.bilibili.com/video/BV1Uthv6fEKw/';
 const r=make('proof',{price:null,visits:[{url,totalCost:227,evidence:[{path:'evidence/BV1Uthv6fEKw/source.json',sha256:'a'.repeat(64)},'原文中的一句评价'],evidenceTimestampSeconds:[3,60,-1]}]});
 const result=Core.mergeBackup({},Core.createBackup([],[],[],undefined,'1.10.0',[],[],{restaurants:[r]}),new Set()).dining.restaurants[0];
 assert.equal(result.price,null);assert.equal(result.visits[0].totalCost,227);
 assert.equal(result.visits[0].evidence[0].sha256,'a'.repeat(64));assert.equal(result.visits[0].evidence[1],'原文中的一句评价');
 assert.deepEqual(result.visits[0].evidenceTimestampSeconds,[3,60]);
});


test('per-video dishes survive editing drafts and format1 backup without conflating opinions',()=>{
 const url='https://www.bilibili.com/video/BV1Uthv6fEKw/';
 const reviewedDishes=[{name:'烧鹅',sentiment:'recommended',comment:'皮脆',price:68,priceUnit:'例',sourceTimestampSeconds:42,evidence:[{path:'evidence/example.json',sha256:'a'.repeat(64)}]},{name:'豆腐',sentiment:'not_recommended',comment:'咸',price:null}];
 const r=make('dish',{addressVerified:false,visits:[{url,reviewedDishes}]});
 const backup=Core.createBackup([],[],[],undefined,'1.10.0',[],[],{restaurants:[r],drafts:{new:{reviewedDishes}}});
 const restored=Core.mergeBackup({},backup,new Set()).dining;
 assert.deepEqual(restored.restaurants[0].visits[0].reviewedDishes,r.visits[0].reviewedDishes);
 assert.equal(restored.drafts.new.reviewedDishes[1].sentiment,'not_recommended');
 assert.equal(restored.restaurants[0].visits[0].reviewedDishes[1].price,undefined);
 assert.deepEqual(D.filterRestaurants([r],{query:'皮脆 烧鹅'}).map(x=>x.id),[r.id]);
 assert.deepEqual(D.chooseRestaurants([r],{sentiment:'not_recommended'}),[]);
 assert.equal(D.chooseRestaurants([r]).length,1);
});

test('large valid restaurant collections and complete menus are not silently truncated',()=>{
 const visits=Array.from({length:45},(_,i)=>({url:'https://www.bilibili.com/video/BV1Uthv6fEKw/?p='+i,summary:'评'.repeat(6000),reviewedDishes:Array.from({length:35},(_,j)=>({name:'菜'+j,comment:'点'.repeat(800)}))}));
 const r=make('long',{dishes:Array.from({length:55},(_,i)=>'菜'+i),visits});
 assert.equal(r.dishes.length,55);assert.equal(r.visits.length,45);assert.equal(r.visits[0].summary.length,6000);assert.equal(r.visits[0].reviewedDishes.length,35);assert.equal(r.visits[0].reviewedDishes[0].comment.length,800);
 const small=make('small');const store=D.normalizeStore({restaurants:Array.from({length:1001},(_,i)=>({...small,id:'custom:'+i}))});assert.equal(store.restaurants.length,1001);
});

test('unfinished per-video dish rows survive automatic draft saving before the name is entered',()=>{
 const draft=D.normalizeDraft({reviewedDishVisits:[{visitIndex:2,reviewedDishes:[{name:'',comment:'先写下口感，稍后补菜名',sentiment:'mixed'}]}]});
 assert.equal(draft.reviewedDishVisits[0].visitIndex,2);
 assert.equal(draft.reviewedDishVisits[0].reviewedDishes[0].comment,'先写下口感，稍后补菜名');
 assert.equal(D.normalizeRestaurant({id:'custom:invaliddish',name:'店',visits:[{url:'https://www.bilibili.com/video/BV1Uthv6fEKw/',reviewedDishes:draft.reviewedDishVisits[0].reviewedDishes}]}).visits[0].reviewedDishes.length,0);
});

test('backup restoration never merges unconfirmed branches or unnamed stalls by shared descriptions',()=>{
 for(const patch of [{name:'未具名摊位',nameStatus:'unknown',branch:'市场第二摊',address:'市场内',addressVerified:true,poiId:'shared-market-point'},{name:'同名饭店',branch:'视频第二家',address:'街道未明确',addressVerified:false}]){
  const one=make('one',patch),two=make('two',patch);
  const merged=D.mergeStores({restaurants:[one],personal:{[one.id]:{favorite:true,note:'第一家'}}},{restaurants:[two],personal:{[two.id]:{status:'visited',note:'另一家'}}});
  assert.equal(merged.restaurants.length,2);assert.equal(merged.personal[one.id].note,'第一家');assert.equal(merged.personal[two.id].note,'另一家');
  assert.equal(merged.restaurants[0].nameStatus,patch.nameStatus);
 }
});
