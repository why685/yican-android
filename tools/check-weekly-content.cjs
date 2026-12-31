'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {reviewErrors, stableId, validEvidence} = require('./cunlv/review-policy.cjs');
const {validateSourceIdentity} = require('./dining-coverage-policy.cjs');
const ledger = require('../docs/weekly-20261215.json');
const nextLedger = require('../docs/weekly-20261227.json');
const freshLedger = require('../docs/weekly-20261228.json');
const historyLedger = require('../docs/laofangu-history.json');
const www = path.join(__dirname, '../app/src/main/assets/www');
const read = name => fs.readFileSync(path.join(www, name), 'utf8');
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const files = ['source.json','original-view-api.json','transcript-small.json','review-video.mp4','audio.m4a'];
const historicalAccounts = new Map([[3546888255048212,'特厨隋坡'],[1462401621,'特厨隋卞'],
  [3493079591946694,'特厨做饭_'],[419872064,'老饭骨'],[417298480,'村驴']]);

// The two archived batches predate the new cooking channel.
function accountsFor(batchLedger) {
  if(batchLedger.run.startsWith('history-'))return new Map([[419872064,'老饭骨']]);
  if (['20261215-154851','20261227'].includes(batchLedger.run)) return new Map(historicalAccounts);
  return new Map([...historicalAccounts,[686309549,'手艺人-隋坡']]);
}

// Exercise both production built-in lists without starting the UI or native services.
function loadBuiltins() {
  const ctx = vm.createContext({URL, document:{addEventListener(){}}});
  ctx.window = ctx;
  const scripts = [...read('index.html').matchAll(/<script src="\.\/([a-z0-9.-]+\.js)"><\/script>/g)].map(m => m[1]);
  for (const file of scripts) {
    let code = read(file);
    if (file === 'app.js') code = code.split('const escapeHtml')[0] + '\nwindow.loadedRecipes=builtInRecipes;';
    if (file === 'restaurant-ui.js') code = code.split('let store;')[0] + '\nwindow.loadedDining=builtin;})();';
    vm.runInContext(code, ctx, {filename:file, timeout:5000});
  }
  return JSON.parse(JSON.stringify({recipes:ctx.loadedRecipes, restaurants:ctx.loadedDining, batch:ctx.WEEKLY_20261215,nextBatch:ctx.WEEKLY_20261227,freshBatch:ctx.WEEKLY_20261228,historyRecipes:ctx.LAO_HISTORY}));
}

