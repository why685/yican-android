// Map state stays in memory. Only consent and explicitly confirmed shop edits persist.
const DiningAtlas=(()=>{
  'use strict';
  const C=AtlasCore,D=YiCanDining,$=s=>document.querySelector(s);
  const e=v=>escapeHtml(String(v??'')),label=r=>[DiningPoints.displayName(r),r.branch].filter(Boolean).join(' · ');
  const key='yican_osm_consent_v1';
  let mode='',city='',mid='',selected='',origin=null,near=false,busy=false,notice='',pinId='';
  let map,layer,camera=null,lastRoot,allowed=false,all=[],subset=[],personal={},markerGroup,filteredIds=null;
  try{allowed=localStorage.getItem(key)==='yes'}catch{}
  const saved=r=>personal[r.id]?.favorite;
  const get=id=>all.find(r=>r.id===id);
  const cityRows=()=>city?subset.filter(r=>(r.city||'地区待确认')===city):subset;
  const geo=r=>C.verified(r)?r:C.areaDestination(DiningPoints.area(r));
  const distance=r=>origin&&geo(r)?D.distanceKm(origin,geo(r)):null;
  function update(rows,records){
    all=rows;personal=records;
    subset=C.byAuthor(all,mid).filter(r=>mode!=='saved'||saved(r));
    if(near)subset=subset.filter(r=>distance(r)!==null&&distance(r)<=10).sort((a,b)=>distance(a)-distance(b));
  }
  function button(action,text,pressed=false,value=''){
    return '<button type="button" data-atlas="'+action+'" data-val="'+e(value)+'" aria-pressed="'+pressed+'">'+e(text)+'</button>';
  }
  function controls(full){
    const total=cityRows().length,groups=C.group(subset);
    return `<div class="am-row">${button('scope','全部',!mid&&!mode)}
      ${button('scope',C.authors[mid]||'博主探店',!!mid,'blog')}${button('scope','我的收藏',mode==='saved','saved')}
      <small>${total} / ${subset.length} 条</small></div>
      <div class="am-row am-cities">${button('near',busy?'定位中':'附近',near)}
      ${button('city','全部城市',!city&&!near)}${city?button('city',city,true,city):''}
      ${groups.filter(([n])=>n!==city).map(([n,a])=>button('city',n+' '+a.length,false,n)).join('')}</div>
      ${full&&mid?'<div class="am-row">'+Object.entries(C.authors).map(([id,n])=>button('author',n,mid===id,id)).join('')+'</div>':''}`;
  }
  const native=()=>!!window.YiCanAndroid?.openDiningMap;
  function showNative(id='',pin=false){
    const r=id&&get(id);
    const data=C.nativePayload(r?[r]:cityRows(),x=>DiningPoints.area(x),r?.city||city||(near?'附近':'全国'),id);
    if(pin&&r){
      data.pinId=id;
      const point=geo(r),center=DiningCities[r.city];
      if(point)data.center=[point.latitude,point.longitude];
      else if(center)data.center=C.gcj(center[0],center[1]);
    }else if(!data.restaurants.length){
      if(r)return openDestination({name:r.name,city:r.city});
      alert('当前范围没有可标注的位置，请切换城市或筛选条件');return;
    }
    window.YiCanAndroid.openDiningMap(JSON.stringify(data));
  }
  function confirmNativePin({id,latitude,longitude}){
    const r=get(id);
    if(!r||!Number.isFinite(latitude)||!Number.isFinite(longitude))return;
    const address=prompt('确认「'+label(r)+'」的地址，仅保存到本机。',r.address||'')?.trim();
    if(!address)return;
    if(address.length>300)return alert('地址请控制在 300 字内');
    try{DiningApp.pin({...r,latitude,longitude,coordinateSystem:'GCJ02',address,addressVerified:true,
      addressVerifiedAt:new Date().toISOString(),poiId:'',locationSource:''});}catch{alert('未能保存，请检查本机存储空间');}
  }
  function box(){
    if(native())return '';
    return `<div class="am-frame"><div class="am-canvas" aria-label="探店地图"></div>
      <div class="am-error" role="status" hidden>底图暂时不可用 · ${button('retry','重试')}</div>
      ${allowed?'':`<div class="am-gate"><b>查看美食地图</b><span>在线底图由 OpenStreetMap 提供。加载时会发送 IP 和所看区域的图块请求。定位仅在点「附近」时申请。</span>${button('consent','启用在线地图')}</div>`}
      ${pinId?'<div class="am-cross">＋</div>':''}</div>`;
  }
  let region=null,pending=null,locatingHome=false;
  function bounds(box){
    if(state.view!=='taste'||!Array.isArray(box)||box.length!==4||!box.every(Number.isFinite))return;
    pending=box;
    const button=$('[data-atlas="region"]');
    if(button){button.hidden=false;button.textContent='搜索此区域';}
  }
  function inside(r){
    const p=geo(r);
    return !region||p&&p.latitude>=region[0]&&p.longitude>=region[1]&&p.latitude<=region[2]&&p.longitude<=region[3];
  }
  function center(p,here=false){
    if(p)window.YiCanAndroid?.focusPreview?.(p.latitude,p.longitude,here);
  }
  function peek(id){
    if(state.view!=='taste')return;
    const tray=$('#map-tray'),first=get(id),p=first&&geo(first);
    if(!tray||!p)return;
    if(!inside(first)){
      tray.innerHTML='<small>该店在上次搜索范围外，请搜索此区域或清除区域。</small>';
      return;
    }
    const places=cityRows().filter(r=>geo(r)&&inside(r)).sort((a,b)=>D.distanceKm(p,geo(a))-D.distanceKm(p,geo(b)));
    let index=Math.max(0,places.indexOf(first)),start=null;
    if(!places.length)return;
    function paint(){
      const r=places[index];
      tray.innerHTML='<button aria-label="上一家">‹</button><button data-dining-open="'+e(r.id)+'">'+e(label(r))+'<small>'+e([r.city,r.cuisine,(index+1)+' / '+places.length].filter(Boolean).join(' · '))+'</small></button><button aria-label="下一家">›</button><button aria-label="关闭">×</button>';
      tray.children[0].onclick=()=>move(-1);
      tray.children[2].onclick=()=>move(1);
      tray.children[3].onclick=()=>tray.replaceChildren();
    }
    function move(delta){index=(index+delta+places.length)%places.length;paint();center(geo(places[index]));}
    tray.ontouchstart=ev=>{start=ev.touches[0].clientX;};
    tray.ontouchend=ev=>{const delta=ev.changedTouches[0].clientX-start;if(Math.abs(delta)>40){ev.preventDefault();move(delta>0?-1:1);}};
    paint();
  }
  function preview(rows,records){
    filteredIds=new Set(rows.map(r=>r.id));
    update(rows,records);
    const authors=Object.entries(C.authors).map(([id,n])=>button('author',n,mid===id,id)).join('');
    const inline=window.YiCanAndroid?.previewMap;
    return `<section class="am am-preview">
      <div class="am-row am-cities">${authors}</div>
      ${inline?'<div class="native-slot"><span>高德地图</span><small>首次使用需同意高德服务</small>' +button('retryMap','重新加载')+'</div>':box()}
      <div id="map-tray"></div>
      <div class="am-info" role="status"><button data-atlas="region" ${region?'':'hidden'}>清除区域</button>${e(notice||(!cityRows().length?'暂无匹配餐厅':region?'区域内 · '+cityRows().filter(inside).length+' 家':near?'附近 10 公里 · '+cityRows().length+' 家':(city||'全国')+' · '+cityRows().length+' 家'))}
      ${button('here',busy?'定位中':'◎ 定位')}</div>
      </section>`;
  }
  let track=null;
  function attachPreview(root,shop){
    const slot=root.querySelector('.native-slot'),bridge=window.YiCanAndroid;
    if(!slot||!bridge?.previewMap)return;
    const rows=shop?[shop]:cityRows(),payload=C.nativePayload(rows,x=>DiningPoints.area(x),shop?.city||city||'全国');
    if(!payload.restaurants.length){
      slot.textContent='当前范围暂无可标注的餐厅';slot.classList.add('empty-map');return;
    }
    const first=JSON.stringify(payload);
    let last='',frame=0,sent=false;
    function position(){
      frame=0;
      const a=slot.getBoundingClientRect(),b=root.getBoundingClientRect();
      const nav=document.querySelector('.bottom-nav')?.getBoundingClientRect();
      const top=Math.max(0,b.top-a.top),bottom=Math.min(a.height,b.bottom-a.top,innerHeight-a.top,nav?.height?nav.top-a.top-10:Infinity);
      const x=a.left+a.width/2,y=a.top+(top+bottom)/2;
      const visible=!document.querySelector('#dining-home details[open].wj-filter')&&state.view===(shop?'restaurant':'taste')&&slot.isConnected&&bottom>top+8&&slot.contains(document.elementFromPoint(x,y))&&!document.querySelector('dialog[open]');
      const bounds=visible?[a.left,a.top,a.width,a.height,top,bottom].map(v=>Math.round(v*devicePixelRatio)):[0,0,0,0,0,0];
      const key=bounds.join();
      if(last===key)return;
      last=key;
      bridge.previewMap(!sent&&visible?first:'',...bounds);
      if(visible)sent=true;
    }
    const update=()=>{if(!frame)frame=requestAnimationFrame(position)};
    document.addEventListener('scroll',update,true);window.addEventListener('resize',update);
    const observer=new MutationObserver(update);
    observer.observe(document.body,{attributes:true,childList:true,subtree:true,attributeFilter:['open','hidden','class']});
    track=()=>{observer.disconnect();cancelAnimationFrame(frame);document.removeEventListener('scroll',update,true);window.removeEventListener('resize',update);bridge.previewMap('',0,0,0,0,0,0)};
    update();
  }
  function status(){
    if(notice)return notice;
    const a=cityRows(),n=a.filter(C.verified).length,rough=a.filter(geo).length-n;
    if(near)return '附近 10 公里 · '+a.length+' 条，含 '+rough+' 条大致位置';
    if(!a.length)return mode==='saved'?'暂无收藏，试试切换到全部':'当前条件下没有店铺';
    return (city||'全国')+' · '+a.length+' 条 · 已定位 '+n+(rough?' · 大致位置 '+rough:'');
  }
  function navLabel(r){
    if(DiningPoints.locationNote(r))return '搜店';
    if(!C.verified(r)&&geo(r))return '去这一带';
    const evidence=DiningPoints.evidence(r);
    if(evidence?.merchantOnly)return '导航至门牌';
    if(evidence?.branchHint)return '参考点路线';
    if(C.verified(r))return DiningPoints.building(r)?'导航至建筑':'导航';
    const clue=DiningPoints.candidate(r);
    if(clue?.areaOnly)return '查地标';
    if(clue?.door)return '导航至门牌';
    return clue?.lookupPending?'核对门店':clue?.lookupPoiId?'地图门店':'搜店';
  }
  function row(r,showDate=false){
    const km=distance(r),region=DiningPoints.area(r);
    return `<article class="am-card">
      <button data-dining-open="${e(r.id)}"><strong>${e(label(r))}</strong>
      <small>${e([km!==null?(region?'约 ':'')+km.toFixed(1)+' km':'',showDate?r.visits[0]?.publishedAt?.slice(0,10):r.city,DiningPoints.locationNote(r)?'无法定位':region?.area?'大致位置 · '+region.area:DiningPoints.building(r)?'建筑定位':r.cuisine,r.dishes[0]].filter(Boolean).join(' · '))}</small>
      <span>查看详情 ›</span></button>${button('nav',navLabel(r),false,r.id)}</article>`;
  }
  function unlinkedRows(){
    if(pinId||near||mid||mode||selected)return '';
    const items=DiningPoints.unlinked.filter(p=>!city||city===p.city);
    if(!items.length)return '';
    return '<details class="am-unlinked"><summary>独立地址线索 · '+items.length+'</summary><small>尚未匹配视频，不计入探店和推荐。</small>'+
      items.map(p=>'<article class="am-card"><div><b>'+e(p.name)+'</b><small>'+e(p.address)+'</small><small>'+e(p.reason)+'</small></div>'+
        button('unlinked',C.verified(p)?'导航':p.door?'导航至'+(p.door.address.match(/\d+号$/)?.[0]||'门牌'):'查地址',false,p.row)+'</article>').join('')+'</details>';
  }
  function tray(){
    const a=cityRows().sort((x,y)=>near?0:Number(!!geo(y))-Number(!!geo(x))),r=a.find(x=>x.id===selected);
    if(pinId)return `<div class="am-pin"><b>${e(label(get(pinId)))}</b><p>移动地图，将十字对准具体分店。请放大到街道级再确认。</p>${button('cancelpin','取消')}${button('savepin','确认店址')}</div>`;
    const shown=r?(C.pins(a,geo).find(group=>group.includes(r))||[r]):a;
    const cards=shown.map(item=>row(item,!!r&&shown.length>1)).join('');
    return (shown.length>1?'<div class="am-results">'+cards+'</div>':cards)+(r?button('unselect','查看本组全部 '+a.length+' 条'):'');
  }
  function full(){
    const root=$('#view-food-map');
    root.innerHTML=`<div class="wj-back"><button data-page-back>‹ 返回</button><h1>美食地图</h1>${native()?button('native','打开地图'):button('privacy',allowed?'关闭底图':'启用底图')}</div>
      ${pinId?'':controls(true)}<div class="am-info" role="status">${e(status())}</div>
      ${box()}<div class="am-tray">${unlinkedRows()}${tray()}</div>`;
    mount(root);
  }
  function evidence(r){
    const p=DiningPoints.evidence(r)||DiningPoints.area(r)||DiningPoints.candidate(r);
    if(!p)return '';
    const clip=Number.isInteger(p.videoSecond)?'<a href="https://www.bilibili.com/video/'+e(p.bv)+'/?t='+p.videoSecond+'" target="_blank" rel="noopener">查看视频片段</a>':'';
    return '<details><summary>店址核对依据</summary><p>'+e(p.reason)+'</p>'+clip+'</details>';
  }
  function detail(r){
    const reason=DiningPoints.locationNote(r);
    if(reason)return `<section class="am am-detail"><div class="am-heading"><strong>${e([r.city,DiningPoints.area(r)?.area].filter(Boolean).join(' · '))} · 无法定位</strong></div>
      <small>${e(reason)}</small><div class="am-row">${button('searchshop','搜店',false,r.id)}
      ${button('pin','标注店址',false,r.id)}${r.visits[0]?.url?'<a target="_blank" rel="noopener" href="'+e(r.visits[0].url)+'">看视频</a>':''}${button('share','分享',false,r.id)}</div></section>`;
    const region=DiningPoints.area(r);
    if(region){
      const target=geo(r),where=[region.city,region.area].filter(Boolean).join(' · ');
      return `<section class="am am-detail"><div class="am-heading"><strong>${target?'大致位置':region.area?'区级线索':'城市线索'}</strong>${button('shopmap','查看地图',false,r.id)}</div>
        <small>${e(where)}${target?(allowed?' · 橙圈为附近区域':' · 入口请现场确认'):''}</small>
        ${box()}<div class="am-row">${target?button('nav','去这一带',false,r.id):''}
        ${button('searchshop','搜店',false,r.id)}${button('pin','标注店址',false,r.id)}
        ${r.visits[0]?.url?'<a target="_blank" rel="noopener" href="'+e(r.visits[0].url)+'">看视频</a>':''}${button('share','分享',false,r.id)}</div>${evidence(r)}</section>`;
    }
    const clue=DiningPoints.candidate(r);
    const point=DiningPoints.evidence(r);
    const location=clue?.areaOnly?'仅为附近地标，摊位位置未知':clue?.reviewOnly?'候选位置 · 尚未核准该分店':clue?.door?'仅导航至门牌，店铺未核准':clue?.lookupPending?'候选位置 · 地址描述有出入，请先核对':clue?.lookupPoiId?'地图门店 · 打开后点路线':clue?'参考地址 · 分店待核对':'';
    const matchedName=clue?.areaOnly?'':(clue||point)?.place;
    const displayName=matchedName&&matchedName!==r.name?'<b>'+e(matchedName)+'</b><br>':'';
    return `<section class="am am-detail"><div class="am-heading"><strong>${C.verified(r)?(point?.branchHint?'推定分店 · 请核对':point?.merchantOnly?'门牌参考位置':DiningPoints.building(r)?'建筑或园区位置':'分店位置'):e(r.city||'地区待确认')+(clue?.areaOnly?' · 地标线索':clue?.lookupPending?' · 候选门店':clue?.lookupPoiId?' · 已关联地图':' · 店址待确认')}</strong>${button('shopmap','查看地图',false,r.id)}</div>
      ${C.verified(r)?'<small>'+displayName+e(r.address)+(point?.merchantOnly?' · 门牌参考点，请在地图核对入口':DiningPoints.building(r)?' · 到达后请确认餐厅入口':'')+'</small>':
        r.address?'<small>'+displayName+e(r.address)+'<br>'+e(location||'仅供按地址查询')+'</small>':''}
      ${box()}<div class="am-row">${button('nav',navLabel(r),false,r.id)}
      ${point?.lookupPoiId?button('place','地图门店',false,r.id):''}
      ${r.address&&!C.verified(r)&&!clue?.areaOnly?button('address','查地址',false,r.id):''}${button('pin','标注店址',false,r.id)}
      ${r.visits[0]?.url?'<a target="_blank" rel="noopener" href="'+e(r.visits[0].url)+'">看视频</a>':''}${button('share','分享',false,r.id)}</div>${evidence(r)}</section>`;
  }
  function unmount(){
    if(track){track();track=null;}
    if(map){
      if(lastRoot?.id==='view-food-map'&&!pinId&&allowed)camera=[map.getCenter(),map.getZoom()];
      map.remove();map=null;
    }
    lastRoot=null;
  }
  function markers(rows,detailId){
    markerGroup.clearLayers();
    const groupRows=C.group(rows),occupied=[];
    for(const [name,a] of groupRows){
      const point=DiningCities[name];
      if(!point||detailId||near||pinId||city||map.getZoom()>=11)continue;
      const p=map.latLngToContainerPoint(point.slice(0,2));
      if(occupied.some(pt=>pt.distanceTo(p)<36))continue;
      occupied.push(p);
      const icon=L.divIcon({className:'am-dot',html:String(a.length),iconSize:[33,33]});
      const m=L.marker(point.slice(0,2),{icon,title:name+' · '+a.length+' 条'}).addTo(markerGroup);
      const nameEl=document.createElement('span');nameEl.textContent=name;m.bindTooltip(nameEl,{direction:'top'});
      m.on('click',()=>chooseCity(name));
    }
    if(!pinId&&(detailId||city||near||map.getZoom()>=9))for(const group of C.pins(rows,geo)){
      const r=group.find(item=>item.id===selected)||group[0];
      const area=DiningPoints.area(r);
      const caption=(area?'约 · '+area.area+(group.length>1?'':' · '+label(r)):label(r))+
        (group.length>1?' · '+group.length+' 条探店':'');
      const icon=L.divIcon({className:'am-marker',html:'<i></i>',iconSize:[32,38],iconAnchor:[16,37]});
      const xy=C.wgs(geo(r));
      const circle=area&&L.divIcon({className:'am-approx',
        html:'<i style="display:block;margin:7px;width:26px;height:26px;border:3px solid #ac571a;border-radius:50%;background:#ffd18c;box-shadow:0 0 0 2px white"></i>',
        iconSize:[40,40],iconAnchor:[20,20]});
      const m=L.marker(xy,{icon:circle||icon,title:caption,zIndexOffset:selected===r.id?1500:area?100:500}).addTo(markerGroup);
      const title=document.createElement('b');title.textContent=caption;
      m.bindTooltip(title,{permanent:detailId===r.id||selected===r.id,direction:'top',offset:[0,area?-20:-36]});
      m.on('click',()=>{shop(r.id);});
    }
    if(origin&&!pinId)L.circleMarker(C.wgs(origin),{radius:6,color:'#fff',weight:2,fillColor:'#16865b',fillOpacity:1}).addTo(markerGroup);
  }
  function mount(root,detailId=''){
    if(detailId&&root?.querySelector('.native-slot')&&native()){attachPreview(root,get(detailId));return;}
    if(root?.id==='dining-home'&&native()){attachPreview(root);return;}
    const canvas=root?.querySelector('.am-canvas');
    if(!canvas||!allowed||!root.isConnected||root.closest('[hidden]'))return;
    if(map)unmount();
    lastRoot=root;
    const rows=detailId?[get(detailId)]:cityRows();
    const item=get(detailId||pinId||selected);
    const point=item&&geo(item)?C.wgs(geo(item)):null;
    const center=DiningCities[item?.city||city]?.slice(0,2);
    map=L.map(canvas,{zoomControl:false,attributionControl:false,minZoom:3,maxZoom:19,worldCopyJump:true,scrollWheelZoom:root.id==='view-food-map'});
    const fullMode=root.id==='view-food-map';
    if(camera&&fullMode&&!pinId)map.setView(...camera);
    else if(point)map.setView(point,C.verified(item)?16:14);
    else if(near&&origin)map.setView(C.wgs(origin),12);
    else if(center&&city&&!item&&rows.some(geo)){
      map.fitBounds([center,...rows.filter(geo).map(r=>C.wgs(geo(r)))],{maxZoom:12,padding:[40,50]});
    }
    else if(center)map.setView(center,item&&!pinId?10:12);
    else map.setView([34.5,109],fullMode?4:3);
    const active=map;
    L.control.attribution({prefix:false}).addTo(map);
    layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,keepBuffer:1,updateWhenIdle:true,
      attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(map);
    const err=root.querySelector('.am-error');
    layer.on('tileerror',()=>{if(map===active)err.hidden=false});
    layer.on('tileload',()=>{if(map===active){layer._loadedOnce=true;err.hidden=true}});
    if(fullMode)L.control.zoom({position:'topright'}).addTo(map);
    markerGroup=L.layerGroup().addTo(map);
    function redraw(){if(map===active)markers(rows,detailId);}
    map.on('moveend',redraw);redraw();
    requestAnimationFrame(()=>{if(active===map)map.invalidateSize()});
  }
  function refresh(reset=true){
    unmount();
    if(reset)camera=null;
    update(all,personal);
    if(state.view==='food-map')full();
    else if(state.view==='taste')DiningApp.render();
    else if(state.view==='restaurant')DiningApp.refreshShop();
  }
  function expand(){
    if(state.view==='food-map')return refresh();
    camera=null;state.viewScroll['food-map']=0;navigateTo('food-map');
  }
  function chooseCity(name){
    city=name;near=false;busy=false;selected='';notice='';
    refresh();
  }
  function shop(id){
    const r=get(id);if(!r)return;
    if(!subset.some(x=>x.id===id)){mode='';mid='';}
    const backToMap=state.view==='restaurant'&&state.navStack[state.navStack.length-2]==='food-map';
    if(state.view==='restaurant'&&(!backToMap||!filteredIds?.has(id)))filteredIds=null;
    selected=id;city=r.city||'地区待确认';near=false;notice='';
    if(backToMap){camera=null;goBackPage();return;}
    expand();
  }
  function openDestination(target){
    if(window.YiCanAndroid?.openRestaurantNavigation)
      window.YiCanAndroid.openRestaurantNavigation(JSON.stringify(target),'amap');
    else window.open(C.webUrl(target),'_blank','noopener');
  }
  function navigate(r,byAddress){
    if(!r)return;
    const clue=DiningPoints.candidate(r),point=DiningPoints.evidence(r);
    const areaTarget=C.areaDestination(DiningPoints.area(r));
    if(!byAddress&&areaTarget)return openDestination(areaTarget);
    const target=(!byAddress&&C.doorDestination(clue))||C.destination(r,clue,byAddress);
    if(point&&!byAddress&&point.place)target.name=(point.destinationName||point.place)+(point.merchantOnly?'（参考点）':'');
    openDestination(target);
  }
  function share(r){
    const region=DiningPoints.area(r);
    const value=[label(r),region?[region.city,region.area,'大致位置'].filter(Boolean).join(' · '):r.address||r.city,DiningPoints.evidence(r)?.branchHint?'推定分店，出发前请核对':'',DiningPoints.evidence(r)?.merchantOnly?'商户参考位置，请核对入口':!region&&DiningPoints.candidate(r)?'参考地址，请核对分店':'',r.visits[0]?.url].filter(Boolean).join('\n');
    if(window.YiCanAndroid?.shareDiningText)window.YiCanAndroid.shareDiningText(value);
    else if(navigator.share)navigator.share({text:value}).catch(()=>{});
    else prompt('复制店铺信息',value);
  }
  let distancesOnly=false;
  function locate(only=false){
    if(busy)return;
    if(near&&!only)return chooseCity('');
    if(!window.YiCanAndroid?.locateDiningOnce){notice='定位不可用，请手动选择城市';refresh(false);return;}
    distancesOnly=only;busy=true;notice='正在获取本次位置…';refresh(false);
    window.YiCanAndroid.locateDiningOnce();
  }
  function located(data){
    if(!busy||data?.status==='locating')return;
    busy=false;
    if(data?.status!=='success'||!Number.isFinite(data.latitude)||!Number.isFinite(data.longitude)||data.coordinateSystem!=='GCJ02'){
      notice=data?.message||'定位失败，请手动选择城市';
    }else{
      origin=data;near=!distancesOnly;if(near)city='';selected='';notice='';
    }
    if(['taste','food-map'].includes(state.view))refresh();
    if(locatingHome&&origin&&data?.status==='success')requestAnimationFrame(()=>requestAnimationFrame(()=>center(origin,true)));
    locatingHome=false;
  }
  function savePin(){
    if(!map||!layer._loadedOnce||layer.isLoading()||map.getZoom()<16||lastRoot.querySelector('.am-error:not([hidden])')){
      alert('请加载底图并放大到街道级，再核对分店位置');return;
    }
    const r=get(pinId),point=map.getCenter().wrap();
    const address=prompt('确认「'+label(r)+'」所在分店的具体地址。仅保存到本机。',r.address||'')?.trim();
    if(!address)return;
    if(address.length>300){alert('地址请控制在 300 字内');return;}
    const [latitude,longitude]=C.gcj(point.lat,point.lng);
    try{DiningApp.pin({...r,latitude,longitude,coordinateSystem:'GCJ02',address,addressVerified:true,
      addressVerifiedAt:new Date().toISOString(),poiId:'',locationSource:''});}catch{alert('未能保存，请检查本机存储空间');return;}
    pinId='';goBackPage();
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-atlas]');if(!b)return;
    const {atlas:a,val:v}=b.dataset;
    if(a==='address'||(a==='nav'&&!DiningPoints.locationNote(get(v))))return navigate(get(v),a==='address');
    if(a==='searchshop'||a==='nav'){
      const r=get(v);
      if(r){
        const area=DiningPoints.area(r);
        const name=r.name.startsWith('未具名')&&area?.area?area.area:r.name.split('（')[0];
        openDestination({name,city:r.city});
      }
      return;
    }
    if(a==='place'){
      const r=get(v),p=r&&DiningPoints.evidence(r);
      if(p?.lookupPoiId)openDestination({name:p.place,city:p.city,lookupPoiId:p.lookupPoiId});
      return;
    }
    if(a==='unlinked'){
      const item=DiningPoints.unlinked.find(p=>p.row===Number(v));
      if(item)openDestination(C.doorDestination(item)||C.destination(item,null,!C.verified(item)));
      return;
    }
    if(a==='share')return share(get(v));
    if(a==='retryMap')return refresh();
    if(a==='here'){locatingHome=true;near=false;locate(true);return;}
    if(a==='region'){region=pending;pending=null;refresh(false);return;}
    if(['near','city','author','pickcity','here'].includes(a))region=pending=null;
    if(a==='distance')return locate(true);
    if(a==='near')return locate();
    if(a==='native')return showNative();
    if(a==='shopmap')return native()?showNative(v):shop(v);
    if(a==='expand')return expand();
    if(a==='pickcity'){
      const values=C.group(subset).map(([name,rs])=>({label:name,value:name,count:rs.length}));
      WJPicker.open({title:'地图城市',unit:'家',options:[{label:'全国',value:'',count:subset.length},...values],selected:[city],apply([value]){chooseCity(value||'');}});
      return;
    }
    if(a==='city')return chooseCity(v);
    if(a==='retry'){if(layer)layer.redraw();return;}
    if(a==='cancelpin'){goBackPage();return;}
    if(a==='savepin')return savePin();
    if(a==='pin'){
      if(native())return showNative(v,true);
      pinId=v;notice='标注仅影响本机，原始资料不变';expand();return;
    }
    if(a==='consent'||a==='privacy'){
      if(a==='privacy'&&!allowed){alert('请在地图区域阅读说明后启用');return;}
      allowed=a==='consent';
      try{localStorage.setItem(key,allowed?'yes':'no')}catch{}
      if(!allowed){near=false;origin=null;busy=false;notice='';camera=null;}
      refresh(false);return;
    }
    selected='';notice='';
    if(a==='scope'){mode=v==='saved'?'saved':'';mid=v==='blog'?'blog':'';}
    if(a==='author'){mode='';mid=mid===v?'':v;const filter=$('#dining-home .wj-filter');if(filter)filter.open=false;}
    if(a==='scope'){city='';near=false;busy=false;}
    refresh(a!=='unselect');
  });
  function onView(view,rows,records){
    unmount();update(view==='food-map'&&filteredIds&&!pinId?rows.filter(r=>filteredIds.has(r.id)):rows,records);
    if(view!=='food-map'&&pinId){pinId='';notice='';camera=null;}
    if(view==='restaurant'&&notice.startsWith('标注'))notice='';
    if(!['food-map','taste','restaurant'].includes(view)){
      busy=false;near=false;origin=null;notice='';camera=null;
    }
    if(view==='food-map')full();
  }
  return {peek,bounds,geo,cityName:()=>city,km:distance,hasLocation:()=>!!origin,isNear:()=>near,leaveNearby:()=>{near=false;notice="";},requestDistance:()=>locate(true),
    visit:r=>r.visits.filter(v=>!mid||mid==='blog'||v.authorMid===mid)
      .reduce((latest,v)=>!latest||(Date.parse(v.publishedAt)||0)>(Date.parse(latest.publishedAt)||0)?v:latest,null)||r.visits[0],confirmNativePin,onView,preview,detail,mount,located,unmount,update,
    matching:rows=>{const ids=new Set(cityRows().map(r=>r.id));return rows.filter(r=>ids.has(r.id)&&inside(r));},
    reset(){region=pending=null;mode=mid=city=selected=notice='';busy=near=false;camera=null;},
    };
})();