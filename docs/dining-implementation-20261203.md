# 寻味与个人 AI 开发验收记录

日期：2026-12-03。产品依据为唯一主文档 `E:\一餐\PRD.md`。本轮为开发存档，仍为 `com.yican.recipe`、`versionCode 17`、`versionName 1.10.0`，不创建新 Release，不改线上更新清单。

## 已完成

- “下厨 / 寻味 / 食集 / 我的”四根页面、24px线条SVG、等宽底栏与独立二级页面。
- 寻味地区级联、关键词、菜系、人均、评价及个人状态筛选；手机6条/桌面12条分页；条件内选店；独立详情与三步编辑、500毫秒分餐厅草稿、收藏/想去/去过/备注及备份合并。
- 首批40条隋坡本人探店视频摘要，覆盖25个城市；31条推荐、8条褒贬并存、1条不推荐。原片摘要证据及复核边界见 `dining-content-review.md` 和 `dining-coverage.json`。
- 原生高德地图、POI候选确认、单次前台系统定位及外部地图导航。没有高德Key时保留离线资料、外部搜索和地址复制。
- 原生AI设置、Keystore AES-GCM配置存储、兼容提供方接口、主动付费确认、结果草稿预览和采用。默认关闭，保存零请求，拒绝授权请求重定向；凭证不进入网页、备份或日志。
- 传统菜谱数据及引用保持不变；备份 `formatVersion: 1` 通过可选 `dining` 字段扩展，AI配置不导出。

## 自动检查结果

| 检查 | 结果 |
| --- | --- |
| Node全部测试 | 88通过，0失败 |
| Android单元测试 | 35通过，0失败/错误 |
| lintDebug / lintRelease | 通过 |
| assembleDebug / 签名assembleRelease | 通过 |
| 探店内容门禁 | 40视频、40餐厅、2核准地址、2真实坐标，证据SHA-256通过 |
| 浏览器布局 | 360×640、390×844、800×1024、1280×800通过；无横向溢出或长文档滚动 |
| 浏览器交互 | AI中间/最终回调、转义预览、手动保存、分餐厅草稿、过期POI响应和探店草稿备份通过 |
| APK身份 | 原包名、17/1.10.0、最低Android 7.0；原连续性签名 |

签名证书SHA-256：`a4113a108bd9e88d31a6ce7974584a4e3448896817dc021aff4fe15f331d7714`。申请高德Key用的SHA1见 `dining-setup.md`。

原始测试记录保存在 `E:\一餐\quality-assurance\dining`：`node-final.txt`、`gradle-final.txt`、`ui-results.json` 及各尺寸截图；原视频与转写素材不进入Git或源码压缩包。

## 仍需外部配置或真机验收

- 已核准上海茂盛饮食店与广州向群饭店两处分店。向群为褒贬并存，因此默认“推荐且分店已核准”只展示茂盛；其余38处在“所有点评”中可看，但不会生成精确地图点。视频摘要完成不等于38处分店地址已确认。
- 用户尚无高德Android Key；申请资料已准备，配置后重新构建。原生底图、真实POI搜索、地图Key绑定和隐私同意流程需真机联网验收。
- 本轮没有任何真实AI模型请求；Key有效性、真实额度及服务可用性不在本轮模拟测试结论内。
- `adb devices` 未发现设备；覆盖安装、本机Keystore持久化、权限拒绝/超时、切换地图应用及后台/重启等仍需真机验证。单元测试和浏览器模拟不能替代这些实测。
- 开发版保持旧版本号，不能通过版本比较自动升级；不上传为1.10.0正式资产，也不覆盖旧发布文件。最终发布须另定递增版本并补齐验收。

## 构建依赖说明

高德采用官方组合包 `com.amap.api:3dmap-location-search:11.3.100_loc11.3.101_sea9.8.1`，避免独立地图/搜索依赖产生重复类。组合包包含定位模块，但本应用不初始化该模块，也不开启地图蓝点；附近功能调用Android单次前台系统定位。

本机网络下Gradle直接获取该依赖曾超时，已从官方Maven下载原始JAR/POM并比对官方SHA1。任务本地Maven镜像与初始化脚本保存在 `E:\一餐\quality-assurance\dining`，没有改写依赖元数据或发布伪造包。最终验证命令为：

```powershell
gradle.bat --offline --no-daemon --init-script E:\一餐\quality-assurance\dining\amap-combined-offline.init.gradle testDebugUnitTest lintDebug lintRelease assembleDebug assembleRelease
```

普通联网环境仍使用源码的公共Maven仓库配置。JDK、SDK、Gradle缓存和构建临时目录全部位于E盘。
