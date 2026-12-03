# 个人AI与后续地图恢复配置

2026-12-03本轮全量探店更新已暂停全部地图入口与原生调用，下方高德/腾讯说明仅供未来恢复地图时参考，本轮不需要申请Key。

本轮保持1.10.0/code17开发基线，正式发布时再确认版本。所有配置文件留在E:\一餐，不提交私密配置。

## 高德Android地图Key（目前未配置）

1. 在[高德开放平台](https://console.amap.com/dev/key/app)创建应用并添加服务平台为**Android平台**的Key，不是Web服务端Key。
2. 包名填写`com.yican.recipe`。当前连续性签名证书SHA1为`6B:73:0C:DA:CA:9D:8E:D8:18:7A:C2:DD:7A:9D:5A:BE:72:92:9E:D0`。本机Debug和Release均沿用此签名；他人使用不同调试签名时需填写其实际SHA1。
3. 在未跟踪的`E:\一餐\source\android-app\local.properties`新增一行：`amap.android.key=你申请的AndroidKey`，保留原SDK路径；也可在当前构建进程设置`AMAP_ANDROID_KEY`环境变量。
4. 重新构建安装后，首次进入地图或搜索地点时阅读说明并自主选择是否启用。Key绑定错误、未授权或网络不可用时明确提示，不编造地图位置。
5. 在餐厅修改页填写店名和城市，搜索候选并确认**具体分店**。只有核准地址且有真实GCJ02坐标的记录才进入地图；位置不明的店仍可收藏、看来源、复制地址或外部地图搜索。

没有Key时可编译、使用离线餐厅列表及外部导航，原生底图和地点搜索不能做真实验收。本轮不自动创建或购买高德服务。账户认证、配额及许可条件以控制台实际显示为准。

腾讯地图：未配置腾讯URI开发者Key时，使用Android通用地点搜索请求指定腾讯应用，不伪造referer。可选构建配置为`TENCENT_URI_KEY`或`local.properties`里的`tencent.uri.key`，配置后支持腾讯原生路线URI；GCJ02不标为GPS。未安装或不支持该请求时降级网页地图。[腾讯官方URI说明](https://lbs.qq.com/webApi/uriV1/uriGuide/uriMobileRoute)。

## 自己的DeepSeek或兼容接口

安装Android开发版后进入“我的→AI设置”：基础地址默认`https://api.deepseek.com`，也接受带`/v1`的HTTPS兼容地址；模型名按你账户实际可用名称填写。Key只在原生页面输入，加密保存在本机。

- 保存不请求网络；默认关闭，模型或Key未填不调用。
- “测试连接”和“生成AI草稿”都会在请求前确认目标服务和可能的API费用。使用自己的API不等于免费；本轮只用模拟传输测试，没有真实模型调用。
- 不使用网页登录Cookie或DeepSeek网页版账号代替API Key；不要把Key放进餐厅来源文字、JSON备份、Git文件或聊天。
- 更换设备后需重新配置AI；系统云备份、设备迁移及应用JSON备份均不携带AI配置。
- 首版总结输入为已取得的字幕、文案和本机OCR文字；B站链接不能冒充完整视频资料。AI结果是待核对草稿，需确认后保存。

出处：[DeepSeek接口](https://api-docs.deepseek.com/zh-cn/)、[高德SDK接入](https://developer.amap.com/api/android-sdk/guide/create-project/dev-attention)。
