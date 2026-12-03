const test = require('node:test'), assert = require('node:assert/strict');
const { validateCoverage } = require('../tools/dining-coverage-policy.cjs');
function fixture() {
  const mids = [3546888255048212, 1462401621], bvs = ['BV1Uthv6fEKw', 'BV1dehw61EwH'];
  const evidence = [{ path: 'evidence/test.json', sha256: 'a'.repeat(64) }];
  const rows = mids.map((mid, i) => ({ id: 'suipo:' + bvs[i] + ':original', visits: [{ bvid: bvs[i], dishReviewComplete: true, reviewedDishes: [{ name: '视频菜品', sentiment: 'unknown', comment: '原片没有明确推荐态度', evidence }] }] }));
  const coverage = { scopeMode: 'all-public-uploads', scopeCutoff: '2026-12-03T23:59:59+08:00', catalogueComplete: true, complete: true, unresolvedGaps: [], accounts: mids.map(mid => ({ mid, declaredCount: 1, fetchedUniqueCount: 1 })), reviewedVideos: 2, reviewedRestaurants: 2, catalogueItems: mids.map((mid, i) => ({ bvid: bvs[i], authorMid: mid, publishedAt: '2026-11-01T00:00:00Z', status: 'reviewed', restaurantIds: [rows[i].id] })) };
  return { coverage, rows };
}
test('complete coverage accepts multiple restaurants for one video without counting it twice', () => {
  const { coverage, rows } = fixture(); const second = { ...rows[0], id: 'suipo:BV1Uthv6fEKw:second' }; rows.push(second); coverage.reviewedRestaurants++; coverage.catalogueItems[0].restaurantIds.push(second.id);
  assert.deepEqual(validateCoverage(coverage, rows), []);
});
test('selected forty, unresolved catalogue gaps and inaccessible videos cannot pass full publication', () => {
  for (const mutate of [c => { c.scopeMode = 'selected'; }, c => { c.unresolvedGaps.push('unknown missing item'); }, c => { c.catalogueItems[0].status = 'inaccessible'; }, c => { c.accounts[0].declaredCount++; }]) {
    const { coverage, rows } = fixture(); mutate(coverage); assert.ok(validateCoverage(coverage, rows).length);
  }
});
test('exclusions require reasons; reviews require complete per-dish evidence', () => {
  const { coverage, rows } = fixture(); rows[0].visits[0].reviewedDishes[0].evidence = []; assert.ok(validateCoverage(coverage, rows).length);
  const other = fixture(); other.coverage.catalogueItems[0].status = 'excluded'; other.coverage.catalogueItems[0].reason = ''; assert.ok(validateCoverage(other.coverage, other.rows).length);
});
