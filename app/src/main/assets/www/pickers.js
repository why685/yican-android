const WJPicker=(()=>{
  'use strict';
  let box;
  const labels={
    'category-filter':'选择荤素','ingredient-filter':'主要食材','time-filter':'烹饪时间',
    'editor-category':'菜谱分类','editor-difficulty':'烹饪难度','dining-visit-status':'到店状态',
    'dining-province':'选择省份','dining-city':'选择城市','dining-district':'选择区县',
    'dining-cuisine':'餐厅分类','dining-budget':'人均预算','dining-sentiment':'博主评价'
  };
  const titleOf=s=>labels[s.id]||s.getAttribute('aria-label')||(s.dataset.dishField?'菜品评价':'整体评价');
  function close(){
    if(!box?.open)return false;
    box.close();
    return true;
  }
  function open({dining=false,title,options,selected=[],apply,count,pin,unit='道'}){
    if(!box||box.open)return;
    const e=escapeHtml;
    let multiple=!!count&&selected.length>1;
    const draft=new Set(selected);
    const searchable=!dining&&!count&&options.length>16;
    const longest=options.reduce((n,x)=>Math.max(n,x.label.length),1);
    const columns=dining||count?4:Math.min(Math.max(options.length,1),longest>10?1:longest>5?2:longest>3?3:4);
    box.innerHTML=`<div class="pk-handle"></div>
      <div class="pk-head"><button type="button" data-pk="cancel">取消</button><h2 id="pk-title">${e(title)}</h2>
      ${count?'<button type="button" data-pk="mode"></button>':'<span></span>'}</div>
      ${searchable?'<input type="search" autocomplete="off" placeholder="输入关键词查找" aria-label="查找选项">':''}
      ${pin?`<button type="button" class="pk-pin" data-pk="pin">${e(pin)}</button>`:''}
      <div class="pk-grid" style="--columns:${columns}">
      ${options.map((x,i)=>`<button type="button" data-i="${i}" ${x.disabled?'disabled':''}>${e(x.label)}${x.count!=null?`<small>${x.count} ${e(unit)}</small>`:''}</button>`).join('')}
      <p hidden>没有匹配的选项</p></div>
      ${count?'<div class="pk-foot"><button data-pk="reset">重置</button><button data-pk="apply" aria-live="polite"></button></div>':''}`;
    const grid=box.querySelector('.pk-grid'), buttons=[...grid.querySelectorAll('button')];
    if(dining){
      grid.classList.add('shop-categories');
      const firstType=options.findIndex(x=>x.value&&!window.YiCanDining.regionNames.includes(x.value));
      buttons[0].textContent='全部';
      if(firstType!==1&&options.length>1)buttons[0].insertAdjacentHTML('beforebegin','<b>地方菜系</b>');
      if(firstType>0)buttons[firstType===1?0:firstType].insertAdjacentHTML('beforebegin','<b>餐饮类型</b>');
    }
    const mode=box.querySelector('[data-pk=mode]'),foot=box.querySelector('.pk-foot');
    const search=box.querySelector('input');
    function refresh(){
      buttons.forEach((b,i)=>{
        const v=options[i].value;
        b.setAttribute('aria-pressed',count&&!v?!draft.size:draft.has(v));
        if(count&&v)b.disabled=!options[i].count&&!draft.has(v);
      });
      if(count){
        mode.textContent=multiple?'单选':'多选';
        foot.hidden=!multiple;
        if(multiple){
          const total=count([...draft]);
          foot.lastElementChild.textContent='查看 '+total+' 道菜';
          foot.lastElementChild.disabled=!total&&draft.size>0;
        }
      }
    }
    if(search)search.oninput=()=>{
      const q=search.value.trim().toLowerCase();
      buttons.forEach((b,i)=>b.hidden=!options[i].label.toLowerCase().includes(q));
      grid.querySelector('p').hidden=buttons.some(b=>!b.hidden);
      grid.scrollTop=0;
    };
    function finish(values,saveCity=false){
      close();
      apply(values,saveCity);
    }
    box.onclick=event=>{
      if(event.target===box){
        const r=box.getBoundingClientRect();
        if(event.clientY<r.top||event.clientX<r.left||event.clientX>r.right)close();
        return;
      }
      const b=event.target.closest('button');
      if(!b||b.disabled)return;
      const {pk,i}=b.dataset;
      if(pk==='cancel')return close();
      if(pk==='pin')return finish(selected,true);
      if(pk==='apply')return finish([...draft]);
      if(pk==='mode'){
        multiple=!multiple;
        if(!multiple&&draft.size>1)draft.clear();
      }
      if(pk==='reset')draft.clear();
      if(i!=null){
        const v=options[i].value;
        if(!multiple)return finish(count&&!v?[]:[v]);
        if(!v)draft.clear();
        else if(draft.has(v))draft.delete(v);
        else draft.add(v);
      }
      refresh();
    };
    refresh();
    box.showModal();
    grid.scrollTop=0;
    if(!count)grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }

  // Keep the select as the form value so edits, drafts and cascades use their normal handlers.
  const triggers=new WeakMap();
  function update(select){
    let trigger=triggers.get(select);
    if(!trigger){
      trigger=document.createElement('button');
      trigger.type='button';
      trigger.className='pk-trigger'+(select.matches('.version-picker')?' pk-version':'');
      trigger.setAttribute('aria-haspopup','dialog');
      trigger.onclick=()=>open({
        dining:select.id==='dining-cuisine',title:titleOf(select),selected:[select.value],
        options:[...select.options].map(x=>({value:x.value,label:x.label,disabled:x.disabled})),
        apply([v]){
          if(select.value===v||!select.isConnected)return;
          select.value=v;
          update(select);
          for(const type of ['input','change'])select.dispatchEvent(new Event(type,{bubbles:true}));
        }
      });
      select.hidden=true;
      select.before(trigger);
      triggers.set(select,trigger);
    }
    const value=select.selectedOptions[0]?.label||titleOf(select);
    if(trigger.textContent!==value)trigger.textContent=value;
    trigger.setAttribute('aria-label',titleOf(select)+'，'+value);
    trigger.disabled=select.disabled;
  }
  function sync(root){root?.querySelectorAll('select').forEach(update);}
  function init(){
    box=document.createElement('dialog');
    box.id='wj-picker';
    box.setAttribute('aria-labelledby','pk-title');
    document.body.append(box);
    sync(document);
    document.addEventListener('change',ev=>{if(ev.target.matches('select'))update(ev.target);},true);
    new MutationObserver(changes=>{
      for(const change of changes){
        if(change.target.closest('#wj-picker'))continue;
        if(change.target.matches('select')){update(change.target);continue;}
        for(const node of change.addedNodes){
          if(node.nodeType!==1||!node.isConnected)continue;
          if(node.matches('select'))update(node);
          else if(node.childElementCount)sync(node);
        }
      }
    }).observe(document.body,{childList:true,subtree:true});
  }
  return {init,open,close,sync};
})();
