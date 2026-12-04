'use strict';

// Structural publication checks are separate from local original-media evidence checks.
function validateCoverage(coverage, rows) {
  const errors = [], allowed = new Set([3546888255048212, 1462401621]);
  const catalogue = coverage.catalogueItems || [], gaps = coverage.unresolvedGaps || [], approval = coverage.scopeApproval;
  const gapKey = g => Number(g.authorMid) + ':' + Number(g.catalogueIndex);
  const approvedGaps = new Set((approval?.unknownCatalogueIndices || []).map(gapKey));
  const snapshotApproved = coverage.scopeMode === 'enumerated-public-uploads' && approval?.approved === true
    && approval.preserveUnknownIdentities === true && approval.unnamedStalls === 'descriptive-name'
    && Number.isInteger(approval.expectedVideos) && approval.expectedVideos > 0 && catalogue.length === approval.expectedVideos
    && coverage.publicEnumerationComplete === true && gaps.length === approvedGaps.size
    && gaps.every(g => approvedGaps.has(gapKey(g)) && g.identityKnown === false && g.status === 'unresolved' && g.publicationBlocking === false);
  if ((!snapshotApproved && (coverage.scopeMode !== 'all-public-uploads' || coverage.catalogueComplete !== true)) || coverage.complete !== true)
    errors.push('全量公开投稿目录尚未完成，不得以首批40条代替全量发布');
  if (coverage.publicationBlocked === true || coverage.videoReviewComplete === false || coverage.perDishReviewComplete === false)
    errors.push('内容复核仍有明确阻塞状态，不得发布');
  if (!Number.isFinite(Date.parse(coverage.scopeCutoff))) errors.push('缺少有效截止时间');
  if (!Array.isArray(coverage.unresolvedGaps) || coverage.unresolvedGaps.length && !snapshotApproved) errors.push('目录统计差额尚未解释或未获明确范围授权');
  const byVideo = new Map(), ids = new Set();
  if (!catalogue.length) errors.push('全量目录为空');
  for (const item of catalogue) {
    if (!/^BV[A-Za-z0-9]{10}$/.test(item.bvid || '') || byVideo.has(item.bvid)) errors.push('目录BV无效或重复：' + item.bvid);
    byVideo.set(item.bvid, item);
    if (!allowed.has(Number(item.authorMid)) || !Number.isFinite(Date.parse(item.publishedAt)) || Date.parse(item.publishedAt) > Date.parse(coverage.scopeCutoff)) errors.push('目录作者或时间不符合范围：' + item.bvid);
    if (!['reviewed', 'excluded'].includes(item.status)) errors.push('目录仍有待核对或不可访问项目：' + item.bvid);
    if (item.status === 'excluded' && !String(item.reason || '').trim()) errors.push('排除缺少原因：' + item.bvid);
  }
  const accounts = coverage.accounts || [];
  for (const mid of allowed) {
    const account = accounts.find(a => Number(a.mid) === mid);
    const enumerated = catalogue.filter(v => Number(v.authorMid) === mid).length;
    if (!account || account.fetchedUniqueCount !== enumerated || !enumerated) errors.push('账号目录数量不一致：' + mid);
    else if (account.declaredCount !== enumerated && !(snapshotApproved && account.declaredCount - enumerated === gaps.filter(g => Number(g.authorMid) === mid).length) && (!account.gapResolution || account.gapResolution.status !== 'resolved' || !account.gapResolution.reason || !account.gapResolution.evidence?.length)) errors.push('账号目录差额缺少可核验证据或明确范围授权：' + mid);
  }
  const visits = new Set();
  for (const restaurant of rows) {
    if (ids.has(restaurant.id)) errors.push('重复餐厅ID：' + restaurant.id);
    ids.add(restaurant.id);
    for (const visit of restaurant.visits || []) {
      visits.add(visit.bvid);
      const item = byVideo.get(visit.bvid);
      if (!item || item.status !== 'reviewed' || !item.restaurantIds?.includes(restaurant.id)) errors.push('视频与全量目录收录关系不符：' + visit.bvid);
      if (visit.dishReviewComplete !== true || !visit.reviewedDishes?.length) errors.push('逐菜核对未完成：' + visit.bvid);
      for (const dish of visit.reviewedDishes || []) {
        if (!String(dish.name || '').trim() || !String(dish.comment || '').trim() || !['recommended', 'mixed', 'not_recommended', 'unknown'].includes(dish.sentiment) || !dish.evidence?.length) errors.push('菜品缺少名称/点评/态度/证据：' + visit.bvid);
        if (dish.price != null && (!Number.isFinite(dish.price) || dish.price < 0)) errors.push('菜品历史价格无效：' + visit.bvid);
      }
    }
  }
  for (const item of catalogue.filter(v => v.status === 'reviewed')) {
    if (!visits.has(item.bvid) || !item.restaurantIds?.length || item.restaurantIds.some(ref => !ids.has(ref))) errors.push('已核对目录项缺少对应餐厅：' + item.bvid);
  }
  if (coverage.reviewedVideos !== visits.size || coverage.reviewedRestaurants !== rows.length) errors.push('已核对数量与内容不一致');
  return errors;
}
function validateSourceIdentity(source, official, bvid, authorMid) {
  const data = official?.data, allowed = new Set([3546888255048212, 1462401621]);
  if (!allowed.has(Number(authorMid)) || official?.code !== 0 || source?.bvid !== bvid || data?.bvid !== bvid || Number(source.authorMid) !== Number(authorMid)) return ['原视频BV或范围创作者身份不符：' + bvid];
  if (source.cid != null && Number(source.cid) !== Number(data.cid)) return ['原视频CID不符：' + bvid];
  if (Number(data.owner?.mid) === Number(authorMid)) return [];
  if (source.jointUpload === true && Number(source.uploaderMid) === Number(data.owner?.mid) && data.staff?.some(s => Number(s.mid) === Number(authorMid))) return [];
  return ['缺少官方联合投稿关系，不能把他人作品归为范围账号：' + bvid];
}
module.exports = { validateCoverage, validateSourceIdentity };
