const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../app/src/main/assets/www/restaurant-core.js'),context={window:{}};
vm.runInNewContext(fs.readFileSync('app/src/main/assets/www/restaurants-suipo.js','utf8'),context);
const rows=Array.from(context.window.SUIPO_RESTAURANTS),coverage=JSON.parse(fs.readFileSync('docs/dining-coverage.json'));
test('development built-in records retain sources and honest unknown fields while full review is pending',()=>{
 assert.ok(rows.length>0);assert.equal(rows.length,coverage.includedRestaurants??coverage.reviewedRestaurants);
 const ids=new Set(),videos=new Set();for(const row of rows){assert.ok(!ids.has(row.id));ids.add(row.id);assert.ok(row.name);assert.equal(typeof row.city,'string');assert.ok(D.sentiments.includes(row.sentiment));
  const normalized=D.normalizeRestaurant(row);assert.ok(normalized);assert.ok(normalized.visits.length);
  for(const visit of row.visits){videos.add(visit.bvid);assert.ok([3546888255048212,1462401621].includes(Number(visit.authorMid)));assert.ok(visit.summary&&visit.reviewedAt);assert.ok(visit.url.includes(visit.bvid));}
  if(row.latitude!=null){assert.equal(row.addressVerified,true);assert.equal(row.coordinateSystem,'GCJ02');}
  if(row.price==null)assert.equal(normalized.price,null);
 }
 assert.equal(videos.size,coverage.includedVideos??coverage.reviewedVideos);assert.ok(new Set(rows.map(r=>r.city)).size>=5);
});
