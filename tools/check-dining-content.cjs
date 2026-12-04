const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=process.argv[2]||'E:/一餐/quality-assurance/dining',errors=[];
const {validateCoverage,validateSourceIdentity}=require('./dining-coverage-policy.cjs');
const coverage=JSON.parse(fs.readFileSync('docs/dining-coverage.json','utf8'));
const rows=fs.readFileSync('data/dining-reviewed.jsonl','utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
const context={window:{}};vm.runInNewContext(fs.readFileSync('app/src/main/assets/www/restaurants-suipo.js','utf8'),context);
if(JSON.stringify(rows)!==JSON.stringify(context.window.SUIPO_RESTAURANTS))errors.push('原始整理与应用资产不一致');
const ids=new Set(),bvids=new Set(),physicalRoot=fs.realpathSync(root),allowed=new Set([3546888255048212,1462401621]);
const evidenceCache=new Map();
function verifyEvidence(evidence,prefix){
 try{
  if(typeof evidence.path!=='string'||evidence.path.includes('..')||/^(?:[a-z]:|[/\\])/i.test(evidence.path))throw Error('path');
  const target=fs.realpathSync(path.join(root,evidence.path));if(!target.startsWith(physicalRoot+path.sep))throw Error('escape');
  if(!evidenceCache.has(target))evidenceCache.set(target,crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex'));
  if(evidenceCache.get(target)!==evidence.sha256)throw Error('hash');
 }catch(_){errors.push('证据路径/文件/哈希不一致：'+prefix+' '+evidence.path);}
}
for(const row of rows){
 if(ids.has(row.id))errors.push('重复餐厅ID：'+row.id);ids.add(row.id);
 if(!row.name||!Array.isArray(row.visits)||!row.visits.length)errors.push('缺少店名/来源：'+row.id);
 if(row.addressVerified&&!row.address)errors.push('已核准地址为空：'+row.id);
 if((row.latitude!=null||row.longitude!=null)&&(!row.addressVerified||row.coordinateSystem!=='GCJ02'||!Number.isFinite(row.latitude)||!Number.isFinite(row.longitude)))errors.push('未核准坐标：'+row.id);
 for(const visit of row.visits||[]){
  if(!/^BV[A-Za-z0-9]{10}$/.test(visit.bvid||'')){errors.push('原视频BV无效：'+row.id);continue;}
  bvids.add(visit.bvid);const prefix=row.id+':'+visit.bvid;
  if(!allowed.has(Number(visit.authorMid))||!visit.url?.includes('/video/'+visit.bvid+'/')||!visit.summary||!visit.reviewedAt)errors.push('未完成本人原视频核对：'+prefix);
  let source;try{source=JSON.parse(fs.readFileSync(path.join(root,'evidence',visit.bvid,'source.json'),'utf8'));if(source.bvid!==visit.bvid||Number(source.authorMid)!==Number(visit.authorMid)||Date.parse(source.publishedAt)>Date.parse(coverage.scopeCutoff))errors.push('原视频身份或日期不一致：'+prefix);}catch(_){errors.push('原视频元数据缺失：'+prefix);}
  const timestamps=[...(visit.reviewedDishes||[]).flatMap(d=>d.sourceTimestampSeconds==null?[]:[d.sourceTimestampSeconds]),...(visit.evidenceTimestampSeconds||[]),...(visit.sourceTimestampSeconds==null?[]:[visit.sourceTimestampSeconds])];
  if(source){try{const official=JSON.parse(fs.readFileSync(path.join(root,'evidence',visit.bvid,'original-view-api.json'),'utf8'));errors.push(...validateSourceIdentity(source,official,visit.bvid,visit.authorMid));if(source.jointUpload===true&&(visit.jointUpload!==true||Number(visit.uploaderMid)!==Number(source.uploaderMid)))errors.push('联合投稿主UP信息未保留：'+prefix);}catch(_){errors.push('原视频官方元数据缺失：'+prefix);}}
  if(source&&timestamps.some(n=>!Number.isInteger(n)||n<0||n>source.duration))errors.push('视频时间点须为非负整数且不超过片长：'+prefix);
  if(!visit.evidence?.length)errors.push('复核证据缺失：'+prefix);
  for(const evidence of [...(visit.evidence||[]),...(visit.reviewedDishes||[]).flatMap(d=>d.evidence||[])])verifyEvidence(evidence,prefix);
 }
}
for(const item of coverage.catalogueItems||[])if(item.status==='excluded'){
 if(!/^BV[A-Za-z0-9]{10}$/.test(item.bvid||'')){errors.push('排除项BV无效');continue;}
 if(!item.reason||!item.reviewedAt||!item.evidence?.length)errors.push('排除缺少复核原因/日期/证据：'+item.bvid);
 for(const evidence of item.evidence||[])verifyEvidence(evidence,'excluded:'+item.bvid);
 try{
  const folder=path.join(root,'evidence',item.bvid),source=JSON.parse(fs.readFileSync(path.join(folder,'source.json'),'utf8')),official=JSON.parse(fs.readFileSync(path.join(folder,'original-view-api.json'),'utf8'));
  errors.push(...validateSourceIdentity(source,official,item.bvid,item.authorMid));
  if(!Number.isFinite(Date.parse(source.publishedAt))||Date.parse(source.publishedAt)>Date.parse(coverage.scopeCutoff))errors.push('排除视频日期不符合范围：'+item.bvid);
 }catch(_){errors.push('排除视频原始身份材料缺失：'+item.bvid);}
}
errors.push(...validateCoverage(coverage,rows));
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log(JSON.stringify({reviewedVideos:bvids.size,restaurants:rows.length,verifiedAddresses:rows.filter(r=>r.addressVerified).length,verifiedPoints:rows.filter(r=>r.addressVerified&&r.latitude!=null).length,evidenceHashes:'passed'}));