function validate(data) {
  validateBatch(data,ledger);
  validateBatch({...data,batch:data.nextBatch},nextLedger);
  validateBatch({...data,batch:data.freshBatch},freshLedger);
  const entries=[...ledger.entries,...nextLedger.entries,...freshLedger.entries];
  const archived=historyLedger.flatMap(l=>l.entries);
  const ids=new Set(archived.flatMap(e=>e.items.map(item=>item.id)));
  assert.equal(ids.size,data.historyRecipes.length);
  for(const batch of historyLedger){
    const wanted=new Set(batch.entries.flatMap(e=>e.items.map(item=>item.id)));
    validateBatch({...data,batch:{recipes:data.historyRecipes.filter(r=>wanted.has(r.id)),restaurants:[]}},batch);
  }
  entries.push(...archived);
  assert.equal(new Set(entries.map(x=>x.bvid)).size,entries.length);
}
function validateBatch({recipes, restaurants, batch},ledger) {
  assert.equal(new Set(recipes.map(r=>r.id)).size, recipes.length, '菜谱 ID 冲突');
  assert.equal(new Set(restaurants.map(r=>r.id)).size, restaurants.length, '餐厅 ID 冲突');
  const accounts = accountsFor(ledger);
  const byBV = new Map(ledger.entries.map(e=>[e.bvid,e]));
  assert.equal(byBV.size, ledger.entries.length);
  assert.deepEqual(new Set(ledger.sources.map(s=>s.mid)), new Set(accounts.keys()));
  for (const s of ledger.sources) {
    assert.equal(s.source, accounts.get(s.mid));
    assert.equal(s.seen, ledger.entries.filter(e=>e.authorMid===s.mid).length);
  }
  const records = new Map();
  for (const e of ledger.entries) {
    assert.match(e.bvid, /^BV[A-Za-z0-9]{10}$/);
    assert.equal(e.url, 'https://www.bilibili.com/video/'+e.bvid+'/');
    assert.equal(e.authorName, accounts.get(e.authorMid));
    const source = ledger.sources.find(s=>s.mid===e.authorMid);
    assert.ok(Date.parse(e.publishedAt)>=Date.parse(source.since) && Date.parse(e.publishedAt)<=Date.parse(source.latest));
    assert.ok(e.participants && e.reason && e.reviewedAt && e.reviewer);
    assert.ok(['reviewed','pending','excluded'].includes(e.status));
    if (e.status==='reviewed') assert.ok(e.items.length);
    if (e.status==='excluded') assert.equal(e.items.length,0);
    const loaded = recipes.filter(r=>r.video===e.url).map(r=>r.id);
    for (const r of restaurants) {
      for (const v of r.visits) if (v.bvid===e.bvid) loaded.push(r.id);
    }
    for(const book of batch.annual||[]) if(book.bvid===e.bvid)loaded.push(book.id);
    assert.deepEqual(loaded.sort(),e.items.map(x=>x.id).sort(),e.bvid);
    assert.ok(e.times.length && e.times.every(t=>Number.isInteger(t) && t>=0 && t<e.duration));
    assert.deepEqual(e.evidence.map(x=>x.path), files.map(f=>'evidence/'+e.bvid+'/'+f));
    assert.ok(e.evidence.every(validEvidence));
    for (const [index,item] of e.items.entries()) {
      if (index && item.kind==='recipe') assert.match(item.variant || '', /^[a-z0-9-]+$/);
      assert.equal(item.status,'reviewed-included');
      assert.ok(!records.has(item.id));
      records.set(item.id,{e,item});
    }
  }
  const take = (row,kind) => {
    const {e,item} = records.get(row.id);
    records.delete(row.id);
    assert.equal(item.kind,kind);
    assert.equal(item.name,row.name);
    assert.equal(item.sha256,digest(JSON.stringify(row)),e.bvid);
    return {e,item};
  };
  for (const r of batch.recipes) {
    const {e,item} = take(r,'recipe');
    assert.equal(r.source,e.authorName);
    assert.equal(r.video,e.url);
    assert.equal(recipes.filter(x=>x.video===r.video && x.name===r.name).length,1);
    assert.deepEqual(recipes.find(x=>x.id===r.id),r);
    if (r.source==='村驴') assert.equal(r.id,stableId(e.bvid + (e.items.indexOf(item)===0 ? '' : '#'+item.variant)));
    assert.deepEqual(reviewErrors({...e,...item},r),[]);
    assert.ok(r.provenance.kind==='video-reviewed' && r.provenance.reviewedAt===e.reviewedAt && r.provenance.url===e.url);
    assert.ok(r.ingredients.length && r.ingredients.every(i=>i.name.trim() && i.amount.trim()));
    assert.ok(r.tips.length && r.mainIngredients.length && r.steps.length && r.timeEstimated);
    for (const [title,detail,timer,t] of r.steps) {
      assert.ok(title && detail.length>3 && Number.isInteger(t) && t>=0 && t<e.duration);
      assert.ok(timer===null || (Number.isInteger(timer) && timer>0 && timer<=14400));
    }
  }
  if(ledger.archive){
    const shops=new Set(restaurants.map(r=>r.id));
    assert.deepEqual(batch.annual.map(b=>b.year),[2026,2025]);
    for(const book of batch.annual){
      if(book.bvid===ledger.archive.bvid){
        assert.equal(digest(JSON.stringify(book)),ledger.archive.sha256);
      }else{
        const {e}=take(book,'annual');
        assert.equal(e.bvid,book.bvid);
        assert.equal(e.duration,book.duration);
        assert.equal(e.publishedAt,book.publishedAt);
        assert.deepEqual(e.times,book.items.map(x=>x.at));
      }
      const rows=book.items.concat(book.extras);
      assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
      assert.ok(rows.every(r=>shops.has(r.id)&&Number.isInteger(r.at)&&r.at>=0&&r.at<book.duration));
      assert.ok(book.items.every((r,i)=>r.reason&&(!i||r.at>book.items[i-1].at)));
    }
  }
  for (const r of batch.restaurants) {
    const {e} = take(r,'restaurant');
    const loaded = restaurants.find(x=>x.id===r.id);
    assert.ok(loaded && loaded.name===r.name && loaded.visits.length===r.visits.length);
    for (const v of r.visits) {
      assert.equal(e.authorName,'特厨隋坡');
      assert.equal(v.bvid,e.bvid);
      assert.equal(v.url,e.url);
      assert.equal(v.authorMid,e.authorMid);
      assert.equal(v.publishedAt,e.publishedAt);
      assert.equal(v.reviewedAt,e.reviewedAt);
      assert.deepEqual(v.evidence,e.evidence);
      assert.deepEqual(v.evidenceTimestampSeconds,e.times);
      assert.ok(v.summary && v.dishReviewComplete && v.reviewedDishes.length);
      assert.deepEqual(loaded.visits.find(x=>x.bvid===e.bvid).reviewedDishes,v.reviewedDishes);
      assert.equal(restaurants.filter(x=>x.name===r.name && x.city===r.city && x.branch===r.branch &&
        x.visits.some(y=>y.bvid===v.bvid)).length,1);
      for (const d of v.reviewedDishes) {
        assert.ok(d.name && d.comment && d.sentiment && e.times.includes(d.sourceTimestampSeconds));
        assert.deepEqual(d.evidence,e.evidence.slice(3));
        assert.ok(d.price==null || (Number.isFinite(d.price) && d.price>=0));
      }
    }
  }
  assert.equal(records.size,0,'来源清单有未加载条目');
}

