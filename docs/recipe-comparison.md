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

## 1.12.4 菜系筛选与选择器（2026-12-16）

- 下厨页合并当前配方与老菜谱的菜系入口。「陕菜」与「陕西菜」统一为「陕西菜」。保留各自原始来源，书籍独有的匹配在结果中标为「老菜谱」。目前 29 个命名分类，另有「全部」「未确定」。
- 菜系从底部展开，每行四项。按本机已确认的选择频次、当前结果数排序，「未确定」放在最后。计数随搜索、收藏、食材、荤素和用时变化，按菜品卡片去重。
- 单选点击即生效，多选时命中任意一个即可。点击「查看 N 道菜」提交，重置只清除临时菜系选择。取消、点遮罩或系统返回均放弃本次更改。频次保存在本机 yican_cuisine_usage_v1，不影响收藏或备份。
- 荤素、时间、食材、常住城市、寻味筛选、做法切换和编辑表单沿用单选逻辑。短列表按内容高度展开，超过 16 项的普通选项可在抽屉内搜索。

## 下厨菜系补录与视频入口

只对原来未确定的内置做法补录。按做法 ID 和菜名双重匹配。个人菜谱、本机修改和主动清空的菜系优先，不改原始配方或备份。菜系表示做法风格，不断言发源地。菜系筛选仍按卡片去重。

- 对照博主标题、口味标签、原料和烹饪方式标注风格。例如村驴的地锅鸡采用该视频所标的东北菜，不能把其他版本的地锅鸡一概归到东北菜。
- [中餐菜谱补完计划](https://laocp.tech/) 原有同名索引保持独立。下表是另行核对的异写和相关菜式，用于扩展筛选，不算作同名原书收录，也不宣称博主配方属于原书菜系。参考项不代表清真认证。
- 菜名旁的「看视频」优先打开对应版本。只有搜索地址时显示「搜视频」，没有链接时隐藏。删除旧版来源面板，档案和编辑字段不变。

| 内置菜名 | 对照菜名 | 分类参考 |
|---|---|---|
|腐乳红烧肉|腐乳烧肉|[淮扬菜《淮扬菜谱》](https://laocp.tech/?recipe=691b9fd61e6585b94deb2374)|
|咸蛋黄茄子|盐蛋黄烧茄子|[湘菜《湖南》](https://laocp.tech/?recipe=68643ae6e8b35ae7c741ba0f)|
|隋式酱牛肉|酱牛肉|[北京菜《中国名菜·燕京风味》](https://laocp.tech/?recipe=6afb97d31b4df5f6a6c73734)|
|红烧带鱼|红烧带鱼段|[北京菜《大众菜谱（1966）》](https://laocp.tech/?recipe=68622830e8b35ae7c740cd9d)|
|番茄炖牛腩|茄汁牛腩|[鄂菜《湖北》](https://laocp.tech/?recipe=6865401ee8b35ae7c742201d)|
|土豆炖牛肉|土豆烧牛肉|[东北菜《中国名菜·松辽风味》](https://laocp.tech/?recipe=6af7579404cfbf495707c4fb)|
|三不沾|三不粘|[鲁菜《北京名菜名点之二》](https://laocp.tech/?recipe=691f9fabaf92d0c5b0ccf592)、[北京菜《北京风味》](https://laocp.tech/?recipe=6a4ab86454e19ec0f59c9828)|
|酸辣鸡蛋汤|酸辣蛋花汤|[川菜《大众川菜》](https://laocp.tech/?recipe=691d3adeaf92d0c5b0cc66fa)|
|冬瓜薏米老鸭汤|冬瓜薏米煲鸭子|[粤菜《中国名菜·岭南风味》](https://laocp.tech/?recipe=6afe1180f65fdfd605bb8449)|
|板栗扒白菜|栗子扒白菜|[天津菜《天津风味》](https://laocp.tech/?recipe=6a4a62d5422285cda50852d3)|
|水晶皮冻|水晶冻|[东北菜《吉林菜谱 上册》](https://laocp.tech/?recipe=6afbd083b07010b23236ed80)|
|豆角丝炒肉|豆角炒肉丝|[天津菜《天津菜谱 第一册》](https://laocp.tech/?recipe=691f352caf92d0c5b0cce272)|
|醋溜白菜片|醋溜白菜|[东北菜《辽宁风味》](https://laocp.tech/?recipe=6a4ab15854e19ec0f59c8cb5)、[天津菜《天津菜谱 第一册》](https://laocp.tech/?recipe=691f3527af92d0c5b0cce1c0)|
|拉丝脆皮大肠|脆皮大肠|[粤菜《北京饭店名菜谱》](https://laocp.tech/?recipe=6ad41175fdfa835f48514afa)|
|发面千层饼|千层饼|[山西菜《山西食谱》](https://laocp.tech/?recipe=6aea95ceddef832de0053865)、[豫菜《开封食谱》](https://laocp.tech/?recipe=6ad3f2968dce14752948b765)|
|北方版鱼香肉丝|鱼香肉丝|[川菜《培梅食谱》](https://laocp.tech/?recipe=6afe131fc9db52a500ac6829)|
|可乐三杯鸡|三杯鸡|[赣菜《中国名菜 赣江风味》](https://laocp.tech/?recipe=6aec2d9562efca78f59650a7)|
|脆皮糖油饼|糖油饼|[淮扬菜《扬州菜点》](https://laocp.tech/?recipe=6af6ea3485f28f98ba83dd77)|
|糖醋排骨（不炒糖色）|糖醋排骨|[上海菜《中国名菜·淞沪风味》](https://laocp.tech/?recipe=6af093f1cfabf22ede88e7cd)、[浙菜《大众菜谱 (修订本)》](https://laocp.tech/?recipe=68627e45e8b35ae7c740eb28)|
|炸油条|油条|[山西菜《山西食谱》](https://laocp.tech/?recipe=6aea95ceddef832de0053950)、[北京菜《大众菜谱 (修订本)》](https://laocp.tech/?recipe=68627e4be8b35ae7c740ec5f)|
|牛肉水煎包|水煎包|[豫菜《开封食谱》](https://laocp.tech/?recipe=6ad3f2968dce14752948b56c)|
|花生酱黄焖鸡|黄焖鸡|[鲁菜《山东》](https://laocp.tech/?recipe=68656b9fe8b35ae7c7423966)|
|蒸花卷|花卷|[山西菜《山西食谱》](https://laocp.tech/?recipe=6aea95ceddef832de0053939)|
|绉纱馄饨|皱纱馄饨|[湘菜《湖南风味》](https://laocp.tech/?recipe=6ad54bd4cca5cd5328320bc2)|
|老式豆腐脑|豆腐脑|[北京菜《北京名菜名点之一》](https://laocp.tech/?recipe=6863c8b2e8b35ae7c7417b22)、[鲁菜《山东风味》](https://laocp.tech/?recipe=6920c565af92d0c5b0cd4089)|
|不腻红烧肉|红烧肉|[淮扬菜《大众菜谱 (修订本)》](https://laocp.tech/?recipe=691fbaa2af92d0c5b0cd0618)、[苏菜《大众菜谱（1966）》](https://laocp.tech/?recipe=6862282ee8b35ae7c740cd34)|
|猪蹄冻|猪脚冻|[粤菜《潮州菜谱》](https://laocp.tech/?recipe=691eb8cfaf92d0c5b0ccbef0)|
