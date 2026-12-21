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
  function pins(rows){
    const groups=new Map();
    for(const r of rows){
      if(!verified(r))continue;
      const key=r.latitude+','+r.longitude;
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
  function webUrl(r){
    const host='https://uri.amap.com/',enc=encodeURIComponent;
    if(verified(r))return host+'navigation?to='+r.longitude+','+r.latitude+','+enc(r.name)+'&mode=car&coordinate=gaode&src=YiCan&callnative=0';
    const query=[r.city||r.province,r.name,r.branch,r.address].filter(v=>v&&!/原片|待确认|线索|未明确/.test(v)).join(' ');
    return host+'search?keyword='+enc(query||r.name)+'&view=map&src=YiCan';
  }
  const api={authors,verified,compact,pins,webUrl,group,byAuthor,gcj,wgs};
  if(typeof module!=='undefined')module.exports=api;
  else root.AtlasCore=api;
})(globalThis);