function verifyLocal(qa, ledger, extra) {
  const run = extra || path.join(qa,'weekly/runs',ledger.run);
  const json = file => JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  const queue = json(path.join(run,'queue.json'));
  assert.deepEqual(json(path.join(run,'sources.json')),extra ? ledger.scan : ledger.sources);
  assert.deepEqual(queue.map(x=>x.bvid),ledger.entries.map(x=>x.bvid));
  const root = fs.realpathSync(extra || path.join(qa,'dining'));
  for (const [i,e] of ledger.entries.entries()) {
    const q = queue[i];
    for (const key of ['authorMid','uploaderMid','authorName','url','publishedAt']) assert.equal(q[key],e[key],e.bvid);
    const paths = e.evidence.map(ref=>{
      const p = fs.realpathSync(path.join(root,ref.path));
      assert.ok(p.startsWith(root+path.sep) && fs.statSync(p).size>0);
      assert.equal(digest(fs.readFileSync(p)),ref.sha256,p);
      return p;
    });
    const s=json(paths[0]), api=json(paths[1]), a=api.data, t=json(paths[2]);
    assert.equal(api.code,0);
    assert.equal(a.owner.mid,e.uploaderMid);
    assert.equal(a.owner.name,e.authorName);
    assert.equal(e.authorMid,e.uploaderMid);
    assert.equal(s.authorMid,e.authorMid);
    assert.equal(s.authorName,e.authorName);
    assert.equal(s.url,e.url);
    assert.equal(s.title,a.title);
    assert.ok([1,3].includes(a.copyright) && a.videos===1 && a.pages[0].cid===e.cid);
    for (const key of ['bvid','cid','duration']) {
      assert.equal(a[key],e[key]);
      assert.equal(s[key],e[key]);
    }
    assert.equal(Date.parse(s.publishedAt),a.pubdate*1000);
    assert.equal(Date.parse(e.publishedAt),a.pubdate*1000);
    assert.equal(t.audioSha256,e.evidence[4].sha256);
    assert.ok(t.segments.length && Math.abs(t.duration-e.duration)<2);
    if (e.items.some(x=>x.kind==='restaurant')) assert.deepEqual(validateSourceIdentity(s,api,e.bvid,e.authorMid),[]);
  }
}

if (require.main===module) {
  const data=loadBuiltins();
  validate(data);
  const qa=process.argv[2] || 'E:/一餐/quality-assurance';
  verifyLocal(qa,ledger);
  const archiveRoot=process.env.WEIJUE_ARCHIVE_ROOT || path.join(path.parse(qa).root,'Codex');
  verifyLocal(qa,nextLedger,process.argv[3] || path.join(archiveRoot,'2026-12-27/味决补录'));
  verifyLocal(qa,freshLedger,process.argv[4] || path.join(archiveRoot,'2026-12-28/味决年度榜'));
  if(process.argv[5])verifyLocal(qa,historyLedger.at(-1),process.argv[5]);
  console.log(JSON.stringify({historyCount:data.historyRecipes.length,annualShops:data.freshBatch.annual.map(b=>b.items.length+b.extras.length),sources:ledger.entries.length+nextLedger.entries.length+freshLedger.entries.length, evidence:(ledger.entries.length+nextLedger.entries.length+freshLedger.entries.length)*files.length,
    recipes:data.recipes.length, restaurants:data.restaurants.length, weeklyRecipes:data.freshBatch.recipes.length+data.batch.recipes.length+data.nextBatch.recipes.length,
    weeklyRestaurants:data.batch.restaurants.length+data.nextBatch.restaurants.length}));
}
module.exports={loadBuiltins,validate,accountsFor,verifyLocal};
