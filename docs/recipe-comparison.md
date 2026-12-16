# 同菜对比与菜系

同菜仅合并展示。原配方的 ID、来源、收藏、编辑、历史、计时和备份继续独立。菜名经统一字符宽度和空格处理后精确匹配，个别同义名使用明确映射。搜索或筛选先选出匹配配方，以结果中的第一份为卡片入口。对比按原配方，不把不同份量当作等量。

菜系采用明确地域名称和经典菜名表。不同地区都有的菜和无法确认的版本留空。参考[地域经典菜名单](https://www.thepaper.cn/newsDetail_forward_2453146)、[江苏淮扬菜资料](https://www.zgjssw.gov.cn/shixianchuanzhen/yangzhou/202410/t20241023_8413652.shtml)、[川菜目录](https://www.meishichina.com/Eat/Special/ChuanCai/List_2.html)、[粤菜目录](https://www.meishichina.com/Eat/Special/YueCai/List_11.html)。

2026-12-16 老饭骨目录按 BV 去重取得 1268 条，目录总数返回 1268、1294 或 1295，差异待核。11 条联合投稿已核对合作身份。该数字不代表已收录数量。开发版新增[红烧肉](https://www.bilibili.com/video/BV1XCUPzuEmN/)，详见同目录 laofangu-review.json。

## 1.12.2 来源复查

[老饭骨葱油拌面原片](https://www.bilibili.com/video/BV1vf4y1175G/)含干贝与虾干。原有家常葱油拌面继续使用 ID 9，与海鲜版并列。虾仁炒饭、家常葱油拌面和冬瓜排骨汤缺少匹配原片，统一标为家常参考，保留原 ID 8、9、10。

老饭骨现有六份带视频的配方。本批新增两份，前批四份见 weekly-20261215.json。尚未全量收录。

## 1.12.3 老菜谱索引

- 「下厨 → 菜系」新增老菜谱分类，支持从多个菜系找到同一道菜。保留原有按当前配方筛选的选项。
- 打开菜谱的「来源」，展开「老菜谱收录」查看书名、书内分类和网站链接。分类可离线使用，打开网站需要联网。
- 本次从[中餐菜谱补完计划](https://laocp.tech/)匹配到 72 个菜名、83 份现有做法，涉及 29 个菜系。书籍收录情况与视频配方归属分开显示。未更改原有配方、收藏和个人数据。

2026-12-16 用内置菜名查询公开目录 /api/recipes，使用 /api/meta/filters 的菜系列表核验。495 个不同菜名中，73 个有同名结果，其中驴打滚未标菜系。仅收录完全同名或熘、溜异写的记录。每个菜名按菜系各保留一项出处，共 227 条。仅按网站 cuisine 字段分类，category 字段展示为原书分组。自建菜谱不参与，同名实现不覆盖原有来源。使用 tools/build-cookbook-index.cjs 从 names.json、by-name.json、filters.json 本地快照重新生成离线索引。
