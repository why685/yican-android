'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
function build(names, matches, regions){
  const index=Object.create(null);
  for(const name of names){
    const hits=matches[name];
    assert.ok(Array.isArray(hits),'未完成查询 '+name);
    const byRegion=new Map();
    for(const [id,region,category,title,dish] of hits){
      if(!region || !title)continue;
      assert.ok(regions.includes(region),region);
      assert.match(id,/^[0-9a-f]{24}$/);
      // The catalogue normalizes a few spelling variants. Never use fuzzy substring hits.
      if(name.replaceAll('熘','溜')!==dish.replaceAll('熘','溜'))continue;
      const row={region,id,title,category:category||'',dish};
      const previous=byRegion.get(region);
      if(!previous || (!previous.category && row.category))byRegion.set(region,row);
    }
    if(byRegion.size)index[name]=[...byRegion.values()].sort((a,b)=>a.region.localeCompare(b.region,'zh-CN'));
  }
  return index;
}
if(require.main===module){
  const dir=process.argv[2];
  const names=read(path.join(dir,'names.json'));
  const result=build(names,read(path.join(dir,'by-name.json')),read(path.join(dir,'filters.json')).cuisines);
  const rows=Object.values(result).flat();
  const output=path.join(__dirname,'../app/src/main/assets/www/cookbook-index.js');
  fs.writeFileSync(output,'// https://laocp.tech/ · public catalogue metadata, one reference per dish and cuisine.\nwindow.WJ_COOKBOOK = '+JSON.stringify(result,null,2)+';\n');
  console.log({searched:names.length,matched:Object.keys(result).length,refs:rows.length,regions:new Set(rows.map(row=>row.region)).size});
}
module.exports={build};
