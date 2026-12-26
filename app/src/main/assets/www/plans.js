const Plans=(()=>{
  'use strict';
  const $=s=>document.querySelector(s),e=s=>escapeHtml(String(s??''));
  const key='weijue_plans_preview_v1';
  let prefs={history:[],defaults:{},fridge:[],ignore:true,menus:{}};
  try{Object.assign(prefs,JSON.parse(localStorage.getItem(key)))}catch{}
  function restore(data){
    if(!data||!Array.isArray(data.history))return;
    const strings=items=>Array.isArray(items)?items.filter(x=>typeof x==='string'):[];
    const seen=new Set(prefs.history.map(x=>x.date+x.id));
    for(const row of data.history){
      if(!row||!Number.isFinite(row.time)||![row.name,row.id,row.date].every(x=>typeof x==='string')||seen.has(row.date+row.id))continue;
      prefs.history.push({name:row.name,id:row.id,date:row.date,time:row.time});seen.add(row.date+row.id);
    }
    prefs.history.sort((a,b)=>b.time-a.time);
    prefs.fridge=[...new Set([...prefs.fridge,...strings(data.fridge)])];
    for(const [name,ref] of Object.entries(data.defaults||{}))if(typeof ref==='string'&&/^(custom|builtin):\d+$/.test(ref)&&!prefs.defaults[name])prefs.defaults[name]=ref;
    for(const [id,x] of Object.entries(data.menus||{}))if(x&&!prefs.menus[id]&&Number.isInteger(x.people)&&x.people>0&&x.people<=50)
      prefs.menus[id]={people:x.people,selected:strings(x.selected)};
    if(!prefs.cart&&typeof data.cart?.id==='string'&&Number.isInteger(data.cart.n)&&data.cart.n>0&&data.cart.n<=50)
      prefs.cart={id:data.cart.id,n:data.cart.n,checked:strings(data.cart.checked)};
    save();
  }
  const save=()=>localStorage.setItem(key,JSON.stringify(prefs));
  const sheet=(title,html)=>WJ.sheet(title,'<div class="plan">'+html+'</div>');
  const close=()=>WJ.closeSheet();
  const money=cents=>'¥'+Number((cents/100).toFixed(2));
  const unit=d=>d.priceUnit&&d.priceUnit!=='视频所示份量'?' · '+e(d.priceUnit):'';
  function total(list,people){
    const missing=list.filter(d=>!Number.isFinite(d.price)).length;
    const sum=list.reduce((n,d)=>n+(Number.isFinite(d.price)?Math.round(d.price*100):0),0);
    const label=missing?'已知小计':'参考合计';
    return (missing===list.length&&missing?'':label+' '+money(sum)+' · '+(missing?'已知':'')+'人均 '+money(sum/people))+(missing?'　'+missing+' 道未标价':'');
  }
  function share(text){
    if(window.YiCanAndroid?.shareDiningText&&text.length<=2000)return window.YiCanAndroid.shareDiningText(text);
    if(navigator.share)return navigator.share({text}).catch(()=>{});
    const t=document.createElement('textarea');t.value=text;$('#wj-sheet').append(t);t.select();document.execCommand('copy');
  }
  function mark(items,button){
    const date=new Date().toLocaleDateString('sv-SE');
    for(const x of items)if(!prefs.history.some(h=>h.date===date&&h.id===x.id))
      prefs.history.unshift({...x,date,time:Date.now()});
    save();button.textContent='今日已记';
  }
  const recentNames=()=>new Set(prefs.history.filter(h=>Date.now()-h.time<7*86400000).map(h=>h.name));
  function history(){
    sheet('饮食记录',prefs.history.map((h,i)=>`<div class="line"><span>${e(h.name)}<small>${e(h.date)} · ${h.id.startsWith('shop:')?'外食':'下厨'} · 共 ${prefs.history.filter(x=>x.id===h.id).length} 次</small></span><button data-remove-log="${i}">移除</button></div>`).join('')||'在首页或餐厅详情点击「今天吃了」即可记录');
    document.querySelectorAll('[data-remove-log]').forEach(b=>b.onclick=()=>{if(confirm('移除这条记录？')){prefs.history.splice(+b.dataset.removeLog,1);save();history();}});
  }
  function withDishes(r){
    const visits=r.visits.length?r.visits:[{url:'',reviewedDishes:[]}];
    if(visits.some(v=>v.reviewedDishes?.length))return visits;
    return visits.map((v,i)=>i?v:{...v,reviewedDishes:r.dishes.map(name=>({name,comment:'',sentiment:'unknown'}))});
  }
  function dishRows(visit,vi){
    return (visit.reviewedDishes||[]).map((d,i)=>{
      const s=d.sourceTimestampSeconds;
      let link='';
      if(Number.isInteger(s)&&visit.url){
        const u=new URL(visit.url);u.searchParams.set('t',s);
        link=`<a class="seek" href="${e(u.href)}">▷ ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}</a>`;
      }
      const attitude={recommended:'推荐',mixed:'有褒有贬',not_recommended:'不推荐',unknown:'未明确'}[d.sentiment];
      return `<article class="dish-line ${d.sentiment}"><h3><label><input type="checkbox" data-pick="${vi}-${i}"> ${e(d.name)}</label><em>${Number.isFinite(d.price)?money(d.price*100):'未标价'}</em></h3>
        <div class="line"><small>${attitude}${unit(d)}</small>${link}</div><p>${e(d.comment)}</p></article>`;
    }).join('')||'<small>暂无逐菜点评</small>';
  }
  function order(root,r){
    const stored=prefs.menus[r.id]||{selected:[],people:2};
    const rows=[...root.querySelectorAll('[data-pick]')].map(input=>{
      const [v,i]=input.dataset.pick.split('-'),visit=r.visits[v],d=visit.reviewedDishes[i];
      const id=JSON.stringify([visit.bvid,i,d.name,d.price]);
      input.checked=stored.selected.includes(id);
      input.onchange=update;
      return {input,d,id};
    });
    const picks=()=>rows.filter(x=>x.input.checked).map(x=>x.d);
    const button=root.querySelector('[data-menu]');
    if(!rows.length)button.closest('.order-tools').hidden=true;
    function update(){
      const list=picks();
      stored.selected=rows.filter(x=>x.input.checked).map(x=>x.id);
      prefs.menus[r.id]=stored;save();
      const price=list.reduce((sum,d)=>sum+Math.round((d.price||0)*100),0);
      button.textContent=list.length?`清单 · ${list.length} 道 ${list.every(d=>Number.isFinite(d.price))?money(price):'含未标价'}`:'点菜清单';
    }
    if(stored.selected.length)update();
    const like=root.querySelector('[data-liked]');
    like.onclick=()=>{
      const on=like.getAttribute('aria-pressed')!=='true';
      like.setAttribute('aria-pressed',on);like.textContent=on?'查看全部':'只看推荐';
      root.querySelectorAll('.dish-line').forEach(x=>x.hidden=on&&!x.classList.contains('recommended'));
      root.querySelectorAll('.tasting-head').forEach(h=>{h.parentElement.hidden=on&&!h.parentElement.querySelector('.recommended');});
      root.querySelector('.no-recs')?.remove();
      if(on&&!root.querySelector('.dish-line.recommended'))like.parentElement.insertAdjacentHTML('afterend','<p class="no-recs">这次没有明确推荐的菜品</p>');
    };
    root.querySelector('[data-log-shop]').onclick=ev=>mark([{id:'shop:'+r.id,name:r.name}],ev.currentTarget);
    button.onclick=()=>{
      const items=picks();
      if(!items.length)return sheet('点菜清单','勾选菜名前的小方框即可加入清单。选择会保存在本机。');
      sheet(r.name,stepper(stored.people,'人')+items.map(d=>`<p class="line">${e(d.name)}<b>${Number.isFinite(d.price)?money(d.price*100):'未标价'}${unit(d)}</b></p>`).join('')+
        '<strong id="bill"></strong><small>按视频所示份量与当时价格估算</small><div class="line"><button id="clear-cart">清空</button><button id="share-cart">分享清单</button></div>');
      counter(stored.people,n=>{stored.people=n;save();$('#bill').textContent=total(items,n);});
      $('#clear-cart').onclick=()=>{if(confirm('清空本店点菜清单？')){rows.forEach(x=>x.input.checked=false);update();close();}};
      $('#share-cart').onclick=()=>share([r.name+' · '+stored.people+'人',...items.map(x=>x.name+' '+(Number.isFinite(x.price)?money(x.price*100):'未标价')),total(items,stored.people),'按视频份量与历史价格估算'].join('\n'));
    };
  }
  const stepper=(n,label)=>`<div class="line"><button id="minus">−</button><b><span id="quantity">${n}</span> ${label}</b><button id="plus">＋</button></div>`;
  function counter(n,change){
    const draw=()=>{$('#quantity').textContent=n;change(n);};
    $('#minus').onclick=()=>{n=Math.max(1,n-1);draw();};
    $('#plus').onclick=()=>{n=Math.min(50,n+1);draw();};draw();
  }
  const spice=s=>/^(食用油|油|盐|食盐|水|清水|白糖|糖|生抽|老抽|酱油|醋|味精|料酒|胡椒粉|鸡精|淀粉|香油|葱|姜|蒜|大葱|生姜|大蒜)$/.test(s);
  function merge(lines){
    const groups=new Map();
    for(const x of lines){
      const m=x.amount.match(/^(\d+(?:\.\d+)?)\s*(g|克|千克|kg|个|只|勺|颗|毫升|ml|斤|两|根|块|片|条|枚)$/i);
      const u=m?m[2].toLowerCase().replace(/^g$/,'克').replace(/^ml$/,'毫升'):'';
      const id=JSON.stringify([x.name,u,!!x.optional]);
      if(!groups.has(id))groups.set(id,{id,name:x.name,unit:u,num:0,parts:[],note:x.note,optional:x.optional});
      const row=groups.get(id);
      if(m)row.num+=Number(m[1]);else row.parts.push(x.amount||'未注明');
    }
    return [...groups.values()].map(r=>({...r,amount:r.unit?Number(r.num.toFixed(3))+r.unit:r.parts.join(' + ')}));
  }
  function groceries(meal){
    const recipes=meal.filter(Boolean).map(x=>x.recipe);
    const id=recipes.map(Core.recipeRef).join('/');
    if(prefs.cart?.id!==id)prefs.cart={id,checked:[],n:2};
    const cart=prefs.cart;
    sheet('采购清单',stepper(cart.n,'人')+'<small>按各菜谱基础份数换算，未注明时原配方按 1 份计。勾选已有食材后分享剩余项。</small><div id="basket"></div><button id="send-list">分享待购清单</button>');
    counter(cart.n,n=>{
      if(n!==cart.n)cart.checked=[];
      cart.n=n;save();
      const rows=merge(recipes.flatMap(r=>r.ingredients.map(x=>({...x,amount:Core.scaleAmount(x.amount,n/Core.normalizeBaseServings(r.baseServings))}))));
      const name=r=>r.name+(r.optional?'（可选）':'');
      const item=r=>`<label class="line"><span><input type="checkbox" data-have="${e(r.id)}" ${cart.checked.includes(r.id)?'checked':''}> ${e(name(r))}</span><b>${e(r.amount)}</b></label>`;
      $('#basket').innerHTML=rows.filter(x=>!spice(x.name)).map(item).join('')+'<details><summary>常备调料</summary>'+rows.filter(x=>spice(x.name)).map(item).join('')+'</details>';
      $('#basket').onchange=()=>{cart.checked=[...document.querySelectorAll('[data-have]:checked')].map(x=>x.dataset.have);save();};
      $('#send-list').onclick=()=>share([n+' 人采购清单',...rows.filter(x=>!cart.checked.includes(x.id)).map(x=>name(x)+' '+x.amount)].join('\n'));
    });
  }
  function missing(r,have,ignore){
    return [...new Set(r.ingredients.filter(x=>!x.optional&&!(ignore&&spice(x.name))&&!have.includes(x.name)).map(x=>x.name))];
  }
  function fridge(){
    sheet('冰箱里有什么',`<form id="stock"><input aria-label="已有食材" placeholder="空格分隔，如 鸡蛋 番茄" value="${e(prefs.fridge.join(' '))}"><button>找菜</button></form>
      <div class="chips">${['鸡蛋','番茄','土豆','牛肉','豆腐','猪肉','青椒'].map(x=>'<button data-stock="'+x+'">'+x+'</button>').join('')}</div>
      <label><input type="checkbox" id="skip-spices" ${prefs.ignore?'checked':''}> 忽略常备调料</label><div id="ready"></div>`);
    const field=$('#stock input');
    function draw(){
      prefs.fridge=[...new Set(field.value.split(/[\s,，、]+/).filter(Boolean))];
      prefs.ignore=$('#skip-spices').checked;save();
      document.querySelectorAll('[data-stock]').forEach(b=>b.setAttribute('aria-pressed',String(prefs.fridge.includes(b.dataset.stock))));
      const rows=allRecipes().filter(r=>r.ingredients.some(x=>prefs.fridge.includes(x.name))).map(r=>({r,m:missing(r,prefs.fridge,prefs.ignore)})).sort((a,b)=>a.m.length-b.m.length);
      $('#ready').innerHTML=rows.length?rows.map(({r,m})=>`<button class="line" data-stock-ref="${e(Core.recipeRef(r))}">${e(r.name)}<small>${m.length?'差 '+e(m.join('、')):'可以直接做'}</small></button>`).join(''):'选择或输入已有食材，按菜谱原料名称匹配';
    }
    $('#stock').onsubmit=ev=>{ev.preventDefault();draw();};
    field.oninput=draw;$('#skip-spices').onchange=draw;
    document.querySelectorAll('[data-stock]').forEach(b=>b.onclick=()=>{
      const set=new Set(prefs.fridge),v=b.dataset.stock;
      if(set.has(v))set.delete(v);else set.add(v);
      field.value=[...set].join(' ');draw();
    });
    $('#ready').onclick=ev=>{const b=ev.target.closest('[data-stock-ref]');if(b){close();openRecipe(b.dataset.stockRef);}};
    draw();
  }
  function preferred(group){
    return group.find(r=>Core.recipeRef(r)===prefs.defaults[WeijueCore.dishKey(r)])||group[0];
  }
  function compare(rows,label){
    const names=[...new Set(rows.flatMap(r=>r.ingredients.map(x=>x.name)))];
    const values=[['用时',...rows.map(r=>Core.formatRecipeTime(r.time))],...names.map(name=>[name,...rows.map(r=>r.ingredients.filter(x=>x.name===name).map(x=>[x.amount,x.note,x.optional?'可选':''].filter(Boolean).join(' ')).join('、')||'—')])];
    const same=v=>new Set(v.slice(1)).size===1;
    const line=v=>'<tr>'+v.map(x=>'<td>'+e(x)+'</td>').join('')+'</tr>';
    return `<section class="matrix"><small>按原配方对照 · 横滑查看更多</small><div><table><thead><tr><th>做法</th>${rows.map((r,i)=>`<th>${e(label(r,i))}<button data-prefer="${e(Core.recipeRef(r))}">${prefs.defaults[WeijueCore.dishKey(r)]===Core.recipeRef(r)?'✓ 默认':'设为默认'}</button></th>`).join('')}</tr></thead><tbody>${values.filter(v=>!same(v)).map(line).join('')}</tbody></table></div><details><summary>相同项</summary>${values.filter(same).map(v=>'<p>'+e(v[0]+' · '+v[1])+'</p>').join('')||'无'}</details></section>`;
  }
  function quick(index){
    const ref=state.activeRecipe,r=findRecipe(ref);
    if(!r)return;
    const original=builtInRecipes.find(x=>!r.custom&&x.id===r.id)||r;
    const edits=r.ingredients.map(x=>({...x})),undo=[];
    const base=()=>original.ingredients.find(x=>x.name===edits[index]?.name);
    sheet('快速调整 · 原配方','<div id="quick-edit"></div>');
    const box=$('#quick-edit');
    function snapshot(){undo.push({items:edits.map(x=>({...x})),index});}
    function move(from,to){
      if(to===from||to<0||to>=edits.length)return;
      snapshot();edits.splice(to,0,edits.splice(from,1)[0]);index=to;draw();
    }
    function remove(i){
      if(edits.length<=1||!confirm('删除 '+edits[i].name+'？'))return;
      snapshot();edits.splice(i,1);index=Math.min(i,edits.length-1);draw();
    }
    function draw(){
      box.innerHTML=`<div class="fixed-edit"><div class="line"><b>${e(edits[index].name)}</b><button id="undo" ${undo.length?'':'disabled'}>撤销</button><button id="apply">保存</button></div>
        <input maxlength="160" aria-label="原配方用量" value="${e(edits[index].amount||'')}"><button id="reset-one" ${base()?'':'disabled'}>恢复原量 · ${e(base()?.amount||'未注明')}</button><small>长按左侧手柄拖动排序，左滑删除</small></div>
        ${edits.map((x,i)=>`<div class="line edit-row" data-idx="${i}"><button aria-label="长按排序" class="grip">☰</button><button aria-pressed="${i===index}">${e(x.name)} · ${e(x.amount)}</button><button aria-label="删除">×</button></div>`).join('')}`;
      const field=box.querySelector('input');
      field.onfocus=snapshot;
      field.oninput=()=>{edits[index].amount=field.value;$('#undo').disabled=false;box.querySelectorAll('.edit-row')[index].children[1].textContent=edits[index].name+' · '+field.value;};
      $('#reset-one').onclick=()=>{snapshot();edits[index].amount=base().amount||'';draw();};
      $('#undo').onclick=()=>{const old=undo.pop();edits.splice(0,edits.length,...old.items);index=old.index;draw();};
      $('#apply').onclick=()=>{
        if(edits.some(x=>String(x.amount||'').length>160))return alert('单项用量最多 160 字');
        const raw={...r,ingredients:edits};
        const list=r.custom?customRecipes:recipeOverrides,i=list.findIndex(x=>x.id===r.id);
        const next=r.custom?Core.normalizeImportedRecipe(raw,0,true):Core.normalizeRecipeOverride(raw,0);
        if(i<0)list.push(next);else list[i]=next;
        sanitizeAndPersist();close();renderRecipePage(findRecipe(ref));
      };
      box.querySelectorAll('.edit-row').forEach((row,i)=>{
        const [grip,select,del]=row.children;
        select.onclick=()=>{index=i;draw();field.blur();box.querySelector('input').focus();};
        del.onclick=()=>remove(i);
        let start,startY,drag=false,timer;
        row.onpointerdown=ev=>{
          start=ev.clientX;startY=ev.clientY;
          if(ev.target!==grip)return;
          grip.setPointerCapture(ev.pointerId);
          timer=setTimeout(()=>{drag=true;row.classList.add('dragging');},330);
        };
        row.onpointermove=ev=>{if(drag)row.style.transform='translateY('+(ev.clientY-startY)+'px)';};
        row.onpointercancel=()=>{clearTimeout(timer);drag=false;row.classList.remove('dragging');row.style.transform='';row.dataset.shift=0;};
        row.onpointerup=ev=>{
          const was=drag;row.onpointercancel();
          if(was){const target=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.edit-row');if(target)move(i,+target.dataset.idx);}
          else if(start-ev.clientX>65){ev.preventDefault();remove(i);}
        };
      });
    }
    draw();
  }
  function refresh(group,avoid,meal,full,only=-1){
    const recent=recentNames();
    const excluded=x=>avoid.some(term=>[x.name,...x.mainIngredients,...x.ingredients.flatMap(i=>[i.name,i.note]),...x.steps.map(s=>s[1])].some(v=>String(v||'').toLowerCase().includes(term.toLowerCase())));
    const candidates=WeijueCore.dishes(avoid.length?group.filter(x=>!excluded(x)):group).map(preferred);
    const keep=meal.filter((x,i)=>x&&(x.locked||only>=0&&i!==only)).map(x=>x.recipe);
    const build=pool=>WeijueCore.meal(pool,Core.recipeRef,[],meal,full);
    const available=build(candidates),freshRows=candidates.filter(r=>!recent.has(r.name)),fresh=build(freshRows);
    const eligible=WeijueCore.meal(group,Core.recipeRef,avoid,meal,false);
    const used=new Set(keep.map(r=>r.mainIngredients[0]));
    return available.map((row,i)=>{
      const old=meal[i],existing=old&&group.find(x=>Core.recipeRef(x)===old.key);
      if(existing&&eligible[i]?.key===old.key&&(old.locked||only>=0&&only!==i||!full&&!recent.has(existing.name)))return {...old,recipe:existing};
      const better=build(candidates.filter(r=>!recent.has(r.name)&&!used.has(r.mainIngredients[0])))[i];
      const result=[better,fresh[i],row].find(x=>x&&(!full||x.key!==old?.key))||fresh[i]||row;
      if(result)used.add(result.recipe.mainIngredients[0]);
      return result;
    });
  }
  if(typeof document!=='undefined')document.addEventListener('click',ev=>{
    const b=ev.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.quickAmount!=null)quick(+d.quickAmount);
    if(d.prefer){
      const r=findRecipe(d.prefer);
      prefs.defaults[WeijueCore.dishKey(r)]=d.prefer;save();openRecipe(d.prefer,'compare');
    }
    if('log' in d)history();
    if('fridge' in d)fridge();
    if(d.action==='favorite'||d.diningFavorite)window.YiCanAndroid?.feedback?.();
  });
  return {withDishes,restore,exportData:()=>prefs,order,dishRows,merge,missing,total,preferred,compare,groceries,refresh,mark,recentNames};
})();
if(typeof module!=='undefined')module.exports=Plans;
