(function(root){
  'use strict';
  const authors={'3546888255048212':'特厨隋坡','1462401621':'特厨隋卞'};
  const verified=r=>!!(r?.addressVerified&&r.address&&r.coordinateSystem==='GCJ02'&&
    Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)&&Math.abs(r.latitude)<85.05&&
    Math.abs(r.longitude)<=180&&(r.latitude||r.longitude));
  function compact(r){
    const {id,name,branch,city,province,district,address,poiId}=r;
    return {id,name,branch,city,province,district,address,...(verified(r)?{poiId,
      latitude:r.latitude,longitude:r.longitude,coordinateSystem:'GCJ02',addressVerified:true}:{})};
  }
  // One pin per coordinate. Reviews, overrides and favorites always keep their own IDs.
  function pins(rows,position=r=>verified(r)?r:null){
    const groups=new Map();
    for(const r of rows){
      const p=position(r);
      if(!p)continue;
      const key=p.latitude+','+p.longitude;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(r);
    }
    return [...groups.values()];
  }
  function group(rows){
    const map=new Map();
    for(const r of rows){
      const city=r.city||'地区待确认';
      if(!map.has(city))map.set(city,[]);
      map.get(city).push(r);
    }
    return [...map].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'zh'));
  }
  function byAuthor(rows,mid){
    return mid?rows.filter(r=>r.visits.some(v=>mid==='blog'?!!authors[v.authorMid]:v.authorMid===mid)):rows;
  }
  // Match DiningLocationPolicy for device fixes and Android navigation. Leaflet uses WGS84.
  function gcj(lat,lng){
    if(lng<72.004||lng>137.8347||lat<0.8293||lat>55.8271)return [lat,lng];
    const x=lng-105,y=lat-35,s=n=>Math.sin(n*Math.PI),a=6378245,e=0.00669342162296594323;
    const wave=(20*s(6*x)+20*s(2*x))*2/3;
    const dy=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x))+wave+
      (20*s(y)+40*s(y/3)+160*s(y/12)+320*s(y/30))*2/3;
    const dx=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x))+wave+
      (20*s(x)+40*s(x/3)+150*s(x/12)+300*s(x/30))*2/3;
    const rad=lat*Math.PI/180,m=1-e*Math.sin(rad)**2;
    return [lat+dy*180*m*Math.sqrt(m)/(a*(1-e)*Math.PI),lng+dx*180*Math.sqrt(m)/(a*Math.cos(rad)*Math.PI)];
  }
  function wgs({latitude,longitude}){
    let lat=latitude,lng=longitude;
    for(let i=0;i<4;i++){
      const [x,y]=gcj(lat,lng);lat+=latitude-x;lng+=longitude-y;
    }
    return [lat,lng];
  }
  // POI-only references have no coordinates. AMap resolves them on the official place page.
  // Address-only routes never become restaurant markers, even after backup.
  function areaDestination(a){
    if(!a?.area||!a.city||a.coordinateSystem!=='GCJ02'||!Number.isFinite(a.latitude)||
       !Number.isFinite(a.longitude)||a.latitude<=0||a.latitude>=56||a.longitude<=72||a.longitude>=136)return null;
    // The route ends at the labelled area landmark, never at an inferred shop.
    const address=a.city+a.area;
    return {name:a.area+'（大致位置）',city:a.city,address,latitude:a.latitude,
      longitude:a.longitude,coordinateSystem:'GCJ02',addressVerified:true};
  }
  function doorDestination(clue){
    const d=clue?.door;
    if(!d?.address||!clue.city||!d.address.includes(clue.city)||
       (clue.district&&!d.address.includes(clue.district))||
       !Number.isFinite(d.latitude)||!Number.isFinite(d.longitude)||
       d.latitude<=0||d.latitude>=56||d.longitude<=72||d.longitude>=136)return null;
    return {name:d.address+'（仅门牌）',city:clue.city,address:d.address,latitude:d.latitude,
      longitude:d.longitude,coordinateSystem:'GCJ02',addressVerified:true};
  }
  function destination(r,clue,byAddress=false){
    if(!byAddress&&verified(r))return compact(r);
    if(!clue&&!byAddress)return compact(r);
    const city=r.city||r.province||'';
    const address=(r.address||'').replace(/[（(].*$/,'').trim();
    if(byAddress)return {name:address||r.name,city:address.includes(city)?'':city};
    const target={city,name:clue.place,address:clue.district||''};
    if(/^B[0-9A-Z]{9,15}$/.test(clue.lookupPoiId||''))target.lookupPoiId=clue.lookupPoiId;
    return target;
  }
  function webUrl(r){
    const host='https://uri.amap.com/',enc=encodeURIComponent;
    if(verified(r))return host+'navigation?to='+r.longitude+','+r.latitude+','+enc(r.name)+'&mode=car&coordinate=gaode&src=YiCan&callnative=0';
    if(/^B[0-9A-Z]{9,15}$/.test(r.lookupPoiId||''))return host+'poidetail?poiid='+r.lookupPoiId+'&src=YiCan&callnative=1';
    const query=[r.city||r.province,r.name,r.branch,r.address].filter(v=>v&&!/原片|待确认|线索|未明确/.test(v)).join(' ');
    return host+'search?keyword='+enc(query||r.name)+'&view=map&src=YiCan';
  }
  function nativePayload(rows,areaFor,city='',selectedId=''){
    const restaurants=[];
    for(const r of rows){
      const rough=!verified(r),p=rough?areaDestination(areaFor(r)):r;
      if(!p)continue;
      restaurants.push({id:r.id,name:[r.name,r.branch].filter(Boolean).join(' · ').slice(0,120),
        address:p.address,latitude:p.latitude,longitude:p.longitude,coordinateSystem:'GCJ02',
        addressVerified:true,approximate:rough});
    }
    return {city,selectedId,restaurants};
  }
  const api={nativePayload,authors,verified,compact,areaDestination,doorDestination,destination,pins,webUrl,group,byAuthor,gcj,wgs};
  if(typeof module!=='undefined')module.exports=api;
  else root.AtlasCore=api;
})(globalThis);
