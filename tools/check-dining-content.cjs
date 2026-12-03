const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=process.argv[2]||'E:/一餐/quality-assurance/dining',errors=[];
const {validateCoverage}=require('./dining-coverage-policy.cjs');
const coverage=JSON.parse(fs.readFileSync('docs/dining-coverage.json','utf8'));
const rows=fs.readFileSync('data/dining-reviewed.jsonl','utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
const context={window:{}};vm.runInNewContext(fs.readFileSync('app/src/main/assets/www/restaurants-suipo.js','utf8'),context);
if(JSON.stringify(rows)!==JSON.stringify(context.window.SUIPO_RESTAURANTS))errors.push('原始整理与应用资产不一致');
const ids=new Set(),bvids=new Set(),physicalRoot=fs.realpathSync(root),allowed=new Set([3546888255048212,1462401621]);
for(const row of rows){
 if(ids.has(row.id))errors.push('重复餐厅ID：'+row.id);ids.add(row.id);
 if(!row.name||!row.city||!Array.isArray(row.visits)||!row.visits.length)errors.push('缺少店名/城市/来源：'+row.id);
 if(row.addressVerified&&!row.address)errors.push('已核准地址为空：'+row.id);
 if((row.latitude!=null||row.longitude!=null)&&(!row.addressVerified||row.coordinateSystem!=='GCJ02'||!Number.isFinite(row.latitude)||!Number.isFinite(row.longitude)))errors.push('未核准坐标：'+row.id);
 for(const visit of row.visits||[]){
  bvids.add(visit.bvid);const prefix=row.id+':'+visit.bvid;
  if(!allowed.has(Number(visit.authorMid))||!visit.url?.includes('/video/'+visit.bvid+'/')||!visit.summary||!visit.reviewedAt)errors.push('未完成本人原视频核对：'+prefix);
  let source;try{source=JSON.parse(fs.readFileSync(path.join(root,'evidence',visit.bvid,'source.json'),'utf8'));if(source.bvid!==visit.bvid||Number(source.authorMid)!==Number(visit.authorMid)||Date.parse(source.publishedAt)>Date.parse(coverage.scopeCutoff))errors.push('原视频身份或日期不一致：'+prefix);}catch(_){errors.push('原视频元数据缺失：'+prefix);}
  const timestamps=[...(visit.reviewedDishes||[]).flatMap(d=>d.sourceTimestampSeconds==null?[]:[d.sourceTimestampSeconds]),...(visit.evidenceTimestampSeconds||[]),...(visit.sourceTimestampSeconds==null?[]:[visit.sourceTimestampSeconds])];
  if(source&&timestamps.some(n=>!Number.isInteger(n)||n<0||n>source.duration))errors.push('视频时间点越界：'+prefix);
  if(!visit.evidence?.length)errors.push('复核证据缺失：'+prefix);
  for(const evidence of [...(visit.evidence||[]),...(visit.reviewedDishes||[]).flatMap(d=>d.evidence||[])]){try{if(typeof evidence.path!=='string'||evidence.path.includes('..')||/^(?:[a-z]:|[/\\])/i.test(evidence.path))throw Error('path');const target=fs.realpathSync(path.join(root,evidence.path));if(!target.startsWith(physicalRoot+path.sep))throw Error('escape');const hash=crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');if(hash!==evidence.sha256)throw Error('hash');}catch(_){errors.push('证据路径/文件/哈希不一致：'+prefix+' '+evidence.path);}}
 }
}
errors.push(...validateCoverage(coverage,rows));
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log(JSON.stringify({reviewedVideos:bvids.size,restaurants:rows.length,verifiedAddresses:rows.filter(r=>r.addressVerified).length,verifiedPoints:rows.filter(r=>r.addressVerified&&r.latitude!=null).length,evidenceHashes:'passed'}));
