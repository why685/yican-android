const test = require('node:test'), assert = require('node:assert/strict');
const { validateCoverage, validateSourceIdentity } = require('../tools/dining-coverage-policy.cjs');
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
  for (const mutate of [c => { c.scopeMode = 'selected'; }, c => { c.unresolvedGaps.push('unknown missing item'); }, c => { c.catalogueItems[0].status = 'inaccessible'; }, c => { c.accounts[0].declaredCount++; }, c => { c.publicationBlocked = true; }, c => { c.videoReviewComplete = false; }, c => { c.perDishReviewComplete = false; }]) {
    const { coverage, rows } = fixture(); mutate(coverage); assert.ok(validateCoverage(coverage, rows).length);
  }
});
test('exclusions require reasons; reviews require complete per-dish evidence', () => {
  const { coverage, rows } = fixture(); rows[0].visits[0].reviewedDishes[0].evidence = []; assert.ok(validateCoverage(coverage, rows).length);
  const other = fixture(); other.coverage.catalogueItems[0].status = 'excluded'; other.coverage.catalogueItems[0].reason = ''; assert.ok(validateCoverage(other.coverage, other.rows).length);
});

test('explicitly approved public snapshot preserves unknown identities without skipping any known video', () => {
  const { coverage, rows } = fixture();
  coverage.scopeMode = 'enumerated-public-uploads'; coverage.catalogueComplete = false; coverage.publicEnumerationComplete = true;
  coverage.unresolvedGaps = [{ authorMid: 3546888255048212, catalogueIndex: 89, identityKnown: false, status: 'unresolved', publicationBlocking: false }, { authorMid: 1462401621, catalogueIndex: 308, identityKnown: false, status: 'unresolved', publicationBlocking: false }];
  coverage.accounts.forEach(a => a.declaredCount++);
  coverage.scopeApproval = { approved: true, preserveUnknownIdentities: true, unnamedStalls: 'descriptive-name', expectedVideos: 2, unknownCatalogueIndices: coverage.unresolvedGaps.map(({ authorMid, catalogueIndex }) => ({ authorMid, catalogueIndex })) };
  assert.deepEqual(validateCoverage(coverage, rows), []);
  coverage.catalogueItems[0].status = 'pending'; assert.ok(validateCoverage(coverage, rows).length);
  coverage.catalogueItems[0].status = 'reviewed'; coverage.unresolvedGaps.push({ authorMid: 1462401621, catalogueIndex: 999, identityKnown: false, status: 'unresolved', publicationBlocking: false });
  assert.ok(validateCoverage(coverage, rows).length);
});

test('official joint uploads keep actual uploader and require the scoped creator in official staff', () => {
  const bvid = 'BV1NM4m1z7Rq', mid = 1462401621;
  const source = { bvid, authorMid: mid, uploaderMid: 490775325, jointUpload: true, cid: 1564907921 };
  const official = { code: 0, data: { bvid, cid: 1564907921, owner: { mid: 490775325 }, staff: [{ mid: 490775325 }, { mid }] } };
  assert.deepEqual(validateSourceIdentity(source, official, bvid, mid), []);
  official.data.staff = [{ mid: 490775325 }]; assert.ok(validateSourceIdentity(source, official, bvid, mid).length);
  official.data.staff.push({ mid }); source.uploaderMid = 1; assert.ok(validateSourceIdentity(source, official, bvid, mid).length);
  source.uploaderMid = 490775325; source.cid = 1; assert.ok(validateSourceIdentity(source, official, bvid, mid).length);
});
