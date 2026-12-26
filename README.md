# Zeekr Plus for Home Assistant

**0.1.0 预览版 · 中文看板 · MIT**

把极氪车况、行程月报和两块独立电表放到一张 Home Assistant 卡片里。经管理员确认后，可以手动观看车辆提供的哨兵实时视频。现有极氪集成负责账号登录和车辆连接，Zeekr Plus 不要求再填一份密码，也没有解锁、启动、空调或对讲按钮。

> 已在隔离的 Home Assistant Core 2026.12.3 上模拟测试。还没有用实车验证月报字段、账号权限或视频播放，暂不承诺任何车型（包括 8X）可用。社区项目，与极氪及 Home Assistant 官方无隶属关系。

![虚构数据演示](docs/preview.png)

手机端采用单栏布局，宽屏并排显示行程和家庭用电。设置卡片标题为 `极氪 8X` 或添加 `model: 8X` 时显示内置的白色 8X 示意图和纯电续航标签。其余车型保留通用视图。车图为生成的静态插画，不代表车辆实际颜色、门窗或灯光状态。

## 选择车型与车图

在仪表盘编辑模式打开卡片编辑器，选择车型，再分别导入外观主图和车头朝上的俯视图。可通过[极氪官网选配页](https://www.zeekrlife.com/toReserve?modelInfoId=11&modelYearCode=GMY_Z012_01)左上角切换车型，核对年款、车漆、套件和轮毂。只有点击链接才会打开官网。请使用有权使用的本地图片，仓库不收录官网或 App 素材。

编辑器在浏览器中缩放图片，保存后图片随卡片配置存入 HA。请裁去姓名、位置、车牌和旧读数。切换车型会清空两张自选图，保留实体绑定。也可以在 YAML 中用 `vehicle_image` 和 `top_image` 指定 `/local/` 下的 PNG、JPG 或 WebP。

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

1. 备份 HA。手动将仓库中的 `custom_components/zeekr_plus` 整个目录复制到 HA 的 `/config/custom_components/` 下，确认存在 `/config/custom_components/zeekr_plus/manifest.json`。也可尝试在 HACS 添加自定义仓库 `https://github.com/TYRMars/zeekr-ev-ha`，类别选“集成”。HACS 安装路径尚未实测。
2. 重启 HA Core。在「设置 → 设备与服务 → 添加集成」搜索 **Zeekr Plus**，选择车辆。首次建议保留默认选项，先核对电量和续航。
3. 在「设置 → 仪表盘 → 资源」中新增 JavaScript 模块 `/zeekr_plus/zeekr-plus.js?v=0.1.0`。如未显示资源管理，启用个人资料中的高级模式，在仪表盘页面右上角菜单查找。刷新浏览器。
4. 添加手动卡片。只有一辆车时可以省略实体。多车时必须指定本集成生成的“车况数据”实体，其属性包含 `zeekr_plus: true`。

```yaml
type: custom:zeekr-plus-card
title: 我的极氪
# entity: sensor.example_vehicle_data
```

在该集成的“配置”中随时调整电表、费率、月报或视频。卸载时先停止观看，再删除卡片、资源和 Zeekr Plus 配置条目，最后移除本集成目录并重启。删除条目会清理本项目的月报缓存。HA 历史数据库和备份各自按原保留策略处理。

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

打开 `dist/Zeekr-Plus-Demo.html` 可离线切换示例月份，不需要 HA 或车辆账号。手动安装包为 `dist/zeekr-plus-0.1.0.zip`。欢迎提交仅含虚构数据的字段适配和测试。上游插件和视频 SDK 需另外安装，适用各自许可，未打包到此项目。

[MIT License](LICENSE)
