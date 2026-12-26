(function(){
  'use strict';
  const D=window.YiCanDining,$=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels={recommended:'推荐',mixed:'褒贬不一',not_recommended:'不推荐',unknown:'未明确'};
  const builtin=[
    ...(window.SUIPO_RESTAURANTS || []),
    ...(window.WEEKLY_20261215?.restaurants || [])
  ].map(DiningPoints.enrich).map(D.normalizeRestaurant).filter(Boolean);
  let store;try{store=D.normalizeStore(JSON.parse(localStorage.getItem(D.STORAGE_KEY)||'{}'));}catch(_){store=D.normalizeStore();}
  let filters={province:'',city:'',district:'',cuisine:'',query:'',budget:'all',sentiment:'all',nearby:false,saved:false};
  let location=null,activeId=null,panel='overview',message='',picks=[],editor={},editorPanel=0,draftTimer,searchTimer,aiRequest='',aiResults=[],places=[],placeRequest='',lastView=state.view,draftStorageKey=D.DRAFT_KEY+':new';
  function saveStore(){localStorage.setItem(D.STORAGE_KEY,JSON.stringify(D.normalizeStore(store)));}
  const all=()=>D.records(builtin,store),find=id=>all().find(r=>r.id===id);
  function select(id,values,current,placeholder){return `<select id="${id}" aria-label="${placeholder}"><option value="">${placeholder}</option>${values.map(v=>`<option value="${esc(v)}"${v===current?' selected':''}>${esc(v)}</option>`).join('')}</select>`;}
  const unique=(rs,key)=>[...new Set(rs.map(r=>r[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  function videoHref(v){if(!Number.isInteger(v.sourceTimestampSeconds))return v.url;try{const url=new URL(v.url);url.searchParams.set('t',String(v.sourceTimestampSeconds));return url.href;}catch(_){return v.url;}}
  const sourceDate=value=>{try{const date=new Date(value);return Number.isNaN(date.getTime())?'发布时间未明确':date.toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'});}catch(_){return '发布时间未明确';}};
  function locationLabel(r){
    const hint=DiningPoints.area(r);
    if(!hint)return r.city||r.province||'地区未明确';
    return hint.area?hint.city+' · 约在'+hint.area:hint.city+'（城市线索）';
  }
  const meta=r=>[locationLabel(r),r.district,r.cuisine,r.price===null?'人均未知':`视频参考 ¥${r.price}/人`].filter(Boolean).join(' · ');
  function card(r,reason=''){
    const p=store.personal[r.id]||{};
    const visit=DiningAtlas.visit(r),km=DiningAtlas.km(r);
    const distance=km==null?'':(DiningPoints.area(r)?'约 ':'')+(km<1?Math.round(km*1000)+' m':km.toFixed(1)+' km');
    const cover=visit&&/^BV[a-zA-Z0-9]{10}$/.test(visit.bvid)&&builtinCovers.has(visit.bvid);
    const title=D.caption(visit?.title||visit?.summary);
    return `<article class="wj-shop visit-row">
      <div class="visit-media">
        ${cover?'<a aria-label="播放探店视频" href="'+esc(videoHref(visit))+'"><img loading="lazy" decoding="async" src="./covers/'+visit.bvid+'.webp" alt=""></a>':'<span class="visit-placeholder">寻味</span>'}
        ${p.status==='visited'||p.status==='want'?'<button class="trip-tag" data-trip="'+esc(r.id)+'">'+(p.status==='visited'?'✓ 去过':'♡ 想去')+'</button>':''}
      </div>
      <button type="button" data-dining-open="${esc(r.id)}">
        <span class="visit-copy"><strong>${esc([DiningPoints.displayName(r),r.branch].filter(Boolean).join(' · '))}</strong>
        <small>${esc(r.city||r.province||'地区待定')} · <span class="${esc(r.sentiment)}">${labels[r.sentiment]}</span>${distance?' · <span class="trip-km">'+distance+'</span>':DiningPoints.locationNote(r)?' · 无法定位':''}</small>
        <span class="visit-title">${esc(title)}</span>${reason?'<small>'+esc(reason.split(' · ')[0])+'</small>':''}</span>
      </button><div class="trip-actions">${WJ.bookmark(r.id,p.favorite,true,DiningPoints.displayName(r))}
        <button data-trip="${esc(r.id)}" aria-label="设置到店状态">⋯</button></div></article>`;
  }
  const builtinCovers=new Set(builtin.flatMap(r=>r.visits.map(v=>v.bvid)));
  let order='city';
  const orders={city:'按城市',distance:'距离最近',recent:'最新探店',best:'推荐优先'};
  function sortBar(active){
    return '<div class="visit-sort">'+Object.entries(orders).map(([key,label])=>
      '<button data-order="'+key+'" aria-pressed="'+(active===key)+'">'+label+'</button>').join('')+'</div>';
  }
  function quick(mode){
    if(mode==='saved'&&filters.saved)mode='all';
    order='city';
    DiningAtlas.reset();
    clearTimeout(searchTimer);
    filters={province:'',city:'',district:'',cuisine:'',query:'',budget:'all',sentiment:mode==='recommended'?'recommended':'all',saved:mode==='saved'};
    picks=[];message='';render();$('#dining-home').scrollTop=0;
  }
  function render(){
    const root=$('#dining-home');if(!root)return;
    const focused=document.activeElement?.id,selection=document.activeElement?.selectionStart;
    const rs=all(),inProvince=rs.filter(r=>!filters.province||r.province===filters.province),inCity=inProvince.filter(r=>!filters.city||r.city===filters.city);
    if(state.view!=='taste')return;
    DiningAtlas.unmount();
    const filtered=D.filterRestaurants(rs,filters,location,store.personal,DiningPoints.placeName).filter(r=>!filters.saved||store.personal[r.id]?.favorite);
    const preview=DiningAtlas.preview(filtered,store.personal);
    const active=order==='distance'&&!DiningAtlas.hasLocation()?'city':order;
    const grouped=active==='city'&&!DiningAtlas.isNear();
    const result=D.orderVisits(DiningAtlas.matching(filtered),grouped?active:active==='city'?'distance':active,DiningAtlas.km,DiningAtlas.visit);
    const directory=document.querySelector('#view-taste [data-directory]');
    const tools=directory.parentElement;
    tools.querySelector('[data-atlas=pickcity]').textContent=(DiningAtlas.cityName()||'全国')+' ▾';
    tools.querySelector('[data-atlas=near]').setAttribute('aria-pressed',String(DiningAtlas.isNear()));
    directory.textContent=grouped?'目录':'↑ 地图';
    directory.dataset.mapTop=grouped?'0':'1';
    WJ.fast('taste',filters.saved?'saved':filters.sentiment==='recommended'?'recommended':'all');
    const expanded=root.querySelector('details')?.open;
    root.innerHTML=`<details class="wj-filter" ${expanded?'open':''}><summary>筛选与搜索 · 完成</summary><div class="am-row"><button data-fast="all">全部</button><button data-fast="recommended">推荐</button><button data-dining-pick>帮我选一家</button></div><div class="dining-tools"><input id="dining-query" type="search" placeholder="店名、测评菜品或关键词" aria-label="搜索餐厅" value="${esc(filters.query)}"><div class="dining-region">${select('dining-province',unique(rs,'province'),filters.province,'全国省份')}${select('dining-city',unique(inProvince,'city'),filters.city,'全部城市')}${select('dining-district',unique(inCity,'district'),filters.district,'全部区县')}</div><div class="dining-filters">${select('dining-cuisine',unique(inCity,'cuisine'),filters.cuisine,'全部菜系')}<select id="dining-budget" aria-label="人均预算">${[['all','不限人均'],['50','人均≤50元'],['100','人均≤100元'],['200','人均≤200元'],['500','人均≤500元']].map(([v,l])=>`<option value="${v}"${filters.budget===v?' selected':''}>${l}</option>`).join('')}</select><select id="dining-sentiment" aria-label="博主评价">${[['all','所有点评'],['recommended','推荐'],['mixed','褒贬不一'],['not_recommended','不推荐'],['unknown','未明确']].map(([v,l])=>`<option value="${v}"${filters.sentiment===v?' selected':''}>${l}</option>`).join('')}</select></div></div><div class="wj-between"><button type="button" data-dining-new>＋ 收集探店</button><button data-dining-reset>清除筛选</button></div></details><p class="dining-status" id="dining-status" role="status">${esc(message)}</p>${picks.length?`<section class="dining-picks"><h2>这次选这家</h2>${picks.map((r,i)=>card(r,`${i===0?'本次推荐':'备选'} · 符合当前地区、预算和推荐条件`)).join('')}<button type="button" data-dining-close-picks>收起</button></section>`:''}${preview}<div class="sample-links" aria-label="试用新版点菜">${samples.map(id=>result.find(r=>r.id===id)).filter(Boolean).map(r=>'<button data-dining-open="'+esc(r.id)+'">'+esc(r.name)+'</button>').join('')}</div>${sortBar(grouped?active:active==='city'?'distance':active)}<div>${(grouped?WJ.grouped(result,r=>r.city||r.province,r=>card(r)):result.map(r=>card(r)).join(''))||`<div class="empty-state"><h2>这里还没有合适的餐厅</h2><p>${rs.length?'可以调整地区、预算，或切到“所有点评”查看全部记录。':'可以分享探店文案或截图，保存你的第一家餐厅。'}</p><button type="button" data-dining-reset>重置筛选</button><button type="button" data-dining-new>收集一家</button></div>`}</div>`;
    root.querySelector('.wj-filter').append(root.querySelector('.am-cities'));
    root.querySelector('.sample-links').hidden=!root.querySelector('.sample-links button');
    root.onscroll=()=>root.classList.toggle('reading-shops',root.scrollTop>96);
    root.onscroll();
    DiningAtlas.mount(root);
    if(focused==='dining-query'){const el=$('#dining-query');el.focus();try{el.setSelectionRange(selection,selection);}catch(_){}}
  }
  const detailStack=new Map();
  function open(id){if(!find(id))return;
    detailStack.set(state.navStack.length+1,{id,panel:find(id).visits.length?'reviews':'visit'});activeId=id;panel=find(id).visits.length?'reviews':'visit';state.viewScroll.restaurant=0;navigateTo('restaurant');}
  const samples=['BV1BRQNBrEcB','BV147wBzGEek','BV1AhPuzZEFH','BV1GrWPzLEfs'].map(bv=>'suipo:'+bv+':original');
  function sampleDetail(r,p){
    const v=DiningAtlas.visit(r),url=esc(videoHref(v)),id=esc(r.id),km=DiningAtlas.km(r);
    const icon=path=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
    const root=$('#dining-detail');
    root.innerHTML=`<div class="dining-detail-body tasting">
      ${DiningAtlas.geo(r)?'<div class="native-slot">正在加载地图…</div>':''}
      <section class="place"><button data-note-toggle>更多 ›</button>
        <h2>${esc([DiningPoints.displayName(r),r.branch].filter(Boolean).join(' · '))}</h2>
        <small>${esc([locationLabel(r),r.cuisine,km==null?'':(DiningPoints.area(r)?'约 ':'')+km.toFixed(1)+' km'].filter(Boolean).join(' · '))}</small>
        <div class="shop-extra" hidden>
          <p>${esc(r.address||locationLabel(r))}</p>
          <button data-dining-copy>复制地址</button><button data-dining-edit>修改</button>
          <label>到店记录<select id="dining-visit-status"><option value="">尚未标记</option><option value="want"${p.status==='want'?' selected':''}>想去</option><option value="visited"${p.status==='visited'?' selected':''}>去过</option></select></label>
          <label>个人备注<textarea id="dining-note" maxlength="3000">${esc(p.note||'')}</textarea></label>
          <button data-dining-save-note>保存记录</button>
          ${store.overrides.some(x=>x.id===r.id)?'<button data-dining-restore>恢复原版</button>':''}
          <button data-log-shop>今天吃了</button>
          <small role="status" id="dining-detail-status"></small>
        </div>
      </section>
      <div class="order-tools"><button data-liked aria-pressed="false">只看推荐</button><button data-menu>点菜清单</button></div>
      ${r.visits.map((visit,vi)=>`<section>
        <div class="tasting-head"><b>逐菜点评</b><small>${sourceDate(visit.publishedAt)} · 视频参考价</small></div>
        ${Plans.dishRows(visit,vi)}
      </section>`).join('')}
    </div><nav class="taste-actions">
      <button data-atlas="${DiningAtlas.geo(r)?'nav':'searchshop'}" data-val="${id}">${icon('M3 11 21 3 13 21 11 13Z')}${DiningAtlas.geo(r)?'导航':'搜店'}</button>
      <button data-dining-favorite="${id}" aria-pressed="${!!p.favorite}">${icon('M6 4H18V21L12 17 6 21Z')}${p.favorite?'已收藏':'收藏'}</button>
      <a href="${url}">${icon('M7 3 21 12 7 21Z')}观看</a>
      <button data-atlas="share" data-val="${id}">${icon('M8 10 16 6M8 14 16 18 M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0')}分享</button>
    </nav>`;
    Plans.order(root,r);
    if(DiningAtlas.geo(r))DiningAtlas.mount(root.firstElementChild,r.id);
  }
  function renderDetail(){DiningAtlas.unmount();DiningAtlas.update(all(),store.personal);const r=find(activeId);if(!r)return;const p=store.personal[r.id]||{};
    const preview=samples.includes(r.id)&&r.visits.length&&r.visits[0].url;
    $('#view-restaurant').classList.toggle('sample-shop',!!preview);
    if(preview)return sampleDetail(r,p);
    $('#dining-detail').innerHTML=`<header class="dining-detail-head"><span class="dining-rating ${esc(r.sentiment)}">${labels[r.sentiment]}</span><h2>${esc(DiningPoints.displayName(r))}${r.branch?` · ${esc(r.branch)}`:''}</h2><p>${esc(meta(r))}</p><div class="dining-detail-actions"><button type="button" data-dining-favorite="${esc(r.id)}">${p.favorite?'♥ 已收藏':'♡ 收藏'}</button><button type="button" data-dining-edit>修改</button></div><nav class="dining-tabs" aria-label="餐厅信息">${[['reviews','逐菜点评'],['overview','概览'],['visit','到店信息']].map(([k,v])=>`<button type="button" data-dining-panel="${k}" aria-pressed="${panel===k}">${v}</button>`).join('')}</nav></header><div class="dining-detail-body">${panel==='overview'?`<h3>视频中测评的菜品</h3><p>${esc(r.dishes.join('、')||'原资料未明确')}</p><h3>推荐理由</h3><ul>${(r.pros.length?r.pros:['尚无明确推荐依据']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul><h3>需要留意</h3><ul>${(r.cons.length?r.cons:['原资料未明确']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p class="dining-muted">博主观点来自视频，本机个人备注与其分开保存。${r.reviewedAt?' 内容核对：'+esc(r.reviewedAt):' 尚待核对来源。'}</p>`:panel==='reviews'?`${r.visits.map(v=>`<article class="dining-review"><h3>${esc(v.title||'来源视频')}</h3><p>${esc(sourceDate(v.publishedAt))} · ${labels[v.sentiment]}${v.totalCost!=null?' · 当时整桌 ¥'+v.totalCost:''}</p><p>${esc(v.summary||'尚未补充总结')}</p>${renderReviewedDishes(v)}${v.evidence.filter(x=>typeof x==='string').length?`<details><summary>资料中的原文依据</summary>${v.evidence.filter(x=>typeof x==='string').map(x=>`<blockquote>${esc(x)}</blockquote>`).join('')}</details>`:''}<a href="${esc(videoHref(v))}" target="_blank" rel="noopener">查看原视频${Number.isInteger(v.sourceTimestampSeconds)?' · '+v.sourceTimestampSeconds+'秒处':''}</a><small>核对日期：${esc(v.reviewedAt||'待核对')}</small></article>`).join('')||'<p>个人新增记录，尚未关联可核实的原视频。</p>'}`:`<h3>${DiningPoints.area(r)?'位置线索':'具体分店'}</h3><p>${esc(DiningPoints.area(r)?locationLabel(r):r.city&&r.address?.includes(r.city)?r.address:[...new Set([r.province,r.city,r.district,r.address].filter(Boolean))].join(' ')||'地址尚未明确')}</p><p>${DiningPoints.evidence(r)?.merchantOnly?'携程商户参考位置 · 请核对入口':DiningPoints.building(r)?'仅定位至建筑或园区':r.addressVerified?'已确认分店地址':DiningPoints.candidate(r)?.lookupPending?'候选位置 · 分店待核对':DiningPoints.candidate(r)?.lookupPoiId?'已关联地图门店 · 请在地图确认路线':DiningPoints.candidate(r)?'参考地址 · 分店待核对':'分店信息尚未确认'}${r.addressVerifiedAt?' · 地址核对：'+esc(sourceDate(r.addressVerifiedAt)):''}</p><p>视频人均：${r.price===null?'未明确':`¥${r.price}/人（历史参考，非当前报价）`}</p><button type="button" data-dining-copy>复制地址</button><h3>我的记录</h3><label>用餐状态<select id="dining-visit-status"><option value="">尚未标记</option><option value="want"${p.status==='want'?' selected':''}>想去</option><option value="visited"${p.status==='visited'?' selected':''}>去过</option></select></label><label>个人备注<textarea id="dining-note" maxlength="3000" rows="4" placeholder="记下口味、排队和自己的体验">${esc(p.note||'')}</textarea></label><button class="primary-action" type="button" data-dining-save-note>保存个人记录</button>${r.id.startsWith('custom:')?'<button class="text-button danger" type="button" data-dining-delete>删除个人餐厅</button>':store.overrides.some(x=>x.id===r.id)?'<button class="text-button" type="button" data-dining-restore>恢复内置原版</button>':''}`}</div><p id="dining-detail-status" class="dining-status" role="status"></p>`;
    WJ.reading($('#dining-detail'),'.dining-reviewed-dishes','道菜');
    const body=$('#dining-detail .dining-detail-body');
    body.insertAdjacentHTML('afterbegin',DiningAtlas.detail(r));
    DiningAtlas.mount(body,r.id);
  }

  function renderReviewedDishes(v){return v.reviewedDishes?.length?`<h4>本次视频测评菜品</h4><ul class="dining-reviewed-dishes">${v.reviewedDishes.map(d=>`<li><strong>${esc(d.name)}</strong><span class="dining-rating ${esc(d.sentiment||'unknown')}">${labels[d.sentiment]||labels.unknown}</span><p>${esc(d.comment||'原视频未明确点评')}</p>${Number.isFinite(d.price)?`<small>视频历史价格：¥${esc(d.price)}${d.priceUnit?'/'+esc(d.priceUnit):'（计价单位未明确）'}</small>`:''}${Number.isInteger(d.sourceTimestampSeconds)?`<a href="${esc(videoHref({...v,sourceTimestampSeconds:d.sourceTimestampSeconds}))}" target="_blank" rel="noopener">查看 ${d.sourceTimestampSeconds} 秒处</a>`:''}</li>`).join('')}</ul>`:'<p class="dining-muted">此视频尚未整理逐菜点评；不根据整体评价推断每道菜。</p>';}
  function dishGroups(){return editor.reviewedDishVisits?.length?editor.reviewedDishVisits:[{visitIndex:0,reviewedDishes:editor.reviewedDishes||[]}];}
  function renderDishEditor(){return `<div class="dining-dish-editor"><h3>逐菜点评（按来源视频）</h3>${dishGroups().map(g=>`<fieldset data-dish-visit="${g.visitIndex}"><legend>来源视频 ${g.visitIndex+1}</legend>${g.reviewedDishes.map((d,i)=>`<div class="dining-dish-row" data-dish-index="${i}"><label>菜名<input data-dish-field="name" maxlength="300" value="${esc(d.name)}"></label><label>评价<select data-dish-field="sentiment">${Object.entries(labels).map(([v,l])=>`<option value="${v}"${d.sentiment===v?' selected':''}>${l}</option>`).join('')}</select></label><label>点评<textarea data-dish-field="comment" rows="3">${esc(d.comment||'')}</textarea></label><div class="dining-form-grid"><label>历史单价<input data-dish-field="price" type="number" min="0" step="0.01" value="${esc(d.price??'')}"></label><label>计价单位<input data-dish-field="priceUnit" placeholder="份、斤等；未知留空" value="${esc(d.priceUnit||'')}"></label><label>视频秒数<input data-dish-field="sourceTimestampSeconds" type="number" min="0" step="1" value="${esc(d.sourceTimestampSeconds??'')}"></label></div><button type="button" data-dish-remove="${i}" data-dish-visit-index="${g.visitIndex}">删除此菜品</button></div>`).join('')}<button type="button" data-dish-add="${g.visitIndex}">＋ 增加菜品点评</button></fieldset>`).join('')}</div>`;}
  function readDishEditor(form){return [...form.querySelectorAll('[data-dish-visit]')].map(group=>{const visitIndex=Number(group.dataset.dishVisit),old=dishGroups().find(g=>g.visitIndex===visitIndex);return {visitIndex,reviewedDishes:[...group.querySelectorAll('[data-dish-index]')].map(row=>{const original=old?.reviewedDishes[Number(row.dataset.dishIndex)]||{},value={...original};for(const input of row.querySelectorAll('[data-dish-field]')){const key=input.dataset.dishField;value[key]=['price','sourceTimestampSeconds'].includes(key)?(input.value===''?null:Number(input.value)):input.value;}if(['name','sentiment','comment','price','priceUnit','sourceTimestampSeconds'].some(k=>(value[k]??'')!==(original[k]??'')))value.evidence=[];return value;})};});}
  function readEditor(){const form=$('#dining-form');if(!form)return editor;const raw=Object.fromEntries(new FormData(form));return {...editor,...raw,place:editor.place,addressConfirmed:form.elements.addressConfirmed.checked,reviewedDishVisits:readDishEditor(form)};}
  function persistDraft(){if(!$('#dining-form'))return;editor=readEditor();const raw=D.normalizeDraft(editor);if(raw){raw.addressConfirmed=editor.addressConfirmed===true;localStorage.setItem(draftStorageKey,JSON.stringify(raw));}}
  function openEditor(record=null,payload=null){draftStorageKey=D.DRAFT_KEY+':'+(record?.id||'new');let saved=null;try{saved=JSON.parse(localStorage.getItem(draftStorageKey)||'null');}catch(_){}
    if(saved&&(!payload||!confirm('已有未完成的新餐厅草稿，是否用这次分享替换？取消将保留并打开原草稿。'))){editor=D.normalizeDraft(saved);}
    else if(payload){editor={name:payload.subject||'',sourceUrl:payload.sourceUrl||'',sourceText:[payload.sharedText,payload.ocrText].filter(Boolean).join('\n\n'),sentiment:'unknown'};}
    else if(record){editor={...record,editingId:record.id,price:record.price??'',dishes:record.dishes.join('\n'),pros:record.pros.join('\n'),cons:record.cons.join('\n'),sourceUrl:record.visits[0]?.url||'',evidence:record.visits[0]?.evidence||[],sourceText:record.sourceText||record.visits[0]?.summary||'',reviewedDishVisits:record.visits.map((v,visitIndex)=>({visitIndex,reviewedDishes:v.reviewedDishes||[]})),addressConfirmed:record.addressVerified,place:record.latitude!==null?record:null};}
    else editor=saved?{...D.normalizeDraft(saved),addressConfirmed:saved.addressConfirmed===true}:{sentiment:'unknown'};
    placeRequest='';editorPanel=0;aiResults=[];places=[];renderEditor();navigateTo('dining-editor');
  }
  function field(name,label,placeholder='',extra=''){return `<label>${label}<input name="${name}" value="${esc(editor[name]??'')}" placeholder="${esc(placeholder)}" ${extra}></label>`;}
  function area(name,label,placeholder=''){return `<label>${label}<textarea name="${name}" rows="4" maxlength="${name==='sourceText'?30000:3000}" placeholder="${esc(placeholder)}">${esc(editor[name]||'')}</textarea></label>`;}
  function renderEditor(){
    $('#dining-editor').innerHTML=`<nav class="dining-tabs" aria-label="收集步骤">${['店铺与地址','点评与菜品','来源与AI'].map((s,i)=>`<button type="button" data-dining-editor-panel="${i}" aria-pressed="${editorPanel===i}">${i+1}. ${s}</button>`).join('')}</nav><form id="dining-form" class="dining-form" novalidate><div class="dining-editor-scroll"><section${editorPanel!==0?' hidden':''}><div class="dining-form-grid">${field('name','店名','具体餐厅名称','maxlength="120" required')}${field('branch','分店','避免同名店混淆','maxlength="120"')}${field('province','省份','例如：广东省','maxlength="40"')}${field('city','城市（可选）','未知则留空，例如：广州市','maxlength="40"')}${field('district','区县','','maxlength="40"')}${field('cuisine','菜系或类型','','maxlength="60"')}</div>${field('address','详细地址','街道、门牌和商场楼层','maxlength="300"')}${window.YiCanAndroid?.hasDiningPlaces?.()?'<button type="button" data-poi-search>查找分店</button><div id="dining-places"></div>':''}<label class="dining-check"><input type="checkbox" name="addressConfirmed"${editor.addressConfirmed?' checked':''}>我已核对这是视频中的具体分店地址</label></section><section${editorPanel!==1?' hidden':''}><div class="dining-form-grid">${field('price','视频人均参考','未知则留空','type="number" min="0" max="100000" step="0.01"')}<label>博主评价<select name="sentiment">${Object.entries(labels).map(([v,l])=>`<option value="${v}"${editor.sentiment===v?' selected':''}>${l}</option>`).join('')}</select></label></div>${area('dishes','视频测评菜名汇总','每行一个；不是完整菜单')}${renderDishEditor()}${area('pros','优点与推荐理由','每行一条，保留原视频依据')}${area('cons','不足与提醒','每行一条，不根据标题猜测')}</section><section${editorPanel!==2?' hidden':''}>${field('sourceUrl','B站原视频链接','https://www.bilibili.com/video/...','type="url" maxlength="1000"')}${area('sourceText','字幕、文案或截图识别文字','链接不等于已取得视频内容；可粘贴资料后主动总结')}<p class="dining-muted">只会发送本次来源文字和链接，不发送收藏、位置或个人备注。AI草稿需你确认，缺失内容保持未知。</p><div class="dining-ai-actions"><button type="button" data-open-ai-settings>AI设置</button><button type="button" data-dining-ai>生成AI草稿</button><button type="button" data-dining-cancel-ai${!aiRequest?' hidden':''}>取消</button></div><div id="dining-ai-results">${aiResults.map((r,i)=>`<article class="dining-ai-result"><strong>${esc(r.name||'未明确店名')}</strong><p>${esc([r.city,r.address].filter(Boolean).join(' ')||'地址待核对')}</p><button type="button" data-dining-apply-ai="${i}">采用这份草稿，再核对</button></article>`).join('')}</div></section></div><p id="dining-editor-status" class="dining-status" role="status">${localStorage.getItem(draftStorageKey)?'已恢复上次草稿；停止输入后自动保存。':'内容只在点击保存后进入餐厅列表。'}</p><footer class="dining-editor-footer"><button type="button" data-dining-editor-prev${editorPanel===0?' disabled':''}>上一步</button><button type="button" data-dining-discard>丢弃草稿</button>${editorPanel<2?'<button class="primary-action" type="button" data-dining-editor-next>下一步</button>':'<button class="primary-action" type="submit">确认保存</button>'}</footer></form>`;
  }
  function editorMessage(text){const el=$('#dining-editor-status');if(el)el.textContent=text;}
  function saveEditor(){editor=readEditor();if(!editor.name?.trim()){editorPanel=0;renderEditor();editorMessage('请填写店名；原视频未明确城市时可以留空');return;}if(editor.price!==''&&editor.price!=null&&(!Number.isFinite(Number(editor.price))||Number(editor.price)<0||Number(editor.price)>100000)){editorPanel=1;renderEditor();editorMessage('人均请填写0至100000的数值，未知则留空');return;}if(editor.sourceUrl&&!D.sourceUrl(editor.sourceUrl)){editorMessage('请使用B站来源链接；其他资料可写在来源文字中');return;}
    for(const group of editor.reviewedDishVisits||[])for(const dish of group.reviewedDishes){if(!dish.name?.trim()||dish.price!=null&&(!Number.isFinite(dish.price)||dish.price<0)||dish.sourceTimestampSeconds!=null&&(!Number.isInteger(dish.sourceTimestampSeconds)||dish.sourceTimestampSeconds<0)){editorPanel=1;renderEditor();editorMessage('每条菜品须填写名称；价格须为非负数，视频位置须为非负整数秒。未知价格和时间请留空。');return;}}
    const existing=editor.editingId?find(editor.editingId):null;if(!editor.sourceUrl&&!existing?.visits?.length&&(editor.reviewedDishVisits||[]).some(g=>g.reviewedDishes.length)){editorPanel=2;renderEditor();editorMessage('逐菜点评需要对应的B站来源视频；请填写链接后保存，草稿会保留。');return;}const ref=existing?.id||`custom:${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
    const sameSource=existing?.visits[0]?.url===D.sourceUrl(editor.sourceUrl),sourceUnchanged=editor.sourceText===(existing?.sourceText||existing?.visits[0]?.summary||'');
    const firstVisit={...(sameSource?existing.visits[0]:{}),url:editor.sourceUrl,title:sameSource?existing.visits[0].title:'用户补充来源',evidence:editor.evidence||[],summary:sameSource&&sourceUnchanged?existing.visits[0].summary:editor.sourceText||'',sentiment:sameSource?existing.visits[0].sentiment:editor.sentiment,reviewedAt:sameSource&&sourceUnchanged?existing.visits[0].reviewedAt:''};
    const raw={...editor,id:ref,price:editor.price===''?null:editor.price,dishes:String(editor.dishes||'').split('\n'),pros:String(editor.pros||'').split('\n'),cons:String(editor.cons||'').split('\n'),addressVerified:editor.addressConfirmed===true,addressVerifiedAt:editor.addressConfirmed?(existing?.address===editor.address&&existing?.addressVerifiedAt?existing.addressVerifiedAt:new Date().toISOString()):'',locationSource:editor.place?.poiId?'https://www.amap.com/place/'+encodeURIComponent(editor.place.poiId):editor.place?existing?.locationSource||'':'',latitude:editor.place?.latitude??null,longitude:editor.place?.longitude??null,coordinateSystem:editor.place?'GCJ02':'',poiId:editor.place?.poiId||'',visits:editor.sourceUrl?[firstVisit,...(existing?.visits.slice(1)||[])]:(existing?.visits.slice(1)||[]),reviewedAt:''};
    for(const group of editor.reviewedDishVisits||[]){if(!editor.sourceUrl&&group.visitIndex===0)continue;const index=group.visitIndex-(editor.sourceUrl?0:1),visit=raw.visits[index];if(!visit)continue;const dishes=D.normalizeReviewedDishes(group.reviewedDishes);const unchanged=JSON.stringify(D.normalizeReviewedDishes(visit.reviewedDishes))===JSON.stringify(dishes);raw.visits[index]={...visit,reviewedDishes:dishes,reviewedAt:unchanged?visit.reviewedAt:'',dishReviewComplete:unchanged?visit.dishReviewComplete:false};}
    const normalized=D.normalizeRestaurant(raw);if(!normalized){editorMessage('无法保存，请检查内容');return;}
    const key=builtin.some(x=>x.id===ref)?'overrides':'restaurants';store[key]=[...store[key].filter(r=>r.id!==ref),normalized];saveStore();clearTimeout(draftTimer);localStorage.removeItem(draftStorageKey);editor={};$('#dining-editor').innerHTML='';activeId=ref;detailStack.set(state.navStack.length,{id:ref,panel});if(state.navStack[state.navStack.length-2]==='restaurant')goBackPage();else replaceCurrentView('restaurant');render();
  }
  function showStatus(text){message=text;render();}
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-filter-open')){$('#dining-home details').open=true;return;}
    if(b.hasAttribute('data-dining-pick')||b.dataset.fast||b.dataset.atlas==='author'){
      const filter=$('#dining-home details');if(filter)filter.open=false;

    }
    if(b.dataset.order){
      order=b.dataset.order;
      if(order==='city'&&DiningAtlas.isNear())DiningAtlas.leaveNearby();
      if(order==='distance'&&!DiningAtlas.hasLocation()){$('#dining-home').scrollTop=0;DiningAtlas.requestDistance();return;}
      else render();
      const root=$('#dining-home'),bar=root.querySelector('.visit-sort');
      if(bar&&root.scrollTop>0){root.scrollTop=0;root.scrollTop=bar.getBoundingClientRect().top-root.getBoundingClientRect().top;}
      return;
    }
    if(b.dataset.trip){
      const ref=b.dataset.trip,previous=store.personal[ref]||{};
      const dialog=document.createElement('dialog');
      dialog.className='trip-dialog';
      dialog.innerHTML='<form method="dialog"><strong>到店状态</strong>'+[['want','♡ 想去'],['visited','✓ 去过'],['','清除状态']].map(([key,name])=>
        '<button value="'+key+'" aria-pressed="'+(previous.status===key)+'">'+name+'</button>').join('')+'<button value="cancel">取消</button></form>';
      document.body.append(dialog);
      dialog.returnValue='cancel';
      dialog.onclose=()=>{
        dialog.remove();window.dispatchEvent(new Event("resize"));
        if(!['want','visited',''].includes(dialog.returnValue))return;
        store.personal[ref]={...previous,status:dialog.returnValue};
        saveStore();renderAll();
      };
      dialog.showModal();window.dispatchEvent(new Event("resize"));return;
    }
    if(b.hasAttribute('data-dining-new'))openEditor();
    if(b.hasAttribute('data-poi-search')){
      editor=readEditor();
      if(!editor.name.trim()||!editor.city.trim()){editorMessage('请先填写店名和城市');return;}
      places=[];$('#dining-places').replaceChildren();
      placeRequest='poi-'+Date.now();editorMessage('正在查找分店…');
      window.YiCanAndroid.searchDiningPlaces(placeRequest,[editor.name,editor.branch].filter(Boolean).join(' '),editor.city);
    }
    if(b.dataset.placeIndex!==undefined){
      const place=places[Number(b.dataset.placeIndex)];if(!place)return;
      editor={...readEditor(),place,addressConfirmed:false,address:place.address||'',city:place.city||editor.city,
        province:place.province||editor.province,district:place.district||''};
      renderEditor();persistDraft();editorMessage('核对候选地址，确认分店后再勾选并保存');
    }
    if(b.dataset.diningOpen)open(b.dataset.diningOpen);
    if(b.dataset.diningFavorite){const ref=b.dataset.diningFavorite;store.personal[ref]={...(store.personal[ref]||{}),favorite:!store.personal[ref]?.favorite};saveStore();if(state.view==='restaurant'){
      if(b.closest('.taste-actions')){b.setAttribute('aria-pressed',String(store.personal[ref].favorite));b.lastChild.textContent=store.personal[ref].favorite?'已收藏':'收藏';}
      else renderDetail();
    }else renderAll();}
    if(b.hasAttribute('data-note-toggle')){
      const extra=$('.shop-extra');extra.hidden=!extra.hidden;
      b.textContent=extra.hidden?'更多 ›':'收起';
    }
    if(b.dataset.diningPanel){panel=b.dataset.diningPanel;detailStack.set(state.navStack.length,{id:activeId,panel});renderDetail();}
    if(b.hasAttribute('data-dining-edit'))openEditor(find(activeId));
    if(b.dataset.dishAdd!==undefined){persistDraft();const groups=dishGroups();groups.find(g=>g.visitIndex===Number(b.dataset.dishAdd)).reviewedDishes.push({name:'',sentiment:'unknown',comment:''});editor.reviewedDishVisits=groups;renderEditor();persistDraft();}
    if(b.dataset.dishRemove!==undefined){persistDraft();const groups=dishGroups();groups.find(g=>g.visitIndex===Number(b.dataset.dishVisitIndex)).reviewedDishes.splice(Number(b.dataset.dishRemove),1);editor.reviewedDishVisits=groups;renderEditor();persistDraft();}
    if(b.hasAttribute('data-dining-copy')){const r=find(activeId),text=DiningPoints.area(r)?[r.name,locationLabel(r)].join(' '):[r?.city,r?.name,r?.branch,r?.address].filter(Boolean).join(' ');if(window.YiCanAndroid?.copyDiningAddress)window.YiCanAndroid.copyDiningAddress(text);else navigator.clipboard?.writeText(text);$('#dining-detail-status').textContent='地址已复制';}
    if(b.hasAttribute('data-dining-save-note')){store.personal[activeId]={...(store.personal[activeId]||{}),status:$('#dining-visit-status').value,note:$('#dining-note').value};saveStore();$('#dining-detail-status').textContent='个人记录已保存在本机';}
    if(b.hasAttribute('data-dining-delete')&&confirm('删除这家个人餐厅及其收藏和个人记录？')){store.restaurants=store.restaurants.filter(r=>r.id!==activeId);delete store.personal[activeId];saveStore();goBackPage();render();}
    if(b.hasAttribute('data-dining-restore')&&confirm('恢复内置餐厅信息？个人备注和收藏将保留。')){store.overrides=store.overrides.filter(r=>r.id!==activeId);saveStore();renderDetail();}
    if(b.hasAttribute('data-dining-reset')){order='city';DiningAtlas.reset();clearTimeout(searchTimer);filters={province:'',city:'',district:'',cuisine:'',query:'',budget:'all',sentiment:'all',nearby:false,saved:false};picks=[];message='';render();}
    if(b.hasAttribute('data-dining-pick')){$('#dining-home').scrollTop=0;picks=D.chooseRestaurants(DiningAtlas.matching(all()),filters,location,store.personal);showStatus(picks.length?'从当前条件内挑选，没有扩大范围':'没有符合当前条件的推荐店，请自行调整筛选');}
    if(b.hasAttribute('data-dining-close-picks')){picks=[];render();}
    if(b.hasAttribute('data-open-ai-settings')){persistDraft();if(window.YiCanAndroid?.openAiSettings)window.YiCanAndroid.openAiSettings();else{if(state.view==='dining-editor')editorMessage('AI设置只在Android版提供；网页版不会保存或请求Key');else setGlobalStatus('AI设置只在Android版提供');}}
    if(b.id==='collect-as-dining'){const data={subject:$('#collect-title').value,sourceUrl:$('#collect-url').value,sharedText:$('#collect-text').value};openEditor(null,data);}
    if(b.dataset.diningEditorPanel!==undefined){persistDraft();editorPanel=Number(b.dataset.diningEditorPanel);renderEditor();}
    if(b.hasAttribute('data-dining-editor-prev')||b.hasAttribute('data-dining-editor-next')){persistDraft();editorPanel=Math.max(0,Math.min(2,editorPanel+(b.hasAttribute('data-dining-editor-next')?1:-1)));renderEditor();}
    if(b.hasAttribute('data-dining-discard')&&confirm('丢弃当前探店草稿？')){clearTimeout(draftTimer);localStorage.removeItem(draftStorageKey);editor={};$('#dining-editor').innerHTML='';goBackPage();}
    if(b.hasAttribute('data-dining-ai')){persistDraft();if(!editor.sourceText?.trim()||editor.sourceText.trim().replace(/https?:\/\/\S+/g,'').length<20){editorMessage('请先补充字幕、文案或截图识别文字，不能只发送链接');return;}if(!window.YiCanAndroid?.summarizeDining){editorMessage('AI总结请在Android版配置自己的接口');return;}if(aiRequest)return;aiRequest='dining-'+Date.now();aiResults=[];window.YiCanAndroid.summarizeDining(aiRequest,editor.sourceText,editor.sourceUrl||'');renderEditor();editorMessage('等待确认发送，随后整理草稿…');}
    if(b.hasAttribute('data-dining-cancel-ai')){window.YiCanAndroid?.cancelDiningAi?.(aiRequest);aiRequest='';renderEditor();editorMessage('已取消，原始资料保留');}
    if(b.dataset.diningApplyAi!==undefined){persistDraft();const r=aiResults[Number(b.dataset.diningApplyAi)];if(r){editor={...editor,...Object.fromEntries(['name','branch','province','city','district','address','cuisine','sentiment'].map(k=>[k,r[k]||editor[k]||''])),price:r.price??'',dishes:(r.dishes||[]).join('\n'),pros:(r.pros||[]).join('\n'),cons:(r.cons||[]).join('\n'),evidence:r.evidence||[],place:null,addressConfirmed:false};editorPanel=0;renderEditor();persistDraft();editorMessage('已采用AI草稿；请核对店名、分店和评价，尚未保存');}}
  });
  document.addEventListener('input',e=>{if(e.target.closest('#dining-form')){if(['name','branch','province','city','district','address'].includes(e.target.name)){editor.place=null;placeRequest='';places=[];$('#dining-places')?.replaceChildren();const confirmInput=$('#dining-form').elements.addressConfirmed;if(confirmInput)confirmInput.checked=false;}if(['sourceText','sourceUrl'].includes(e.target.name)){editor.evidence=[];if(aiRequest)window.YiCanAndroid?.cancelDiningAi?.(aiRequest);aiRequest='';aiResults=[];$('#dining-ai-results')?.replaceChildren();const cancel=$('[data-dining-cancel-ai]');if(cancel)cancel.hidden=true;}clearTimeout(draftTimer);draftTimer=setTimeout(()=>{persistDraft();editorMessage('草稿已自动保存在本机');},500);}if(e.target.id==='dining-query'){clearTimeout(searchTimer);const value=e.target.value;searchTimer=setTimeout(()=>{filters.query=value;picks=[];render();},250);}});
  document.addEventListener('change',e=>{const map={'dining-province':'province','dining-city':'city','dining-district':'district','dining-cuisine':'cuisine','dining-budget':'budget','dining-sentiment':'sentiment'};const key=map[e.target.id];if(key){if(['city','province','district'].includes(key))DiningAtlas.reset();filters[key]=e.target.value;if(key==='province'){filters.city='';filters.district='';filters.cuisine='';}if(key==='city'){filters.district='';filters.cuisine='';}picks=[];message='';render();}if(e.target.closest('#dining-form'))persistDraft();});
  document.addEventListener('submit',e=>{if(e.target.id==='dining-form'){e.preventDefault();saveEditor();}});
  addEventListener('pagehide',()=>persistDraft());
  Object.assign(window.YiCanNative,{
    onDiningMapOpen(id){if(state.view==='taste')DiningAtlas.peek(id);else if(state.view!=='restaurant')open(id);},
    onDiningBounds(box){DiningAtlas.bounds(box);},
    onDiningMapPin(data){DiningAtlas.confirmNativePin(data);},
    onDiningLocation(result){DiningAtlas.located(result);},
    onDiningPlaces(data){
      if(!placeRequest||data?.requestId!==placeRequest||state.view!=='dining-editor')return;
      placeRequest='';places=data.places||[];editorMessage(data.message);
      const list=$('#dining-places');
      if(list)list.innerHTML=places.map((p,i)=>`<button type="button" data-place-index="${i}">${esc(p.name)} · ${esc(p.district)} ${esc(p.address)}</button>`).join('');
    },
    onDiningAiResult(result){if(result.requestId!==aiRequest)return;if(['awaiting_confirmation','processing'].includes(result.status)){editorMessage(result.message||'正在整理，请稍候…');return;}aiRequest='';persistDraft();aiResults=result.status==='success'&&Array.isArray(result.draft?.restaurants)?result.draft.restaurants:[];renderEditor();editorMessage(aiResults.length?'AI草稿已生成，请选择并逐项核对':result.message||'未能生成草稿，原始资料已保留');}
  });
  window.DiningApp={all,quick,card,refreshShop:renderDetail,
    pin(r){
      const normalized=D.normalizeRestaurant(r);
      if(!normalized||!AtlasCore.verified(normalized))throw Error('位置无效');
      const key=builtin.some(x=>x.id===r.id)?'overrides':'restaurants';
      const next={...store,[key]:[...store[key].filter(x=>x.id!==r.id),normalized]};
      localStorage.setItem(D.STORAGE_KEY,JSON.stringify(D.normalizeStore(next)));store=next;
    },personal:id=>store.personal[id]||{},render,onView(view){if(['taste','food-map','restaurant'].includes(view)||['taste','food-map','restaurant'].includes(lastView)){
      clearTimeout(searchTimer);
      DiningAtlas.onView(view,all(),store.personal);
    }
    if(lastView==='dining-editor'&&view!=='dining-editor'){persistDraft();if(placeRequest)window.YiCanAndroid?.cancelDiningPlaces?.();placeRequest='';if(aiRequest){window.YiCanAndroid?.cancelDiningAi?.(aiRequest);aiRequest='';}}if(view==='taste')render();if(view==='restaurant'){
      const previous=detailStack.get(state.navStack.length);
      if(lastView==='food-map'&&previous&&find(previous.id)){activeId=previous.id;panel=previous.panel;}
      renderDetail();
    }
    lastView=view;},openEditor,exportData(){persistDraft();const value=D.normalizeStore(store);value.drafts={};for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(D.DRAFT_KEY+':'))continue;try{const draft=D.normalizeDraft(JSON.parse(localStorage.getItem(key)));if(draft)value.drafts[key.slice(D.DRAFT_KEY.length+1)]=draft;}catch(_){}}return D.normalizeStore(value);},restoreData(value){store=D.normalizeStore(value);for(const [ref,draft] of Object.entries(store.drafts||{}))localStorage.setItem(D.DRAFT_KEY+':'+ref,JSON.stringify(draft));delete store.drafts;saveStore();render();},open};
  WJ.refreshView(state.view);
  if(state.view==='taste')render();
})();
