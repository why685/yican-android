# 个人 AI 与寻味地图配置

## 寻味地图开发版


本节恢复此前暂停的地图功能，范围按用户录屏前 20 秒确定。保留主导航、原有餐厅、逐菜点评和个人记录。收藏夹、打卡相册和统计页不在本次改动内。

- 「寻味」内嵌美食地图，支持展开、移动、缩放、博主切换、我的收藏、城市和附近 10 公里。首次主动启用后才请求在线底图。全屏页可关闭底图，离线保留资料和筛选。
- 数字表示对应城市或地区的店数。城市代表点只用于进入分组，禁止用来导航或算店铺距离。未明确城市的店保留在「地区待确认」。当前 567 家，449 家有城市或地区标签，53 个分组，118 家地区待确认。2026-12-21 共 33 家有餐厅坐标，9 家定位至建筑或园区，525 家仅提供高德搜索。
- 点图钉显示店铺卡片，详情提供分店预览、视频、收藏、导航和系统分享。有餐厅坐标时直接打开高德路线规划。只有建筑或园区坐标时明确标注到达范围。其余仅打开高德搜店。未安装高德则打开网页，无浏览器则复制店址。用「标注店址」对准分店并输入地址可保存本机覆盖，沿用探店备份。仅主动点「附近」时单次请求定位。
- 在线底图使用 Leaflet 和 OpenStreetMap，城市索引来自 GeoNames。仅在地图绘制时换算坐标，Android 导航继续使用 GCJ02。高德分店候选搜索只在已配置 Key 的构建中显示，仍需手工核对。未作真机覆盖安装与真实定位、导航、分享及高德搜索验收。

[Leaflet](https://leafletjs.com/) 随安装包提供。使用 [OpenStreetMap 在线图块](https://operations.osmfoundation.org/policies/tiles/) 时保持署名、应用标识及浏览器缓存，不做批量预取。城市索引从 [GeoNames](https://download.geonames.org/export/dump/) 按城市名称匹配，处理同名地区后保存纬度、经度及 GeoNames ID。

## 可选的高德分店搜索（目前未配置）

1. 在[高德开放平台](https://console.amap.com/dev/key/app)创建应用并添加服务平台为**Android平台**的Key，不是Web服务端Key。
2. 包名填写`com.yican.recipe`。当前连续性签名证书SHA1为`6B:73:0C:DA:CA:9D:8E:D8:18:7A:C2:DD:7A:9D:5A:BE:72:92:9E:D0`。本机Debug和Release均沿用此签名；他人使用不同调试签名时需填写其实际SHA1。
3. 在未跟踪的`E:\一餐\source\android-app\local.properties`新增一行：`amap.android.key=你申请的AndroidKey`，保留原SDK路径；也可在当前构建进程设置`AMAP_ANDROID_KEY`环境变量。
4. 重新构建安装后，首次进入地图或搜索地点时阅读说明并自主选择是否启用。Key绑定错误、未授权或网络不可用时明确提示，不编造地图位置。
5. 在餐厅修改页填写店名和城市，搜索候选并确认**具体分店**。只有核准地址且有真实GCJ02坐标的记录才进入地图；位置不明的店仍可收藏、看来源、复制地址或外部地图搜索。

无高德 Key 时仍可使用在线底图、手动标注、外部导航和离线列表。本轮不自动创建或购买高德服务。账户认证、配额及许可条件以控制台实际显示为准。

腾讯地图：未配置腾讯URI开发者Key时，使用Android通用地点搜索请求指定腾讯应用，不伪造referer。可选构建配置为`TENCENT_URI_KEY`或`local.properties`里的`tencent.uri.key`，配置后支持腾讯原生路线URI；GCJ02不标为GPS。未安装或不支持该请求时降级网页地图。[腾讯官方URI说明](https://lbs.qq.com/webApi/uriV1/uriGuide/uriMobileRoute)。

## 自己的DeepSeek或兼容接口

安装Android开发版后进入“我的→AI设置”：基础地址默认`https://api.deepseek.com`，也接受带`/v1`的HTTPS兼容地址；模型名按你账户实际可用名称填写。Key只在原生页面输入，加密保存在本机。

- 保存不请求网络；默认关闭，模型或Key未填不调用。
- “测试连接”和“生成AI草稿”都会在请求前确认目标服务和可能的API费用。使用自己的API不等于免费；本轮只用模拟传输测试，没有真实模型调用。
- 不使用网页登录Cookie或DeepSeek网页版账号代替API Key；不要把Key放进餐厅来源文字、JSON备份、Git文件或聊天。
- 更换设备后需重新配置AI；系统云备份、设备迁移及应用JSON备份均不携带AI配置。
- 首版总结输入为已取得的字幕、文案和本机OCR文字；B站链接不能冒充完整视频资料。AI结果是待核对草稿，需确认后保存。

出处：[DeepSeek接口](https://api-docs.deepseek.com/zh-cn/)、[高德SDK接入](https://developer.amap.com/api/android-sdk/guide/create-project/dev-attention)。

### 高德店址核对与跳转（开发版）

- 按稳定 ID、原视频 BV、店名及分店信息匹配新增点位。本机覆盖优先。高德地点链接、核对日期和来源线索随点位保存。分店有歧义、只查到停车场或坐标精度不足时不标点。
- 店铺位置使用高德 GCJ-02 坐标。点击导航提交目的地、经纬度和可用的高德地点编号。应用无须先取得用户位置或加载在线底图。只打开路线规划，出行方式由用户在高德确认。
- 参考[高德 Android 路线规划](https://developer.amap.com/api/amap-mobile/guide/android/route)和[高德网页路线规划](https://developer.amap.com/api/uri-api/guide/travel/route)。
