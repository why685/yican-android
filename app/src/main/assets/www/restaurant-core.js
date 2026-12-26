(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.YiCanDining=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const STORAGE_KEY='yican_dining_v1',DRAFT_KEY='yican_dining_draft_v1';
  const sentiments=['recommended','mixed','not_recommended','unknown'];
  const text=(v,max=2000)=>Array.from(String(v??'').trim()).filter(c=>!(c.length===1&&c.charCodeAt(0)>=0xd800&&c.charCodeAt(0)<=0xdfff)).slice(0,max).join('');
  const number=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!==''&&/^-?(?:\d+\.?\d*|\.\d+)$/.test(v.trim()))?Number(v):NaN;
  const id=v=>/^(?:suipo|custom):[A-Za-z0-9:_-]{1,150}$/.test(String(v||''))?String(v):'';
  const fullText=v=>text(v,Number.MAX_SAFE_INTEGER);
  const list=v=>(Array.isArray(v)?v:[]).map(fullText).filter(Boolean);
  const evidence=v=>(Array.isArray(v)?v:[]).flatMap(x=>{if(typeof x==='string')return [fullText(x)];if(x&&typeof x==='object'&&typeof x.path==='string'&&!/^(?:[a-z]:|[/\\])/i.test(x.path)&&!x.path.includes('..')&&/^[a-f0-9]{64}$/i.test(x.sha256||''))return [{path:text(x.path,300),sha256:x.sha256.toLowerCase()}];return [];});
  const sourceUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&['www.bilibili.com','bilibili.com','m.bilibili.com','b23.tv'].includes(u.hostname)&&!u.username&&!u.password?u.href:'';}catch(_){return '';}};
  const poiUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&(u.hostname==='amap.com'||u.hostname.endsWith('.amap.com'))&&!u.username&&!u.password&&u.pathname.startsWith('/place/')?u.origin+u.pathname:'';}catch(_){return '';}};
  function normalizeReviewedDishes(raw,keepEmpty=false){
    return (Array.isArray(raw)?raw:[]).filter(d=>d&&typeof d==='object'&&(keepEmpty||fullText(d.name))).map(d=>({
      name:fullText(d.name),sentiment:sentiments.includes(d.sentiment)?d.sentiment:'unknown',comment:fullText(d.comment),evidence:evidence(d.evidence),
      ...(Number.isFinite(number(d.price))&&number(d.price)>=0?{price:number(d.price)}:{}),
      ...(fullText(d.priceUnit)?{priceUnit:fullText(d.priceUnit)}:{}),
      ...(Number.isInteger(d.sourceTimestampSeconds)&&d.sourceTimestampSeconds>=0?{sourceTimestampSeconds:d.sourceTimestampSeconds}:{})
    }));
  }
  function normalizeRestaurant(raw){
    if(!raw||typeof raw!=='object'||!text(raw.name,120)||!id(raw.id))return null;
    const lat=number(raw.latitude),lng=number(raw.longitude);
    const validCoordinates=Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-90&&lat<=90&&lng>=-180&&lng<=180&&!(lat===0&&lng===0)&&raw.coordinateSystem==='GCJ02';
    const visits=(Array.isArray(raw.visits)?raw.visits:[]).filter(v=>v&&typeof v==='object'&&!Array.isArray(v)).map(v=>({bvid:text(v.bvid,30),url:sourceUrl(v.url),title:text(v.title,200),authorMid:text(v.authorMid,30),...(v.jointUpload===true?{jointUpload:true,uploaderMid:text(v.uploaderMid,30)}:{}),publishedAt:text(v.publishedAt,40),summary:fullText(v.summary),sentiment:sentiments.includes(v.sentiment)?v.sentiment:'unknown',reviewedAt:text(v.reviewedAt,20),evidence:evidence(v.evidence),...(Array.isArray(v.reviewedDishes)?{reviewedDishes:normalizeReviewedDishes(v.reviewedDishes),dishReviewComplete:v.dishReviewComplete===true}:{}),...(Number.isFinite(number(v.totalCost))&&number(v.totalCost)>=0?{totalCost:number(v.totalCost)}:{}),...(Array.isArray(v.evidenceTimestampSeconds)?{evidenceTimestampSeconds:v.evidenceTimestampSeconds.filter(n=>Number.isInteger(n)&&n>=0&&n<=86400)}:{}),...(Number.isInteger(v.sourceTimestampSeconds)&&v.sourceTimestampSeconds>=0?{sourceTimestampSeconds:v.sourceTimestampSeconds}:{})})).filter(v=>v.url);
    const price=number(raw.price);
    return {id:id(raw.id),...(['known','video-label','unknown'].includes(raw.nameStatus)?{nameStatus:raw.nameStatus}:{}),name:fullText(raw.name),branch:fullText(raw.branch),province:fullText(raw.province),city:fullText(raw.city),district:fullText(raw.district),address:fullText(raw.address),addressVerified:raw.addressVerified===true&&Boolean(text(raw.address)),addressVerifiedAt:raw.addressVerified===true?text(raw.addressVerifiedAt,40):'',locationSource:raw.addressVerified===true?poiUrl(raw.locationSource):'',poiId:text(raw.poiId,100),latitude:validCoordinates?lat:null,longitude:validCoordinates?lng:null,coordinateSystem:validCoordinates?'GCJ02':'',cuisine:text(raw.cuisine,60),price:Number.isFinite(price)&&price>=0&&price<=100000?price:null,sentiment:sentiments.includes(raw.sentiment)?raw.sentiment:'unknown',dishes:list(raw.dishes),pros:list(raw.pros),cons:list(raw.cons),visits,sourceText:fullText(raw.sourceText),reviewedAt:text(raw.reviewedAt,20)};
  }
  function normalizeStore(raw={}){
    if(!raw||typeof raw!=='object')raw={};
    const restaurants=(Array.isArray(raw.restaurants)?raw.restaurants:[]).map(normalizeRestaurant).filter(Boolean);
    const personal={};for(const [ref,p] of Object.entries(raw.personal||{})){if(!id(ref)||!p||typeof p!=='object')continue;personal[ref]={favorite:p.favorite===true,status:['want','visited'].includes(p.status)?p.status:'',note:text(p.note,3000)};}
    const overrides=(Array.isArray(raw.overrides)?raw.overrides:[]).map(normalizeRestaurant).filter(Boolean);
    const drafts={};for(const [ref,value] of Object.entries(raw.drafts||{})){if(ref!=='new'&&!id(ref))continue;const draft=normalizeDraft(value);if(draft)drafts[ref]=draft;}
    return {restaurants,overrides,personal,...(Object.keys(drafts).length?{drafts}:{})};
  }
  function records(builtins,store){const s=normalizeStore(store),map=new Map((builtins||[]).map(normalizeRestaurant).filter(Boolean).map(r=>[r.id,r]));for(const r of s.restaurants)if(!map.has(r.id))map.set(r.id,r);for(const r of s.overrides)if(map.has(r.id))map.set(r.id,r);return [...map.values()];}
  const identity=r=>r.poiId?'poi:'+r.poiId:[r.name,r.branch,r.city,r.address].map(v=>text(v).replace(/\s/g,'').toLowerCase()).join('|');
  const confirmedIdentity=r=>r.nameStatus!=='unknown'&&!/^未(?:具名|明确)/.test(r.name)&&r.addressVerified&&(r.poiId||r.city&&(r.branch||r.address));
  function mergeStores(current,incoming){
    const a=normalizeStore(current),b=normalizeStore(incoming),byId=new Map(a.restaurants.map(r=>[r.id,r])),byIdentity=new Map(a.restaurants.filter(confirmedIdentity).map(r=>[identity(r),r.id])),refs=new Map();
    const keyOf=v=>v.url.match(/BV[A-Za-z0-9]{10}/)?.[0]||v.url,union=(left,right)=>{const result=new Map(left.map(v=>[keyOf(v),v]));for(const v of right)if(!result.has(keyOf(v)))result.set(keyOf(v),v);return [...result.values()];};
    const newToCurrent=new Map(),newToIncoming=new Map();
    for(const r of b.restaurants){const existing=byId.has(r.id)?r.id:confirmedIdentity(r)?byIdentity.get(identity(r)):undefined;if(existing){refs.set(r.id,existing);const old=byId.get(existing),oldKeys=new Set(old.visits.map(keyOf)),incomingKeys=new Set(r.visits.map(keyOf));newToCurrent.set(existing,[...(newToCurrent.get(existing)||[]),...r.visits.filter(v=>!oldKeys.has(keyOf(v)))]);newToIncoming.set(r.id,old.visits.filter(v=>!incomingKeys.has(keyOf(v))));byId.set(existing,{...old,visits:union(old.visits,r.visits)});continue;}byId.set(r.id,r);if(confirmedIdentity(r))byIdentity.set(identity(r),r.id);}
    const overrides=new Map(a.overrides.map(r=>[r.id,{...r,visits:union(r.visits,newToCurrent.get(r.id)||[])}]));for(const r of b.overrides){const target=refs.get(r.id)||r.id;if(!overrides.has(target))overrides.set(target,{...r,id:target,visits:union(r.visits,newToIncoming.get(r.id)||[])});}
    for(const [ref,p] of Object.entries(b.personal)){const target=refs.get(ref)||ref,old=a.personal[target];a.personal[target]=old?{favorite:old.favorite||p.favorite,status:old.status==='visited'||p.status==='visited'?'visited':old.status||p.status,note:old.note||p.note}:p;}
    const drafts={...(a.drafts||{})};for(const [ref,draft] of Object.entries(b.drafts||{})){const target=refs.get(ref)||ref;if(!drafts[target])drafts[target]={...draft,editingId:draft.editingId?(refs.get(draft.editingId)||draft.editingId):''};}
    return normalizeStore({restaurants:[...byId.values()],overrides:[...overrides.values()],personal:a.personal,drafts});
  }
  function distanceKm(a,b){if(!a||!b||a.coordinateSystem!=='GCJ02'||b.coordinateSystem!=='GCJ02'||a.latitude==null||b.latitude==null||a.longitude==null||b.longitude==null)return null;const rad=x=>x*Math.PI/180,dLat=rad(a.latitude-b.latitude),dLng=rad(a.longitude-b.longitude),h=Math.sin(dLat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLng/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)));}
  function filterRestaurants(items,filters={},location=null,personal={},placeName=null){
    const terms=text(filters.query).toLowerCase().split(/[\s,，]+/).filter(Boolean);
    return items.filter(r=>{
      if(filters.province&&r.province!==filters.province||filters.city&&r.city!==filters.city||filters.district&&r.district!==filters.district||filters.cuisine&&r.cuisine!==filters.cuisine)return false;
      if(filters.sentiment&&filters.sentiment!=='all'&&r.sentiment!==filters.sentiment)return false;
      if(filters.saved&&!(personal[r.id]?.favorite||personal[r.id]?.status))return false;
      if(filters.budget&&filters.budget!=='all'&&(r.price===null||r.price>Number(filters.budget)))return false;
      const d=distanceKm(location,r);if(filters.nearby&&(d===null||d>Number(filters.radius||10)))return false;
      const hay=[r.name,r.branch,r.address,terms.length&&placeName?placeName(r):null,r.province,r.city,r.district,r.cuisine,...r.dishes,...r.pros,...r.cons,...r.visits.flatMap(v=>[v.summary,...(v.reviewedDishes||[]).flatMap(d=>[d.name,d.comment])])].join(' ').toLowerCase();return terms.every(t=>hay.includes(t));
    }).sort((a,b)=>{const da=distanceKm(location,a),db=distanceKm(location,b);return filters.nearby?(da??Infinity)-(db??Infinity):a.name.localeCompare(b.name,'zh-CN');});
  }
  function chooseRestaurants(items,filters={},location=null,personal={},random=Math.random){if(filters.sentiment&&!['all','recommended'].includes(filters.sentiment))return [];const eligible=filterRestaurants(items,{...filters,sentiment:'recommended'},location,personal);const shuffled=[...eligible];for(let i=shuffled.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}return shuffled.slice(0,3);}
  function normalizeDraft(raw){if(!raw||typeof raw!=='object')return null;const result={};for(const key of ['name','branch','province','city','district','address','cuisine','price','sourceUrl','sourceText','dishes','pros','cons','sentiment','editingId'])result[key]=text(raw[key],key==='sourceText'?30000:3000);result.sentiment=sentiments.includes(result.sentiment)?result.sentiment:'unknown';result.evidence=evidence(raw.evidence);if(Array.isArray(raw.reviewedDishes))result.reviewedDishes=normalizeReviewedDishes(raw.reviewedDishes,true);if(Array.isArray(raw.reviewedDishVisits))result.reviewedDishVisits=raw.reviewedDishVisits.filter(v=>v&&Number.isInteger(v.visitIndex)&&v.visitIndex>=0).map(v=>({visitIndex:v.visitIndex,reviewedDishes:normalizeReviewedDishes(v.reviewedDishes,true)}));result.addressConfirmed=raw.addressConfirmed===true;if(raw.place&&typeof raw.place==='object'){const p=normalizeRestaurant({...raw.place,id:'custom:place',name:raw.place.name||result.name,addressVerified:true});if(p&&p.latitude!=null)result.place=p;}return result;}
  async function collectEvidence(payload={},transcriptSource=null){
    const url=sourceUrl(payload.sourceUrl),provided=[payload.sharedText,payload.ocrText].filter(Boolean).join('\n\n');
    const usable=value=>String(value||'').replace(/https?:\/\/\S+/g,'').replace(/\s/g,'').length>=20;
    if(usable(provided))return {status:'ready',sourceUrl:url,text:text(provided,30000),origin:'provided'};
    if(!url||!transcriptSource?.fetchTranscript)return {status:'needs_material',sourceUrl:url,text:text(provided,30000),origin:'provided'};
    try{const result=await transcriptSource.fetchTranscript(url);if(!usable(result?.text)||Array.from(result.text).length>30000)return {status:'needs_material',sourceUrl:url,text:text(provided,30000),origin:'provided'};return {status:'ready',sourceUrl:url,text:text(result.text,30000),origin:'transcript',language:text(result.language,30)};}
    catch(_){return {status:'unavailable',sourceUrl:url,text:text(provided,30000),origin:'provided'};}
  }
  function caption(value){
    const title=String(value||'').trim();
    return title.replace(/^【?特厨探店】?\s*[|｜:：—-]?\s*/,'')||title;
  }
  function orderVisits(items,mode,km,visit){
    const score=r=>{
      if(mode==='distance')return km(r)??Infinity;
      if(mode==='recent'){
        const date=Date.parse(visit(r)?.publishedAt);
        return Number.isFinite(date)?-date:Infinity;
      }
      return mode==='best'&&r.sentiment==='recommended'?-1:0;
    };
    return items.map(r=>({r,key:score(r)})).sort((a,b)=>a.key-b.key).map(x=>x.r);
  }
  return {caption,orderVisits,STORAGE_KEY,DRAFT_KEY,sentiments,sourceUrl,normalizeReviewedDishes,normalizeRestaurant,normalizeStore,normalizeDraft,records,mergeStores,identity,distanceKm,filterRestaurants,chooseRestaurants,collectEvidence};
});
