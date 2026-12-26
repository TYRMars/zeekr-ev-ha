# <img src="custom_components/zeekr_plus/brand/icon.png" width="40" alt=""> Zeekr Plus · Home Assistant 非官方插件

[English](README.md) · **简体中文**　 | 　[安装](#安装与回退) · [更新](#更新与迁移) · [车图](#车型和车色) · [月报](#行程月报) · [隐私](#视频与隐私)

在 Home Assistant 一屏查看车况、预计续航、四轮胎压和胎温、每月行程，以及住宅和家充用电。

[![在 HACS 中打开 Zeekr Plus](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=TYRMars&repository=zeekr-ev-ha&category=integration)　[安装说明](#安装与回退) · [正式版下载](https://github.com/TYRMars/zeekr-ev-ha/releases/latest)

![Zeekr Plus 看板预览，含充电状态、车况、胎压、行程和双电表模拟数据](https://raw.githubusercontent.com/TYRMars/zeekr-ev-ha/main/docs/preview-zh.png)

> **社区预览版**　车型列表仅代表外观图片可选。能否读取传感器、月报和视频取决于车辆、账号权限及上游集成。月报和视频默认关闭。项目与极氪及 Home Assistant 官方无隶属关系。

## 首次设置车辆外观

[安装集成](#安装与回退)后，按照向导完成五步设置。每辆车只需配置一次，新卡片自动沿用。

| 步骤 | 设置方法 |
| --- | --- |
| 选择车辆 | 选择已接入 HA 的车辆设备，为配置条目命名。 |
| 车型 | 根据 HA 本地设备信息推荐车型。确认或改选，列表中没有的车型选“自定义”。 |
| 车色 | 默认“仅本地”。选择已核实的黑色或白色后，下一步会预览官网图。 |
| 车辆图片 | 可分别上传外观主图和车头朝上的胎压俯视图。上传的主图优先于所选车色。 |
| 电表和可选功能 | 按需选择电表、费率。月报和视频默认关闭。 |

**从旧版升级**　进入「设置 → 设备与服务 → Zeekr Plus → 配置」，无需删除原条目。留空会保留已存图片，勾选移除可单独清除，也可以直接上传替换。更换车型并保存后会清空旧车型的图片，车辆绑定保持不变。保存配置会重新加载条目，已开启的月报可能自动刷新。

**看板继承**　每张卡片都可以单独覆盖主图、俯视图或车色。选择其他车型时不再继承原车图片。点“使用集成外观”恢复继承，保留标题、语言和传感器绑定。多车用户在编辑器中选择车况数据实体，或在 YAML 指定 `entity`。

**图片保存位置**　集成接受单帧 JPEG、PNG、WebP，每张最多 8 MB、1600 万像素。HA 去除元数据，将长边缩至最多 1200 像素，以 WebP 保存在该车配置中。若提示过大，请进一步压缩。能读取车况数据实体的用户可以查看对应图片。外观写入历史记录的只有车型、车色和图片版本，备份可能包含图片。单张卡片上传的图片另存于仪表盘配置。

## 车型和车色

卡片标题仅用于展示。车型由集成设置或卡片的 `model` 指定。所有车型统一显示“预计续航”，数值来自上游传感器。

如只想修改一张卡片，在仪表盘编辑模式打开 **Zeekr Plus → 车型**，选择车型后点 **黑色** 或 **白色**，预览并保存。切换车型只改变显示，保留实体绑定，清空上传的主图和俯视图。新车型有同色图片时保留车色，否则取消选色。语言默认跟随 HA，未识别的语言使用英语。可在编辑器中手动切换。

| 车型与官网来源 | 黑色 | 白色 |
| --- | --- | --- |
| [001](https://www.zeekrlife.com/toReserve?modelInfoId=1&modelYearCode=GMY_001_06) | [查看黑色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C007_Z001S001_Z001PC112_Z001PC111.webp) | [查看白色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C001_Z001S001_Z001PC112_Z001PC111.webp) |
| [007](https://www.zeekrlife.com/toReserve?modelInfoId=5&modelYearCode=GMY_007__03) | [查看黑色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/5/74/v2/Z005PC095_Z005PC096_Z005PC070.webp) | 暂无已核实图片 |
| [007 GT](https://www.zeekrlife.com/toReserve?modelInfoId=9&modelYearCode=GMY_007_GT__02) | [查看黑色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/9/71/v3/Z010PC075_Z010PC076_Z010PC078_Z010PC061.webp) | 暂无已核实图片 |
| [009](https://www.zeekrlife.com/toReserve?modelInfoId=2&modelYearCode=GMY_009_06) | [查看黑色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC001_Z009PC005_Z009PC058.webp) | [查看白色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC002_Z009PC005_Z009PC058.webp) |
| [7X](https://www.zeekrlife.com/toReserve?modelInfoId=8&modelYearCode=GMY_7X_03) | [查看黑色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC006_Z008PC035_Z008PC036_Z008PC033.webp) | [查看白色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC003_Z008PC035_Z008PC036_Z008PC033.webp) |
| [8X](https://www.zeekrlife.com/toReserve?modelInfoId=11&modelYearCode=GMY_Z012_01) | [查看黑色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC008_Z012PC015_Z012PC021.webp) | [查看白色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC009_Z012PC015_Z012PC021.webp) |
| [9X](https://www.zeekrlife.com/toReserve?modelInfoId=10&modelYearCode=GMY_9X_01) | [查看黑色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC002_Z011PC021_Z011PC026.webp) | [查看白色](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC003_Z011PC021_Z011PC026.webp) |
| [X](https://www.zeekr.eu/models/x) | [查看黑色](https://www.datocms-assets.com/128969/1744702729-x-pc4.png) | [查看白色](https://www.datocms-assets.com/128969/1744281589-x-pc3.png) |

YAML 中请为 `"001"` 等数字车型保留引号，避免前导零丢失。8 款车型共 14 张外观图，仅提供已核实的黑、白两色。007 和 007 GT 的白色选项不可用。X 使用极氪欧洲官网素材，其他车型使用中国官网选配器的图片。地区、年款、套件和轮毂可能与实车不同。

- **官网图**　卡片默认不加载网络车图。选色后，查看卡片的浏览器会访问极氪官网图片服务或 DatoCMS，服务方会收到网络地址及所选图片路径。卡片不发送车辆标识、账号或传感器数据。仓库仅引用官网链接，原图不在项目 MIT 许可范围内。
- **单卡上传**　选“本地”，分别上传外观主图及车头朝上的俯视图。支持 PNG、JPEG 和 WebP，每张原文件不超过 8 MB。浏览器将图片缩放后保存到 HA 仪表盘配置。图片过大时请先压缩。没有俯视图时会用四格展示胎压和胎温。
- **离线使用**　也可以在 YAML 中指定 `vehicle_image: /local/my-car.webp` 和 `top_image: /local/my-roof.png`。本地主图优先于官网图。官网链接可能失效，请只选用有权使用的文件，先裁去位置、车牌及个人信息。

## 胎压与车辆开关

车辆俯视图按左前、右前、左后、右后显示胎压和胎温。开关区仅显示状态，不能下发指令。两个区域只读 HA 已有状态。没有可靠来源时显示“—”或“未知”，不把充电中推断为充电口开启，也不以车内温度代替胎温。

单车可自动识别常见的英文实体名，例如 `tire_pressure_front_left` 和 `sentry_mode`。多车、重命名或缺少数据时，可将以下字段加到卡片配置中，替换为实际实体 ID。显式设置任意一组后，该组未指定的项目不再自动匹配。车锁需提供 `locked` 或 `unlocked`，车窗、后备箱和充电口的开启状态需为 `open` 或 `on`。

```yaml
tires:
  front_left: {pressure: sensor.demo_fl_pressure, temperature: sensor.demo_fl_temperature}
  front_right: {pressure: sensor.demo_fr_pressure, temperature: sensor.demo_fr_temperature}
  rear_left: {pressure: sensor.demo_rl_pressure, temperature: sensor.demo_rl_temperature}
  rear_right: {pressure: sensor.demo_rr_pressure, temperature: sensor.demo_rr_temperature}
switches:
  lock: sensor.demo_central_locking_status
  windows: cover.demo_windows
  trunk: cover.demo_trunk
  charge_port: binary_sensor.demo_charge_port
  sentry: switch.demo_sentry_mode
  climate: climate.demo_climate
```

## 先选上游

先在 HA 中安装并登录其中一个上游，确认它生成了车辆设备。Zeekr Plus 是附加集成，可以与上游同时使用。

| 来源 | 车况 | 月度行程 | 哨兵实时视频 |
| --- | --- | --- | --- |
| [Admingyu/zeekr-homeassistant](https://github.com/Admingyu/zeekr-homeassistant/tree/3fa2886) · `zeekr` | 读取已提供的实体 | 调用上游月报服务 | 使用上游视频会话及 RTC SDK |
| [RexzeLu/zeekr_ha](https://github.com/RexzeLu/zeekr_ha/tree/da59102) · `zeekr_ev` | 读取已提供的实体，包括可用的充电数据 | 暂不支持 | 暂不支持 |

上表链接指向开发时参考的接口版本。要同时试用月报和视频，请选第一行。仅安装本仓库无法登录车辆。月报及视频默认关闭，电表独立于车辆数据源。

## 安装与回退

需要 Home Assistant Core **2026.12.3 或更新版本**。请先备份 HA，并[接入受支持的车辆集成](#先选上游)。Zeekr Plus 使用现有车辆连接。

### 通过 HACS 安装

1. 已配置 HACS 的用户可以[在 HACS 中打开 Zeekr Plus](https://my.home-assistant.io/redirect/hacs_repository/?owner=TYRMars&repository=zeekr-ev-ha&category=integration)。确认添加自定义仓库，类型选 **Integration（集成）**。无需再添加前端仓库。
2. 在 HACS 中打开 **Zeekr Plus**，下载最新正式版，完成后重启 Home Assistant Core。
3. [添加 Zeekr Plus 集成](https://my.home-assistant.io/redirect/config_flow_start/?domain=zeekr_plus)，或进入「设置 → 设备与服务 → 添加集成」搜索 **Zeekr Plus**。按[外观设置向导](#首次设置车辆外观)完成配置。
4. 刷新浏览器，在仪表盘编辑模式点「添加卡片」，搜索 **Zeekr Plus**。卡片脚本随集成自动加载，仪表盘布局由你决定。多车时选择对应的车况数据实体。

如果按钮打不开，进入 **HACS → ⋮ → 自定义仓库**，粘贴 `https://github.com/TYRMars/zeekr-ev-ha`，选择“集成”并添加，然后从第 2 步继续。[HACS 自定义仓库说明](https://www.hacs.xyz/docs/faq/custom_repositories/)

### 更新与迁移

- **HACS 用户**　在「设置 → 系统 → 更新」查看 Zeekr Plus，阅读更新说明并备份后安装。重启 Core，刷新浏览器。更新跟随 GitHub 正式版，无需手动修改资源版本号。
- **从手动安装迁移**　先备份，另存集成目录内自行修改的文件。通过 HACS 下载到原来的 `custom_components/zeekr_plus` 路径。保留已有配置条目和卡片，跳过首次添加集成的步骤。
- **旧版卡片**　确认新版已加载后，如曾手动添加资源，在「设置 → 仪表盘 → 资源」中仅移除旧的 `/zeekr_plus/zeekr-plus.js` 资源项（含带 `?v=…` 的地址）。YAML 用户移除对应资源行。保留卡片配置并强制刷新浏览器。
- **回退**　在 HACS 的“重新下载”中选择兼容的旧版本，或恢复备份。回到 0.2.1 时需恢复 JavaScript 模块资源 `/zeekr_plus/zeekr-plus.js?v=0.2.1`，然后重启 Core 并刷新浏览器。

### 手动安装

从 [GitHub Releases](https://github.com/TYRMars/zeekr-ev-ha/releases/latest) 下载 `zeekr-plus-<版本>.zip`，解压并将其中的 `custom_components/zeekr_plus` 复制到 HA 的 `/config/custom_components/`。确认存在 `/config/custom_components/zeekr_plus/manifest.json`，重启 Core 后从第 3 步继续。

也可添加手动卡片。

```yaml
type: custom:zeekr-plus-card
# entity: sensor.example_vehicle_data
```

在该集成的“配置”中随时调整电表、费率、月报或视频。卸载时先停止观看，再删除卡片和 Zeekr Plus 配置条目，最后在 HACS 中移除下载并重启。手动安装的用户可移除本集成目录后重启。删除条目会清理本项目的月报缓存。HA 历史数据库和备份各自按原保留策略处理。

## 行程月报

启用后，加载配置时和运行期间约每 6 小时按 HA 时区查询本月和上月。通过 `zeekr.get_monthly_statistics` 传入车辆标识、上游条目的账号标识和 `YYYY-MM` 月份。上游是否接受该账号标识需要实车确认。卡片可选月份，最多保留 13 个有数据的月份，不自动回填一年历史。下载失败时保留上次快照并标明状态。当前月传感器不会把失败或缺失字段填成零。

若提示“未识别月报字段”，请在 HA 本地核对上游返回的 `data` 对象和单位。默认规则见 [model.py](custom_components/zeekr_plus/model.py)。例如返回 `data.summary.distanceMeters` 和 `data.summary.durationSeconds` 时，字段映射填入下方 JSON。路径从 `data` 内开始，第二个数字为换算系数。

```json
{"km":["summary.distanceMeters",0.001],"minutes":["summary.durationSeconds",0.0166666667]}
```

可映射 `km`、`ev_km`、`trips`、`minutes`、`kwh`、`litres`。纯电占比由纯电里程除以总里程得出。只在单位和统计口径明确时配置，映射变更后不会复用旧映射缓存。请勿把完整云端响应粘贴进配置。

## 住宅与家充双表

可以选取国家电网或其他来源的**本月累计用电量**实体，单位均为 kWh。分别选择住宅总量、独立家充总量和可选的家充谷电量。不要使用总表底数、瞬时功率或上月账单。若住宅读数已包括车位电量，请留空住宅选项以免重复计算。

- 家充估费按统一电价计算。填入谷电价后，按「非谷电量 × 非谷电价 + 谷电量 × 谷电价」估算。谷电量无效或缺失时不推算分时费用。
- 每百公里家充估费为本月家充费用 ÷ 本月全部行驶里程 × 100，不含住宅、外充或燃油费用。家充购电与行驶耗电的时间范围可能不同，估费不能代替账单。
- 有 `latest_date` 时检查月份，两表日期冲突时不合计。无日期时依赖所选实体的月度口径。切换行程月份不会改变当前电表月份。

## 视频与隐私

- 仅限获授权的车辆及使用场景。车辆必须支持对应云端服务。手动开启可能唤醒车辆，消耗电量和流量，画面可能涉及他人隐私。
- 启用选项后，管理员点击“开始观看”并再次确认才会通过上游请求会话。本卡片使用上游提供的 `/api/zeekr/volcengine-rtc-4.69.2.js` 和 `zeekr/start_sentinel`，选择首路视频，关闭音频订阅和本地推流。无首帧约 30 秒超时，观看上限 2 分钟。切到后台、移除卡片或点击结束会释放本地播放器。车辆端的会话结束时间由上游决定。
- 本项目的管理员检查只约束本项目的接口和卡片。上游自身的视频与车控接口具有独立权限，安装前请评估同一 HA 上其他用户的访问范围。不要直接向公网开放 HA。
- 车况每分钟采样本地 HA 实体。月报和视频需要上游云服务。项目不录制画面，不在实体属性中写入 VIN、会话令牌或原始响应。HA 事件、历史记录、备份、浏览器及上游仍可能处理敏感信息。请勿在公开 issue 中上传真实响应、调试日志、车辆标识、账号、住址、位置或截图中的个人资料。

## 开发和离线演示

使用 Python 3.14 和 Node.js 22 以上。在仓库根目录执行以下命令。

```sh
python3.14 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m pytest -q
ruff check .
npm ci --ignore-scripts
npm test
python tools/package.py
```

打开 `dist/Zeekr-Plus-Demo.html` 可用模拟数据切换语言、车型和月份，也可上传本地图片，无需 HA 或车辆账号。只有选择官方车色才会联网加载对应图片。手动安装包为 `dist/zeekr-plus-0.2.2.zip`。欢迎提交仅含虚构数据的字段适配和测试。上游插件和视频 SDK 需另外安装，适用各自许可，未打包到此项目。

[MIT License](LICENSE)
