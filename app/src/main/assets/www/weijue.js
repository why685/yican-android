const WJ=(function WJUI(){
  'use strict';
  const model=window.WeijueCore, $=s=>document.querySelector(s), e=s=>escapeHtml(s);
  const svg=path=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  const lock=svg("M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3");
  const pin=svg("M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0");
  const key='yican_weijue_preferences_v1';
  let meal=[],spot,city,baseCity,avoid=[],searchTimer;
  function init(){
    try{
      const p=JSON.parse(localStorage.getItem(key));
      if(typeof p?.city==='string')baseCity=p.city;
      if(Array.isArray(p?.avoid))avoid=p.avoid.filter(x=>typeof x==='string'&&x.trim());
    }catch(_){}
    city=baseCity;
    $('#wj-search').addEventListener('input',()=>{
      clearTimeout(searchTimer);
      searchTimer=setTimeout(()=>{if(state.view==='search'){search();$('#wj-matches').scrollTop=0;}},250);
    });
    bindLock();
  }
  function savePreferences(){
    localStorage.setItem(key,JSON.stringify({city:baseCity,avoid}));
  }
  function bookmark(ref,saved,dining,name){
    const attrs=dining?`data-dining-favorite="${e(ref)}"`:`data-action="favorite" data-ref="${e(ref)}"`;
    return `<button class="wj-book" ${attrs} aria-pressed="${!!saved}" aria-label="${saved?'取消收藏':'收藏'}${e(name)}">${svg('M6 4Q6 3 7 3H17Q18 3 18 4V20L12 16 6 20Z')}</button>`;
  }
  function grouped(items,label,card,grid=false){
    return model.groups(items,label).map(([title,rows])=>`<section class="wj-group"><h2>${e(title)}</h2><div class="${grid?'wj-grid':''}">${rows.map(x=>card(x)).join('')}</div></section>`).join('');
  }
  function fast(view,value){
    document.querySelectorAll(`[data-view="${view}"] [data-fast]`).forEach(b=>b.setAttribute('aria-pressed',b.dataset.fast===value));
  }
  const cities=()=>[...new Set(DiningApp.all().map(r=>r.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  function home(refresh=false,onlySpot=false){
    const shops=DiningApp.all();
    if(!city)city=shops.find(r=>r.city&&r.sentiment==='recommended')?.city||'';
    if(!onlySpot){
      meal=Plans.refresh(allRecipes(),avoid,meal,refresh);
      drawMeal();
    }
    $('#wj-city').innerHTML=pin+e(city||'选城市')+' ⌄';
    const eaten=Plans.recentNames();
    const next=model.localSpot(shops.filter(r=>!eaten.has(r.name)),city,avoid,spot,refresh);
    spot=next&&(!refresh||spot?.key!==next.key)?next:model.localSpot(shops,city,avoid,spot,refresh);
    const card=$('#wj-spot');
    if(!spot){card.innerHTML='<button data-cities>当前条件下还没有推荐，换个城市 ›</button>';return;}
    const {shop:r,visit,dish}=spot;
    const date=new Date(visit.publishedAt);
    const published=Number.isFinite(+date)?date.toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})+' 发布':'';
    card.innerHTML=`<div class="wj-between"><button data-dining-open="${e(r.id)}">${e([r.name,r.branch].filter(Boolean).join(' · '))}</button>
      ${bookmark(r.id,DiningApp.personal(r.id).favorite,true,r.name)}</div>
      <small>${e([r.cuisine,published].filter(Boolean).join(' · '))}</small>
      <button class="wj-review" data-highlight="${r.visits.flatMap(v=>v.reviewedDishes||[]).indexOf(dish)}" data-dining-open="${e(r.id)}"><strong>${e(dish.name)}</strong><p>${e(dish.comment)}</p></button>`;
  }
  function drawMeal(){
    $('[data-ate]').textContent='今天吃了';
    $('#wj-meal').innerHTML=meal.map((row,i)=>{
      const role=`<span>${['主菜','配菜','汤羹'][i]}</span>`;
      if(!row)return `<div>${role}<small>暂无符合条件的菜谱</small></div>`;
      const {recipe:r,key:ref,locked}=row;
      return `<div class="${locked?'locked':''}">${role}
        <button data-course="${i}" aria-label="${e(r.name)}，${locked?'已锁定':'长按锁定'}">${e(r.name)}</button>
        ${locked?`<button data-unlock="${i}" aria-label="解除锁定">${lock}已锁定</button>`:`<small>${r.timeEstimated?'预计':'约'} ${Core.formatRecipeTime(r.time)}</small>`}
        ${locked?'':'<button class="swap" data-swap="'+i+'" aria-label="换一道">'+svg('M20 8A9 9 0 1 0 20 16M20 3V9H14')+'</button>'}
        ${bookmark(ref,favorites.includes(ref),false,r.name)}</div>`;
    }).join('');
  }
  function bindLock(){
    let timer,origin,consumeTap=false;
    const list=$('#wj-meal');
    function cancel(){clearTimeout(timer);origin=null;}
    // Android may synthesize a click on the replacement row after a long touch.
    list.addEventListener('click',ev=>{
      if(consumeTap&&ev.detail){ev.preventDefault();ev.stopImmediatePropagation();consumeTap=false;}
    },true);
    list.addEventListener('pointerdown',ev=>{
      consumeTap=false;
      cancel();
      const b=ev.target.closest('[data-course]');
      if(!b||!ev.isPrimary||ev.button!==0)return;
      const row=meal[b.dataset.course];
      if(row.locked)return;
      origin=ev;
      timer=setTimeout(()=>{
        if(row===meal[b.dataset.course]&&state.view==='home'){consumeTap=true;row.locked=true;drawMeal();}
        cancel();
      },460);
    });
    document.addEventListener('pointermove',ev=>{
      if(origin&&Math.hypot(ev.clientX-origin.clientX,ev.clientY-origin.clientY)>9){consumeTap=true;cancel();}
    });
    ['pointerup','pointercancel','visibilitychange'].forEach(k=>document.addEventListener(k,cancel));
    list.addEventListener('contextmenu',ev=>ev.preventDefault());
    list.addEventListener('keydown',ev=>{
      if(ev.key===' '&&ev.target.hasAttribute('data-course')){
        ev.preventDefault();meal[ev.target.dataset.course].locked=true;drawMeal();
      }
    });
  }
  function search(){
    const q=$('#wj-search').value.trim();
    const recipes=q?Core.searchRecipesByKeyword(allRecipes(),q).map(x=>x.recipe):favorites.map(findRecipe).filter(Boolean);
    const cards=recipeGroups(recipes);
    const shops=q?YiCanDining.filterRestaurants(DiningApp.all(),{query:q}):DiningApp.all().filter(r=>DiningApp.personal(r.id).favorite);
    const out=$('#wj-matches');
    out.innerHTML=`<div class="wj-between"><button data-result="foods">${q?'菜谱':'收藏的菜谱'} ${cards.length}</button>
      <button data-result="shops">${q?'餐厅':'收藏的餐厅'} ${shops.length}</button></div>
      <div class="wj-grid" id="foods">${cards.map(groupCard).join('')}</div>
      <div id="shops">${shops.map(r=>DiningApp.card(r)).join('')}</div>`+
      (recipes.length+shops.length?'':`<p>${q?'没有匹配结果':'输入关键词开始搜索'}</p>`);
  }
  function mine(){
    const row=(attr,title,count='')=>`<button class="wj-row" ${attr}>${title}<small>${e(count)}　›</small></button>`;
    $('#wj-mine').innerHTML=`<h2>我的食集</h2>`+
      [['favorites','收藏',favorites.length+DiningApp.all().filter(r=>DiningApp.personal(r.id).favorite).length],['recent','最近浏览',recent.length],['personal','自建菜谱',customRecipes.length],['inbox','收集箱',inbox.length]].map(([id,title,n])=>row(`data-shelf="${id}"`,title,n)).join('')+
      row('data-log','饮食记录')+row('data-fridge','冰箱食材')+'<h2>探店</h2>'+row('data-go="want"','想去的店')+row('data-go="visited"','去过的店')+
      row('data-cities','常住城市',baseCity||'未设置')+row('data-go="avoid"','不吃的食材',avoid.length||'未设置')+row('data-go="settings"','设置');
  }
  function refreshView(view){
    const title=$('#wj-title');
    title.innerHTML=({discover:'灶上烟火',taste:'人间风味'})[view]||'<img src="./favicon.svg" alt="">味决';
    title.classList.toggle('wj-brand',view==='home');
    if(!window.DiningApp)return;
    if(view==='home')home();
    if(view==='mine')mine();
    if(view==='search')search();
    if(['want','visited','savedshops'].includes(view)){
      const rows=DiningApp.all().filter(r=>view==='savedshops'?DiningApp.personal(r.id).favorite:DiningApp.personal(r.id).status===view);
      $(`[data-view="${view}"] .section-shell`).innerHTML=rows.map(r=>DiningApp.card(r)).join('')||'<p>暂无记录</p>';
    }
    if(view==='avoid'){
      $('[data-view="avoid"] .section-shell').innerHTML=`<p>仅影响首页推荐，按已知食材和文字匹配，过敏原请另行确认。</p>
        <form id="wj-add"><input required maxlength="24" placeholder="例如 香菜" aria-label="不吃的食材"><button>添加</button></form>
        ${avoid.map((x,i)=>`<button data-remove="${i}">${e(x)} ×</button>`).join('')}`;
    }
  }
  function sheet(title,body){
    const box=$('#wj-sheet');
    box.innerHTML=`<div class="wj-between"><h2 id="wj-sheet-title">${e(title)}</h2><button data-dismiss>收起</button></div>${body}`;
    box.showModal();
    box.scrollTop=0;
  }
  function closeSheet(){
    if(WJPicker.close())return true;
    const box=$('#wj-sheet');
    if(!box.open)return false;
    box.close();return true;
  }
  function reading(root,selector,unit){
    const lists=root.querySelectorAll(selector);
    if(!lists.length)return;
    const items=[...root.querySelectorAll(selector+' > li')];
    const tools=document.createElement('div');
    tools.className='wj-between wj-reading';
    tools.innerHTML=`<button data-directory>☷ 目录 · ${items.length} ${unit}</button><button data-fold>全部折叠</button>`;
    (root.querySelector('.dining-detail-body')||lists[0].parentElement).prepend(tools);
    items.forEach((item,i)=>{
      const title=item.querySelector('strong');
      const details=document.createElement('details'),summary=document.createElement('summary');
      details.open=true;
      summary.textContent=`${i+1}　${title.textContent}`;
      title.remove();
      details.append(summary,...item.childNodes);
      item.append(details);
      details.addEventListener('toggle',()=>{
        tools.lastElementChild.textContent=root.querySelector('details.wj-block[open]')?'全部折叠':'全部展开';
      });
      details.className='wj-block';
    });
  }
  const targets=()=>[...document.querySelectorAll('.page-view.active .wj-group, .page-view.active .detail-panel:not([hidden]) .wj-block, .page-view.active .dining-detail-body .wj-block')];
  document.addEventListener('submit',ev=>{
    if(ev.target.id!=='wj-add')return;
    ev.preventDefault();
    const x=ev.target.querySelector('input').value.trim();
    if(x&&!avoid.includes(x)){avoid.push(x);savePreferences();refreshView('avoid');}
  });
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.highlight!=null)requestAnimationFrame(()=>requestAnimationFrame(()=>{
      document.querySelectorAll('#dining-detail .wj-block, #dining-detail .dish-line')[+d.highlight]?.scrollIntoView({block:'start'});
    }));
    if('swap' in d){meal=Plans.refresh(allRecipes(),avoid,meal,true,+d.swap);drawMeal();}
    if('buy' in d)Plans.groceries(meal);
    if('ate' in d)Plans.mark(meal.filter(Boolean).map(x=>({id:x.key,name:x.recipe.name})),b);
    if('nextSpot' in d)home(true,true);
    if(d.course!=null)openRecipe(meal[d.course].key);
    if(d.unlock!=null){meal[d.unlock].locked=false;drawMeal();}
    if(d.shelf){state.libraryTab=d.shelf;state.viewScroll.library=0;navigateTo('library');}
    if(d.remove!=null){avoid.splice(+d.remove,1);savePreferences();refreshView('avoid');}
    if(d.fast){
      if(state.view==='taste')DiningApp.quick(d.fast);
      else{
        state.fast=d.fast;state.time=d.fast==='short'?'30':'all';
        state.cuisines=[];state.category=state.ingredient='all';els.time.value=state.time;
        state.query=els.input.value='';els.searchClear.hidden=true;
        clearTimeout(state.searchTimer);renderDiscover();viewScrollContainer('discover').scrollTop=0;
      }
    }
    if(d.result)$('#'+d.result).scrollIntoView({block:'start'});
    if('dismiss' in d)closeSheet();
    if('cities' in d){
      const mineView=state.view==='mine';
      const options=cities().map(x=>({label:x,value:x}));
      WJPicker.open({title:mineView?'设置常住城市':'切换城市',options,selected:[mineView?baseCity:city],
        pin:!mineView&&city&&city!==baseCity?'将'+city+'设为常住城市':'',
        apply([value],pin){
          city=value;
          if(mineView||pin){baseCity=city;savePreferences();}
          if(mineView)mine();else home(false,true);
        }});
    }
    if('fold' in d){
      const open=!targets().some(el=>el.open);
      targets().forEach(el=>el.open=open);
    }
    if(d.mapTop==='1'){$('#dining-home').scrollTo({top:0,behavior:'smooth'});return;}
    if('directory' in d){
      const rows=targets();
      sheet(({taste:'城市目录',discover:'食材目录'})[state.view]||'目录',
        rows.map((el,i)=>`<button class="wj-row" data-jump="${i}">${e(el.firstElementChild.textContent)}<small>›</small></button>`).join('')||'<p>暂无结果</p>');
    }
    if(d.jump!=null){
      const el=targets()[d.jump];
      closeSheet();
      if(!el)return;
      if(el.tagName==='DETAILS')el.open=true;
      el.scrollIntoView({block:'start'});
    }
  });
  return {sheet,init,refreshView,fast,bookmark,grouped,reading,closeSheet,roll:()=>home(true)};
})();
