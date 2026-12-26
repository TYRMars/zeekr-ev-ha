// Zeekr Plus • local dashboard module. No remote scripts, credentials or controls.
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const english = {
  左前: "Front left",
  右前: "Front right",
  左后: "Rear left",
  右后: "Rear right",
  车锁: "Locks",
  车窗: "Windows",
  后备箱: "Trunk",
  充电口: "Charge port",
  哨兵模式: "Sentry",
  空调: "Climate",
  已锁: "Locked",
  未锁: "Unlocked",
  已开: "Open",
  已关: "Closed",
  未知: "Unknown",
  "车辆开关，只读": "Vehicle status, read only",
  车辆开关: "Vehicle status",
  仅显示状态: "Read only",
  未读取到胎压: "No pressure readings",
  暂无胎温数据: "No temperature readings",
  胎压监测: "Tire pressure",
  "胎压 / 胎温": "Pressure / Temp.",
  "车辆俯视图，车头朝上": "Top view, front up",
  "请选择一个可用的 Zeekr Plus 车况数据实体。多车时需指定 entity。":
    "Choose a Zeekr Plus vehicle data sensor. Set entity if you have multiple vehicles.",
  历史快照: "Saved report",
  暂无数据: "No data",
  已读取: "Online",
  部分可用: "Partial data",
  暂无车况: "No vehicle data",
  正在充电: "Charging",
  已插枪: "Plugged in",
  未充电: "Not charging",
  充电状态未知: "Charging status unknown",
  纯电续航: "EV range",
  预计续航: "Est. range",
  总里程: "Odometer",
  车内: "Cabin",
  "车辆上报 ": "Reported ",
  充电功率: "Power",
  充电电流: "Current",
  剩余时间: "Time left",
  行程月报: "Monthly trips",
  选择行程月份: "Trip month",
  行驶里程: "Distance",
  行程次数: "Trips",
  次: "",
  行驶时间: "Drive time",
  用电量: "Electricity",
  燃油用量: "Fuel",
  纯电占比: "EV share",
  " · 显示上次快照": " · Last saved data",
  月报未启用: "Reports off",
  暂无本月行程数据: "No trips available",
  家庭用电: "Energy",
  "kWh · 本月合计": "kWh · This month",
  "住宅 ": "Home ",
  "家充 ": "Charger ",
  住宅: "Home",
  家充: "Charger",
  合计: "Total",
  家充谷电: "Off-peak",
  家充估费: "Est. cost",
  百公里家充: "Per 100 km",
  元: "CNY",
  "数据截至 ": "As of ",
  "按家充电价估算，不含外充及燃油。":
    "Home charging only. Excludes public charging and fuel.",
  "正在连接…": "Connecting…",
  连接超时: "Connection timed out",
  视频已断开: "Disconnected",
  "直播中 · 静音": "Live · Muted",
  "已达 2 分钟观看上限": "Two-minute limit reached",
  "无法连接，请检查上游服务和车辆权限":
    "Check the upstream service and vehicle permissions.",
  已停止观看: "Stopped",
  "页面已隐藏，视频已停止": "Stopped because the page is hidden",
  已更新: "Updated",
  本轮未更新: "No update",
  查询失败: "Fetch failed",
  上游不可用: "Source unavailable",
  未识别月报字段: "Unrecognized report fields",
  哨兵视频: "Sentry video",
  "仅手动开启 · 最长 2 分钟": "Manual only · 2 min limit",
  开始观看: "Watch",
  结束观看: "Stop",
};
function translate(zh) {
  return (key) => (zh ? key : Object.hasOwn(english, key) ? english[key] : key);
}
const fmt = (v, max = 1) =>
  Number.isFinite(v)
    ? v.toLocaleString("zh-CN", { maximumFractionDigits: max })
    : "—";
const stamp = (v, zh) =>
  v && Number.isFinite(Date.parse(v))
    ? new Date(v).toLocaleString(zh ? "zh-CN" : "en-GB", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const sdkUrl = "/api/zeekr/volcengine-rtc-4.69.2.js";
const loadSdk = () => import(sdkUrl);
const strings = {
  off: "月报未启用",
  ok: "已更新",
  skipped: "本轮未更新",
  error: "查询失败",
  unavailable: "上游不可用",
  unmapped: "未识别月报字段",
};
const metric = (title, value, unit = "", precision = 1) =>
  '<div class="metric"><span>' +
  esc(title) +
  "</span><strong>" +
  fmt(value, precision) +
  "</strong><small>" +
  esc(unit) +
  "</small></div>";

export class LiveView {
  constructor(target, status, sdk = loadSdk) {
    this.el = target;
    this.status = status;
    this.sdk = sdk;
    this.epoch = 0;
  }
  async open(hass, data, confirmFn) {
    if (
      this.active ||
      !hass?.user?.is_admin ||
      data.video_enabled !== true ||
      !data.plus_entry ||
      !confirmFn()
    )
      return;
    const id = ++this.epoch;
    const current = () => this.active && this.epoch === id;
    this.active = true;
    this.status("正在连接…", true);
    this.deadline = setTimeout(() => this.stop("连接超时"), 30000);
    try {
      const { default: rtc, MediaType, StreamIndex } = await this.sdk();
      if (!current()) return;
      const target = await hass.callWS({
        type: "zeekr_plus/video_target",
        entry_id: data.plus_entry,
      });
      if (!current() || !target?.vin) throw new Error();
      const room = await hass.callWS({
        type: "zeekr/start_sentinel",
        vin: target.vin,
      });
      if (!current()) return;
      if (!room?.roomId || !room.accessToken || !room.userId || !room.appId)
        throw new Error();
      const engine = rtc.createEngine(room.appId);
      this.engine = engine;
      const events = rtc.events;
      const end = () => {
        if (current()) this.stop("视频已断开");
      };
      engine.on(events.onError, end);
      engine.on(events.onUserPublishStream, async (ev) => {
        if (
          !current() ||
          this.remote ||
          !ev.userId ||
          ![MediaType.VIDEO, MediaType.AUDIO_AND_VIDEO].includes(ev.mediaType)
        )
          return;
        this.remote = ev.userId;
        try {
          await engine.setRemoteVideoPlayer(StreamIndex.STREAM_INDEX_MAIN, {
            userId: ev.userId,
            renderDom: this.el,
          });
        } catch {
          end();
        }
      });
      engine.on(events.onUserUnpublishStream, (ev) => {
        if (ev.userId === this.remote && ev.mediaType !== MediaType.AUDIO)
          end();
      });
      engine.on(events.onUserLeave, (ev) => {
        if ((ev.userId || ev.userInfo?.userId) === this.remote) end();
      });
      engine.on(events.onRemoteVideoFirstFrame, (ev) => {
        if (!current() || !this.remote || ev.userId !== this.remote) return;
        clearTimeout(this.deadline);
        this.status("直播中 · 静音", true);
      });
      this.limit = setTimeout(() => this.stop("已达 2 分钟观看上限"), 120000);
      await engine.joinRoom(
        room.accessToken,
        room.roomId,
        { userId: room.userId },
        {
          isAutoPublish: false,
          isAutoSubscribeAudio: false,
          isAutoSubscribeVideo: true,
        },
      );
    } catch {
      if (current()) await this.stop("无法连接，请检查上游服务和车辆权限");
    }
  }
  async stop(message = "已停止观看") {
    ++this.epoch;
    clearTimeout(this.deadline);
    clearTimeout(this.limit);
    this.active = false;
    this.remote = null;
    const engine = this.engine;
    this.engine = null;
    this.el.replaceChildren();
    this.status(message, false);
    if (engine) {
      try {
        await Promise.race([
          engine.leaveRoom(),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      } catch {
        /* release the local player even after disconnect */
      }
      try {
        engine.destroy();
      } catch {
        /* already released */
      }
    }
  }
}

const icons = {
  padlock:
    '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  window: '<path d="M3 18V12l6-7h10a2 2 0 0 1 2 2v11zm0-6h18m-7 3h4"/>',
  trunk:
    '<path d="M3 11h14l3 3v4h-4m-4 0H7m-4 0H2v-4l1-3 5-5h6l3 5m0-6 5-2m-5 8 4-6"/><circle cx="5" cy="18" r="2"/><circle cx="14" cy="18" r="2"/>',
  port: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m13 8-4 5h6l-4 4"/>',
  shield:
    '<path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z"/><circle cx="12" cy="11" r="3"/>',
  fan: '<circle cx="12" cy="12" r="2.2"/><path d="M10 10C4 3 15 0 15 5l-2 5m1 0c7-6 10 5 5 5l-5-2m0 1c6 7-5 10-5 5l2-5m-1 0c-7 6-10-5-5-5l5 2"/>',
  toggles:
    '<rect x="3" y="4" width="18" height="6" rx="3"/><rect x="3" y="14" width="18" height="6" rx="3"/><path d="M7 7h1m8 10h1"/>',
  tire: '<path d="M6 4C3 8 2 14 5 19h14c3-5 2-11-1-15M7 19v2m3-2v2m4-2v2m3-2v2M12 7v5m0 3v.2"/>',
  trip: '<circle cx="5" cy="17" r="2.5"/><circle cx="19" cy="7" r="2.5"/><path d="M7.5 17h9a2.5 2.5 0 0 0 0-5h-9a2.5 2.5 0 0 1 0-5h9"/>',
  grid: '<path d="M3 10 12 3l9 7v10H3z"/><path d="m13 8-4 6h6l-4 5"/>',
  camera:
    '<path d="M1.5 12s4-7 10.5-7 10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12Z"/><circle cx="12" cy="12" r="3.5"/>',
  cabin:
    '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0ZM12 11v6M17 6h3M17 9h2"/>',
  distance: '<path d="M4 20 8 4M20 20 16 4M12 5v2m0 4v2m0 4v3"/>',
  plug: '<path d="M9 3v5m6-5v5M6 8h12v3a6 6 0 0 1-12 0ZM12 17v4"/>',
};
const icon = (name) =>
  `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const styles = `
:host{display:block;container-type:inline-size;color-scheme:dark;--ink:#f6f7fa;--dim:#b1b4bb;--base:#17181b;--plate:#202125;--line:#ffffff19;--accent:#64d995;--blue:#8ab9ff;--hint:#eabe7b}
*{box-sizing:border-box}
ha-card{display:block;overflow:hidden;border-radius:22px;border:1px solid var(--line);background:var(--base);color:var(--ink);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft Yahei",sans-serif;font-variant-numeric:tabular-nums;box-shadow:0 12px 40px #0001;--pad:clamp(16px,4.2cqw,36px)}
h2,h3,p{margin:0}h2{font-weight:600;font-size:clamp(26px,4cqw,36px);line-height:1.2;letter-spacing:-.7px;overflow-wrap:anywhere}
h3{font-size:16px;display:flex;align-items:center;gap:10px;font-weight:600}
h3 svg{color:var(--dim)}
span,small,p,time{color:var(--dim);font-size:13px}
.flex,.summary,.soc,.sub,.status,.key{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.flex{justify-content:space-between}
header{position:relative;isolation:isolate;padding:var(--pad) var(--pad) 0;background:radial-gradient(ellipse at 71% 46%,#474b51 0%,#292b30 37%,transparent 71%),linear-gradient(#222327,var(--base) 88%)}
.hero{position:relative;display:grid;grid-template-columns:minmax(0,34%) minmax(0,66%);align-items:center;min-height:205px}
.info{position:relative;z-index:1;align-self:start}
.status{margin-top:9px;gap:7px;font-size:13px;color:var(--dim)}
.status i{width:7px;height:7px;border-radius:50%;background:var(--accent)}
.warn{color:var(--hint)}.warn i{background:currentColor}
.soc{margin-top:clamp(21px,4.8cqw,52px);font-weight:500;letter-spacing:-.65px;font-size:23px;gap:12px}
.cell{position:relative;width:42px;height:19px;padding:2px;border:1.5px solid #bec2c9;border-radius:5px}
.cell:after{content:"";position:absolute;width:3px;height:8px;background:#bec2c9;left:calc(100% + 3px);top:4px;border-radius:0 2px 2px 0}
.cell i{display:block;height:100%;border-radius:2px;background:var(--accent)}
.range{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;margin-top:5px}
.range b{font-size:clamp(39px,6.7cqw,60px);line-height:1.1;letter-spacing:-2.5px;font-weight:500}
.range span{color:var(--ink);font-size:18px}
.range small{margin-left:4px}
.car{position:relative;display:flex;align-items:center;justify-content:center;margin:0 -1% 0 -2%;isolation:isolate}
.car:before{position:absolute;content:"";bottom:2%;left:6%;width:90%;height:24%;background:radial-gradient(ellipse,#0009,transparent 66%);z-index:-1}
.car img{width:100%;height:auto;max-height:330px;object-fit:contain;display:block;filter:drop-shadow(0 8px 6px #0003)}
.simple{grid-template-columns:1fr;min-height:0}.simple .info{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.simple .soc{margin:0}
.summary{padding:20px 0 21px;justify-content:flex-start;gap:clamp(12px,3.6cqw,34px)}
.summary .sub{gap:6px;font-size:14px;font-weight:500}
.sub svg{width:19px;color:var(--dim)}
.summary time{margin-left:auto;font-size:12px}
.panels{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0 14px 14px}
section{background:var(--plate);padding:20px;border-radius:16px;min-width:0}
.section-title{min-height:44px}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px 8px;margin:18px 0 0}
.metric{min-width:0;overflow-wrap:anywhere}
.metric span{display:block;margin-bottom:3px;font-size:12px}
.metric strong,.total b{font-size:clamp(19px,2.55cqw,24px);font-weight:500;letter-spacing:-.45px}
.metric small,.total small{font-size:11px;margin-left:4px;white-space:nowrap}
.total{margin-top:14px}.total b{font-size:30px}
.track{display:flex;gap:3px;height:6px;border-radius:3px;overflow:hidden;margin:12px 0 11px}
.track i{background:var(--blue)}.track i+i{background:var(--accent)}
.legend{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
.key{gap:6px;font-size:12px}
.key:before{content:"";background:var(--blue);border-radius:50%;width:7px;height:7px}.key+.key:before{background:var(--accent)}
.key b{font-weight:500;color:var(--ink)}
.charge{border-top:1px solid var(--line);padding:16px 0 21px;margin:0}
.charge .metric strong{font-size:19px}
.note{font-size:12px;line-height:1.6;margin-top:15px}
.empty{display:grid;align-content:center;justify-items:center;padding:28px 0 22px;gap:8px;color:var(--dim)}
.empty svg{width:34px;height:34px;opacity:.7}.empty strong{font-weight:500;font-size:15px;color:var(--ink)}
select,button{min-height:44px;min-width:44px;cursor:pointer;border:none;font:inherit;color:var(--ink);border-radius:10px;background:#303136;padding:0 15px;font-size:13px;transition:background .18s}
select{font-size:13px;color:var(--dim);padding:0 3px 0 10px;background:transparent}
select:disabled{appearance:none;cursor:default;opacity:1}
select:enabled:hover,button:hover{background:#42444b}
button:focus-visible,select:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
#player{margin:0 14px 14px;padding:18px 20px}
#status{margin:4px 0 0 32px;font-size:12px}
#screen{background:#07080a;aspect-ratio:16/9;overflow:hidden;margin-top:15px;border-radius:12px}
#screen video{width:100%;height:100%;object-fit:contain}
#stop{color:#ffafa5}
[hidden]{display:none!important}
@container(max-width:760px){.panels{grid-template-columns:1fr}.hero{min-height:0}.summary time{margin:0}.metric strong{font-size:21px}.soc{margin-top:16px}.range b{font-size:38px}.range small{margin:0}}
@container(max-width:560px){
header{padding:22px 20px 0;background:radial-gradient(ellipse at 50% 48%,#414449 0%,transparent 65%),linear-gradient(#24262b,var(--base) 87%)}
.hero{display:block}.info{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap}
.soc{margin-top:0;justify-content:flex-end;font-size:19px;line-height:1.4}.cell{width:34px;height:16px;border-radius:4px}.cell:after{top:3px;height:7px}
.range{justify-content:flex-end;gap:4px;margin-top:4px}.range b,.range span,.range small{font-size:13px;font-weight:400;letter-spacing:0;color:var(--dim)}
.car{margin:14px -4% 0}.summary{padding:16px 0 20px;justify-content:space-between}
.summary .sub,.summary .sub span{font-size:13px}.summary .sub svg{width:16px}
.panels{padding:0 9px 9px;gap:9px}section{padding:14px 15px 18px}#player{margin:0 9px 9px;padding:16px 15px}
.grid{gap:15px 6px}.metric strong{font-size:19px}.metric small{margin-left:3px}
}
@container(max-width:340px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}#status{margin-left:0}.key{font-size:11px}.summary{gap:7px}section{padding:12px}header{padding:17px 14px 0}}
.switches{grid-column:1/-1}
.features{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-top:8px}
.feature{border-radius:13px;padding:14px;background:#2c2d32;line-height:1.4}
.feature-top{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:11px;color:#d7dbe0}
.feature-top i{width:29px;height:17px;display:flex;align-items:center;border-radius:10px;background:#646771;padding:3px}
.feature-top i:after{content:"";width:11px;height:11px;border-radius:50%;background:#fff}
.feature.on i{background:var(--accent);justify-content:flex-end}
.feature.on i:after{background:#16231c}
.feature.on svg{color:var(--accent)}
.feature.na i{background:transparent;border:1px dashed #838792;justify-content:center}
.feature.na i:after{width:9px;height:1px;background:#afb3bc}
.feature.na svg{color:var(--dim)}
.feature strong{font-size:14px;font-weight:500;display:block;margin-bottom:2px}
.feature span{font-size:12px}
@container(max-width:705px){.features{grid-template-columns:repeat(3,minmax(0,1fr))}.feature{padding:12px}.feature-top{margin-bottom:8px}}
@container(max-width:390px){.feature{padding:10px 9px}.feature-top svg{width:19px}.feature strong{font-size:13px}.features{gap:6px}}
@container(max-width:290px){.features{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tires{grid-column:1/-1;background:radial-gradient(ellipse at 50% 48%,#32353a,transparent 55%),var(--plate)}
.axles{display:grid;grid-template-columns:minmax(0,1fr) clamp(86px,30%,144px) minmax(0,1fr);grid-template-rows:1fr 1fr;align-items:center;max-width:560px;isolation:isolate;margin:8px auto 6px}
.plan{grid-area:1/2/3/3;position:relative;aspect-ratio:0.45;align-self:stretch;display:flex;align-items:center;justify-content:center;width:100%}
.plan img{display:block;object-fit:contain;width:100%;height:100%;position:absolute;filter:drop-shadow(0 9px 9px #0007)}
.wheel{display:flex;position:relative;justify-content:center;flex-direction:column;align-items:flex-start;min-width:0;padding-inline:clamp(0px,1.5cqw,14px)}
.front_left{grid-area:1/1}.front_right{grid-area:1/3}.rear_left{grid-area:2/1}.rear_right{grid-area:2/3}
.front_right,.rear_right{align-items:flex-end}
.wheel .side{font-size:13px;color:var(--dim)}
.wheel .psi{line-height:1.35;display:flex;align-items:baseline;gap:4px}
.psi b{font-weight:530;font-size:clamp(20px,4.9cqw,29px);letter-spacing:-.6px}
.psi small{font-size:clamp(11px,2.9cqw,13px)}
.temp{display:flex;gap:3px;align-items:center;color:var(--dim);line-height:1.25;margin-top:3px}
.temp svg{width:16px;height:16px}
.wheel:before,.wheel:after{position:absolute;content:"";right:3%;top:48%;background:#9ba4b0;z-index:-1}
.wheel:before{height:1px;width:max(0px,calc(95% - 111px));opacity:.6}
.wheel:after{height:6px;width:6px;margin-top:-2.5px;border-radius:50%}
.front_right:before,.front_right:after,.rear_right:before,.rear_right:after{left:3%;right:auto}
.wheel-note{font-size:12px;text-align:center;margin-top:16px}
@container(max-width:510px){.wheel{padding-inline:0}.wheel:before{width:max(0px,calc(95% - 84px))}.axles{margin-top:12px}.temp span,.wheel .side{font-size:12px}}
@container(max-width:344px){.wheel:after,.wheel:before{display:none}.wheel .psi{gap:2px}.psi b{font-size:19px}.axles{grid-template-columns:minmax(0,1fr) 32% minmax(0,1fr)}}


.compact.axles{grid-template-columns:1fr 1fr;gap:12px;max-width:none}
.compact .wheel{grid-area:auto;background:#2a2c31;padding:14px 16px;align-items:flex-start;border-radius:12px}
.compact .wheel:before,.compact .wheel:after,.compact .plan{display:none}
.car img.product,.car img.studio{aspect-ratio:2/1;object-fit:cover;border-radius:16px;max-height:none;background:#e7e8eb;filter:none}
.car:has(.product),.car:has(.studio){margin:0}
.photo-error{display:block;padding:18px;color:var(--dim);text-align:center}
@container(max-width:560px){.car:has(.product),.car:has(.studio){margin:16px 0 0}.feature strong{font-size:12px}.compact.axles{gap:8px}}
@media(prefers-reduced-motion:reduce){select,button{transition:none}}
`;

// Public product-page references only. No vendor artwork is shipped with the card.
const officialPhotos = {
  "8X": {
    source:
      "https://www.zeekrlife.com/toReserve?modelInfoId=11&modelYearCode=GMY_Z012_01",
    black:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC008_Z012PC015_Z012PC021.webp",
    white:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC009_Z012PC015_Z012PC021.webp",
  },
  "7X": {
    source:
      "https://www.zeekrlife.com/toReserve?modelInfoId=8&modelYearCode=GMY_7X_03",
    black:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC006_Z008PC035_Z008PC036_Z008PC033.webp",
    white:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC003_Z008PC035_Z008PC036_Z008PC033.webp",
  },
  "9X": {
    source:
      "https://www.zeekrlife.com/toReserve?modelInfoId=10&modelYearCode=GMY_9X_01",
    black:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC002_Z011PC021_Z011PC026.webp",
    white:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC003_Z011PC021_Z011PC026.webp",
  },
  "001": {
    source:
      "https://www.zeekrlife.com/toReserve?modelInfoId=1&modelYearCode=GMY_001_06",
    black:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C007_Z001S001_Z001PC112_Z001PC111.webp",
    white:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C001_Z001S001_Z001PC112_Z001PC111.webp",
  },
  "009": {
    source:
      "https://www.zeekrlife.com/toReserve?modelInfoId=2&modelYearCode=GMY_009_06",
    black:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC001_Z009PC005_Z009PC058.webp",
    white:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC002_Z009PC005_Z009PC058.webp",
  },
  X: {
    source: "https://www.zeekr.eu/models/x",
    black: "https://www.datocms-assets.com/128969/1744702729-x-pc4.png",
    white: "https://www.datocms-assets.com/128969/1744281589-x-pc3.png",
  },
  "007": {
    source:
      "https://www.zeekrlife.com/toReserve?modelInfoId=5&modelYearCode=GMY_007__03",
    black:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/5/74/v2/Z005PC095_Z005PC096_Z005PC070.webp",
  },
  "007 GT": {
    source:
      "https://www.zeekrlife.com/toReserve?modelInfoId=9&modelYearCode=GMY_007_GT__02",
    black:
      "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/9/71/v3/Z010PC075_Z010PC076_Z010PC078_Z010PC061.webp",
  },
};
const models = Object.keys(officialPhotos);
const chinese = (config, hass) =>
  /^zh(?:-|$)/i.test(config?.language || hass?.language || "en");
const modelOf = (cfg) =>
  cfg.model ||
  (/(?:^|[^a-z0-9])8x(?![a-z0-9])/i.test(cfg.title || "") ? "8X" : "");
function photosFor(cfg) {
  const model = modelOf(cfg);
  return Object.hasOwn(officialPhotos, model) ? officialPhotos[model] : {};
}
function photoFor(cfg) {
  if (!["black", "white"].includes(cfg.official_color)) return "";
  return photosFor(cfg)[cfg.official_color] || "";
}
function photoMarkup(src, label) {
  const kind = src.startsWith("https://zeekrlife-oss.zeekrlife.com/")
    ? "product"
    : src.startsWith("https:")
      ? "studio"
      : "local";
  return `<img referrerpolicy="no-referrer" class="${kind}" src="${esc(src)}" alt="${esc(label)}">`;
}
function guardPhotos(root, zh) {
  for (const img of root.querySelectorAll("img")) {
    const fail = () => {
      if (!root.contains(img)) return;
      const note = document.createElement("span");
      note.className = "photo-error";
      note.textContent = zh
        ? "图片加载失败，请在编辑器中选择本地图。"
        : "Image unavailable. Choose a local file in the editor.";
      if (img.closest(".plan")) img.closest(".axles").classList.add("compact");
      img.replaceWith(note);
    };
    img.onerror = fail;
    if (img.complete && !img.naturalWidth && img.getAttribute("src")) fail();
  }
}
// Use the existing HA state snapshot only. Never request an upstream refresh.
const positions = [
  ["front_left", "左前"],
  ["front_right", "右前"],
  ["rear_left", "左后"],
  ["rear_right", "右后"],
];
const artwork = (value) =>
  typeof value === "string" &&
  value.length < 400000 &&
  (/^data:image\/(?:webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(value) ||
    (/^\/local\/[a-zA-Z0-9_./-]+\.(?:png|webp|jpe?g)$/i.test(value) &&
      !value.includes("..")))
    ? value
    : "";

const pressureFactors = new Map([
  ["kPa", 1],
  ["cbar", 1],
  ["bar", 100],
  ["Pa", 0.001],
  ["hPa", 0.1],
  ["mbar", 0.1],
  ["MPa", 1000],
  ["psi", 6.894757293],
  ["PSI", 6.894757293],
]);
function reading(entity, kind) {
  if (
    !entity ||
    !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(String(entity.state).trim())
  )
    return null;
  const n = Number(entity.state),
    u = entity.attributes?.unit_of_measurement;
  if (!Number.isFinite(n)) return null;
  if (kind === "pressure") {
    const factor = pressureFactors.get(u);
    return factor && n >= 0 && Number.isFinite(n * factor)
      ? Math.round(n * factor)
      : null;
  }
  return u === "°C" ? n : u === "°F" ? (n - 32) / 1.8 : null;
}

const features = [
  ["lock", "车锁", "padlock", "已锁", "未锁"],
  ["windows", "车窗", "window", "已开", "已关"],
  ["trunk", "后备箱", "trunk", "已开", "已关"],
  ["charge_port", "充电口", "port", "已开", "已关"],
  ["sentry", "哨兵模式", "shield", "已开", "已关"],
  ["climate", "空调", "fan", "已开", "已关"],
];
function readSwitches(hass, cfg, slots) {
  return features.map(([key]) => {
    const id = cfg.switches ? cfg.switches[key] : slots[key];
    if (
      typeof id !== "string" ||
      !/^(?:lock|switch|cover|sensor|binary_sensor|climate)\.[a-z0-9_]+$/.test(
        id,
      )
    )
      return null;
    const state = String(hass.states[id]?.state || "")
      .trim()
      .toLowerCase();
    if (key === "lock")
      return state === "locked" ? true : state === "unlocked" ? false : null;
    if (state === "on" || state === "open") return true;
    if (state === "off" || state === "closed") return false;
    if (
      key === "climate" &&
      ["heat", "cool", "heat_cool", "auto", "dry", "fan_only"].includes(state)
    )
      return true;
    return null;
  });
}
function switchesPanel(values, zh) {
  const t = translate(zh);
  const items = features
    .map(([key, label, symbol, positive, negative], i) => {
      const v = values[i],
        state = v === null ? "未知" : v ? positive : negative;
      return `<div class="feature ${v === null ? "na" : v ? "on" : "off"}" data-key="${key}">
    <div class="feature-top">${icon(symbol)}<i aria-hidden="true"></i></div>
    <strong>${t(label)}</strong><span>${!zh && ["climate", "sentry"].includes(key) && v !== null ? (v ? "On" : "Off") : t(state)}</span>
   </div>`;
    })
    .join("");
  return `<section class="switches" aria-label="${t("车辆开关，只读")}"><div class="section-title flex"><h3>${icon("toggles")}${t("车辆开关")}</h3><span>${t("仅显示状态")}</span></div><div class="features">${items}</div></section>`;
}

function vehicleSources(hass) {
  const slots = Object.create(null),
    devices = new Set();
  const plusCount = Object.values(hass.states).filter(
    (s) => s.attributes.zeekr_plus === true,
  ).length;
  if (plusCount !== 1) return slots;
  for (const [id, state] of Object.entries(hass.states)) {
    if (!/^(?:sensor|switch|cover|climate|lock|binary_sensor)\./.test(id))
      continue;
    const meta = hass.entities?.[id],
      platform = meta?.platform;
    if (platform && !["zeekr", "zeekr_ev"].includes(platform)) continue;
    const name = state.attributes.friendly_name || "";
    if (!platform && !/zeekr|极氪|ji_ke/i.test(id + " " + name)) continue;
    const tire =
      /(?:^|_)(?:tire|tyre)_(pressure|temperature)_(front_left|front_right|rear_left|rear_right)$/i;
    const feature =
      /(?:^|_)(central_locking_status|sentry_mode|windows|trunk|charge_port|climate)$/i;
    const field = id.split(".")[1],
      title = name.replace(/\s+/g, "_");
    const token = tire.test(field) || feature.test(field) ? field : title;
    const match = tire.exec(token);
    let key;
    if (match && id.startsWith("sensor."))
      key = (match[2] + "_" + match[1]).toLowerCase();
    else {
      const option = feature.exec(token)?.[1].toLowerCase();
      if (!option) continue;
      key =
        { central_locking_status: "lock", sentry_mode: "sentry" }[option] ||
        option;
    }
    const group =
      meta?.device_id ||
      token.replace(match ? tire : feature, "").toLowerCase();
    if (!group) continue;
    devices.add(group);
    slots[key] = key in slots ? null : id;
  }
  return devices.size === 1 ? slots : Object.create(null);
}

function readWheels(hass, cfg, slots) {
  return positions.map(([key, label]) => {
    const row = cfg.tires?.[key];
    const read = (kind) => {
      const explicit = row?.[kind];
      const id = explicit || (!cfg.tires ? slots[key + "_" + kind] : null);
      return typeof id === "string" && /^sensor\.[a-z0-9_]+$/.test(id)
        ? reading(hass.states[id], kind)
        : null;
    };
    return {
      key,
      label,
      pressure: read("pressure"),
      temperature: read("temperature"),
    };
  });
}

function wheelPanel(wheels, src, zh) {
  const t = translate(zh);
  const notes = [];
  if (wheels.every((w) => w.pressure === null)) notes.push("未读取到胎压");
  if (wheels.every((w) => w.temperature === null)) notes.push("暂无胎温数据");
  const readings = wheels
    .map(
      ({ key, label, pressure, temperature }) =>
        `<div class="wheel ${key}" role="group" aria-label="${t(label)}">
       <div class="side">${t(label)}</div>
       <div class="psi"><b>${fmt(pressure, 0)}</b><small>kPa</small></div>
       <div class="temp">${icon("cabin")}<span>${fmt(temperature)} °C</span></div>
    </div>`,
    )
    .join("");
  return `<section class="tires" aria-label="${t("胎压监测")}">
    <div class="section-title flex"><h3>${icon("tire")}${t("胎压监测")}</h3><span>${t("胎压 / 胎温")}</span></div>
    <div class="axles ${src ? "" : "compact"}">
      ${src ? '<div class="plan">' + photoMarkup(src, t("车辆俯视图，车头朝上")) + "</div>" : ""}
      ${readings}
    </div>
    ${notes.length ? '<p class="wheel-note">' + notes.map(t).join(" · ") + "</p>" : ""}
  </section>`;
}

function sources(h) {
  return Object.keys(h?.states || {}).filter(
    (id) => h.states[id]?.attributes?.zeekr_plus === true,
  );
}
function profileSource(h, cfg) {
  const ids = cfg.entity ? [cfg.entity] : sources(h);
  const id = ids.length === 1 ? ids[0] : "";
  const state = h?.states?.[id];
  const attrs =
    state?.state !== "unavailable" && state?.attributes?.zeekr_plus === true
      ? state.attributes
      : null;
  const profile = attrs?.appearance;
  const key = JSON.stringify([
    h?.user?.id,
    id,
    attrs?.plus_entry,
    profile?.model,
    profile?.paint,
    profile?.revision,
  ]);
  return { id, profile, key };
}
// Only fetch stored HA artwork. Discard late replies after an account or vehicle change.
function appearance(host, redraw) {
  const h = host._hass,
    cfg = host.config;
  const { id, profile, key } = profileSource(h, cfg);
  if (
    host.pictures?.key !== key ||
    host.pictures?.connection !== h?.connection
  ) {
    const cache = (host.pictures = { key, connection: h?.connection });
    if (profile?.revision && h?.callWS) {
      h.callWS({ type: "zeekr_plus/photos", entity_id: id }).then(
        (files) => {
          if (host.pictures !== cache) return;
          cache.files = files;
          redraw();
        },
        () => {
          if (host.pictures === cache) cache.failed = true;
        },
      );
    }
  }
  if (
    !profile ||
    cfg.custom_model ||
    (cfg.model && cfg.model !== profile.model)
  )
    return cfg;
  const files = host.pictures.files;
  const paint =
    cfg.local_only || (profile.revision && !files) ? "" : profile.paint;
  return {
    ...cfg,
    model: profile.model === "custom" ? "" : profile.model,
    official_color: cfg.official_color || paint,
    vehicle_image:
      cfg.vehicle_image || (!cfg.official_color && files?.vehicle_image) || "",
    top_image: cfg.top_image || files?.top_image || "",
  };
}

// Images are chosen locally. The official configurator opens only on a user click.
class PlusCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  setConfig(config) {
    this.config = { ...config };
    this.render();
  }
  commit(changes) {
    const config = { ...this.config, ...changes };
    for (const key of Object.keys(changes))
      if (!config[key]) delete config[key];
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config },
        bubbles: true,
        composed: true,
      }),
    );
    this.render();
  }
  set hass(h) {
    const before = chinese(this.config, this._hass),
      old = this._hass;
    this._hass = h;
    if (
      this.config &&
      (before !== chinese(this.config, h) ||
        this.pictures?.key !== profileSource(h, this.config).key ||
        old?.connection !== h.connection ||
        sources(old).join() !== sources(h).join())
    )
      this.render();
  }
  render() {
    const c = appearance(this, () => this.render()),
      zh = chinese(c, this._hass),
      selected = modelOf(c),
      photos = photosFor(c);
    const text = (en, cn) => (zh ? cn : en);
    const option = (value, label, current) =>
      `<option value="${esc(value)}" ${value === current ? "selected" : ""}>${esc(label)}</option>`;
    const art = (field, label) => {
      const src =
        artwork(c[field]) || (field === "vehicle_image" ? photoFor(c) : "");
      return `<fieldset><legend>${label}</legend>
      ${src ? photoMarkup(src, label) : "<p>" + (field === "top_image" ? text("Front facing up", "车头朝上") : text("No photo selected", "未选车图")) + "</p>"}
      <label class="upload">${text("Upload image", "上传图片")}<input type="file" data-field="${field}" accept="image/png,image/jpeg,image/webp" aria-label="${label}"></label>
      ${this.config[field] ? '<button type="button" data-reset="' + field + '">' + text("Remove upload", "移除上传图片") + "</button>" : ""}
      </fieldset>`;
    };
    const root = this.shadowRoot;
    const palette = ["black", "white"]
      .map(
        (color) =>
          `<button type="button" data-paint="${color}" aria-pressed="${c.official_color === color && !artwork(c.vehicle_image)}" ${photos[color] ? "" : "disabled"}><i class="${color}"></i>${color === "black" ? text("Black", "黑色") : text("White", "白色")}</button>`,
      )
      .join("");
    root.innerHTML = `<style>

  *{box-sizing:border-box} :host{display:block;color:var(--primary-text-color)}
  label{display:grid;gap:6px;font-size:14px}select,input,button{background:var(--card-background-color,#fff);color:inherit;font:inherit;border:1px solid var(--divider-color,#888);border-radius:8px;min-height:44px;padding:8px;width:100%;cursor:pointer}
  input[type=text]{cursor:text}p{font-size:13px;line-height:1.65;color:var(--secondary-text-color)}a{color:var(--primary-color);text-decoration:underline}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  fieldset{border:1px solid var(--divider-color,#888);border-radius:12px;padding:10px;min-width:0;margin:0}
  fieldset img,fieldset p{display:block;width:100%;height:94px;object-fit:contain;margin:0;text-align:center}
  .upload{margin:8px 0;background:var(--secondary-background-color);border-radius:8px;min-height:44px;place-items:center;position:relative;overflow:hidden;cursor:pointer}
  .upload:focus-within{outline:2px solid var(--primary-color)}
  input[type=file]{position:absolute;opacity:0;inset:0}

    .palette{display:flex;gap:6px;margin:12px 0}.palette button{display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px}
    button[aria-pressed=true]{border:2px solid var(--primary-color,#4497ed);font-weight:600}
    button:disabled{opacity:.42;cursor:not-allowed}
    .palette i{width:14px;height:14px;display:inline-block;border-radius:50%;border:1px solid #888}.black{background:#191a1c}.white{background:#fff}
    fieldset img.product{object-fit:cover;border-radius:8px;aspect-ratio:2/1;height:auto}
    fieldset img.studio{background:#ddd;border-radius:8px}
    fieldset p{display:grid;place-content:center}
    .row>*{min-width:0}button,input,select{min-width:0}.upload{font-size:13px}
    </style>
    ${
      sources(this._hass).length > 1
        ? `<label style="margin-bottom:12px">${text("Vehicle data", "车况数据")}<select id="entity">${option("", text("Choose a vehicle", "请选择车辆"), c.entity || "")}${sources(
            this._hass,
          )
            .map((id) =>
              option(
                id,
                this._hass.states[id].attributes.friendly_name || id,
                c.entity,
              ),
            )
            .join("")}</select></label>`
        : ""
    }
    <div class="row"><label>${text("Model", "车型")}<select id="model">${option("", text("Custom", "自定义"), selected)}${[...models, ...(selected && !models.includes(selected) ? [selected] : [])].map((m) => option(m, m, selected)).join("")}</select></label>
    <label>${text("Language", "语言")}<select id="language">${option("", text("Home Assistant", "跟随 HA"), c.language || "")}${option("en", "English", c.language)}${option("zh-Hans", "简体中文", c.language)}</select></label></div>
    <label style="margin-top:10px">${text("Title", "标题")}<input type="text" value="${esc(c.title || "")}" placeholder="${selected ? esc(text("Zeekr ", "极氪 ") + selected) : text("My Zeekr", "我的极氪")}"></label>
    <p>${photos.source ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(photos.source) + '">' + text("Official model page", "官网车型页") + " ↗</a> · " : ""}${text("Choosing a color loads a photo from the official website’s CDN. Use Local for offline use.", "选择车色会从官网 CDN 加载原图。离线使用请选本地。")}</p>
    <div class="palette"><button type="button" data-paint="" aria-pressed="${!photoFor(c) || !!artwork(c.vehicle_image)}">${text("Local", "本地")}</button>${palette}</div>
    ${photos.black && !photos.white ? "<p>" + text("Only black is verified for this model.", "该车型只确认了黑色官方图。") + "</p>" : ""}
    <div class="row">${art("vehicle_image", text("Exterior", "外观主图"))}${art("top_image", text("Top view", "胎压俯视图"))}</div>
    <p>${text("Use images you have permission to use. Uploads stay in your HA dashboard configuration. Changing models clears uploads and keeps entity bindings.", "仅使用有权使用的图片。上传文件随仪表盘配置保存在 HA。切换车型清空自选图，保留实体绑定。")}</p>
    <button type="button" id="inherit">${text("Use integration defaults", "使用集成外观")}</button>
    <div role="alert"></div>`;
    guardPhotos(root, zh);
    const defaults = {
      model: "",
      custom_model: false,
      vehicle_image: "",
      top_image: "",
      official_color: "",
      local_only: false,
    };
    root.querySelector("#inherit").onclick = () => this.commit(defaults);
    const entityPicker = root.querySelector("#entity");
    if (entityPicker)
      entityPicker.onchange = (e) =>
        this.commit({ ...defaults, entity: e.target.value });
    root.querySelector("#model").onchange = (e) => {
      const model = e.target.value;
      const defaultTitles = [
        "我的极氪",
        "My Zeekr",
        "极氪 " + selected,
        "极氪" + selected,
        "Zeekr " + selected,
      ];
      const title = defaultTitles.includes(c.title) ? "" : c.title;
      const color = photoFor({
        model,
        official_color: this.config.official_color,
      })
        ? this.config.official_color
        : "";
      this.commit({
        model,
        custom_model: !model,
        title,
        official_color: color,
        vehicle_image: "",
        top_image: "",
      });
    };
    root.querySelector("#language").onchange = (e) =>
      this.commit({ language: e.target.value });
    for (const b of root.querySelectorAll("[data-paint]"))
      b.onclick = () => {
        const color = b.dataset.paint;
        this.commit(
          color
            ? { official_color: color, vehicle_image: "", local_only: false }
            : { official_color: "", local_only: true },
        );
      };
    root.querySelector("input[type=text]").onchange = (e) =>
      this.commit({ title: e.target.value.trim() });
    for (const b of root.querySelectorAll("[data-reset]"))
      b.onclick = () => this.commit({ [b.dataset.reset]: "" });
    for (const input of root.querySelectorAll("[data-field]"))
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        let bitmap;
        try {
          if (
            !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size > 8 * 1024 * 1024
          )
            throw Error();
          bitmap = await createImageBitmap(file);
          if (!input.isConnected || !root.contains(input)) return;
          const canvas = document.createElement("canvas");
          const scale = Math.min(
            1,
            1200 / Math.max(bitmap.width, bitmap.height),
          );
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          canvas
            .getContext("2d")
            .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const value = canvas.toDataURL("image/webp", 0.89);
          if (!artwork(value)) throw Error();
          this.commit({
            [input.dataset.field]: value,
            ...(input.dataset.field === "vehicle_image"
              ? { official_color: "" }
              : {}),
          });
        } catch {
          root.querySelector("[role=alert]").textContent = text(
            "Choose a smaller JPG, PNG or WebP file (max 8 MB).",
            "请使用更小的 JPG、PNG 或 WebP 图片，最大 8 MB。",
          );
        } finally {
          bitmap?.close();
        }
      };
  }
}
if (!customElements.get("zeekr-plus-card-editor"))
  customElements.define("zeekr-plus-card-editor", PlusCardEditor);

export class ZeekrPlusCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("zeekr-plus-card-editor");
  }
  static getStubConfig(hass) {
    const ids = sources(hass);
    return ids.length === 1 ? { entity: ids[0] } : {};
  }
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${styles}</style><ha-card>
      <main></main>
      <section id="player" hidden>
        <div class="flex"><div><h3>${icon("camera")}哨兵视频</h3><p id="status" aria-live="polite">仅手动开启 · 最长 2 分钟</p></div><div>
          <button id="watch">开始观看</button><button id="stop" hidden>结束观看</button>
        </div></div>
        <div id="screen" hidden></div>
      </section></ha-card>`;
    this.$ = (k) => root.querySelector(k);
    this.live = new LiveView(this.$("#screen"), (msg, active) => {
      this.$("#status").textContent = translate(this.zh)(msg);
      this.$("#watch").hidden = active;
      this.$("#stop").hidden = !active;
      this.$("#screen").hidden = !active;
    });
    this.$("#watch").onclick = () => {
      if (!this.data || document.hidden || !this.isConnected) return;
      this.live.open(this._hass, this.data, () =>
        window.confirm(
          !this.zh
            ? "Live video can wake the vehicle and use mobile data. Only continue if you are allowed to view its surroundings. Start video?"
            : "开启「" +
                (this.config.title || "极氪") +
                "」的实时视频可能唤醒车辆并消耗流量。请确保有权查看周围画面。继续吗？",
        ),
      );
    };
    this.$("#stop").onclick = () => this.live.stop();
    this.onHide = () => {
      if (document.hidden && this.live.active)
        this.live.stop("页面已隐藏，视频已停止");
    };
    this.$("main").onchange = (e) => {
      if (e.target.tagName === "SELECT") {
        this.period = e.target.value;
        this.draw();
      }
    };
  }
  setConfig(config) {
    if (this.live.active) this.live.stop();
    this.config = config;
    this.period = null;
    this.rendered = false;
    this.lastState = null;
    this.update();
  }
  set hass(hass) {
    this._hass = hass;
    this.update();
  }
  connectedCallback() {
    document.addEventListener("visibilitychange", this.onHide);
  }
  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this.onHide);
    if (this.live.active) this.live.stop();
  }
  getCardSize() {
    return 21;
  }
  update() {
    if (!this._hass || !this.config) return;
    const h = this._hass;
    const list = this.config.entity
      ? [h.states[this.config.entity]]
      : Object.values(h.states).filter((s) => s.attributes.zeekr_plus === true);
    const source = list.length === 1 ? list[0] : null;
    const admin = !!h.user?.is_admin;
    // Reuse the selected sensor IDs across unrelated HA updates.
    const count = Object.keys(h.states).length;
    if (
      !this.rendered ||
      this.registry !== h.entities ||
      this.count !== count ||
      this.lastState !== source
    ) {
      this.registry = h.entities;
      this.count = count;
      this.wheelSlots = vehicleSources(h);
    }
    const wheels = readWheels(h, this.config, this.wheelSlots);
    const switches = readSwitches(h, this.config, this.wheelSlots);
    const zh = chinese(this.config, h);
    const signature = JSON.stringify([
      wheels,
      switches,
      zh,
      h.user?.id,
      h.connection !== this.pictures?.connection,
    ]);
    if (
      signature === this.wheelSignature &&
      this.lastState === source &&
      this.lastAdmin === admin &&
      this.rendered
    )
      return;
    if (
      this.live.active &&
      (!admin ||
        !source?.attributes?.video_enabled ||
        source.attributes.plus_entry !== this.data?.plus_entry ||
        source.state === "unavailable")
    )
      this.live.stop();
    this.zh = zh;
    const t = translate(zh);
    this.$("#player h3").innerHTML = icon("camera") + t("哨兵视频");
    this.$("#watch").textContent = t("开始观看");
    this.$("#stop").textContent = t("结束观看");
    if (!this.live.active)
      this.$("#status").textContent = t("仅手动开启 · 最长 2 分钟");
    this.wheels = wheels;
    this.switches = switches;
    this.wheelSignature = signature;
    this.lastState = source;
    this.lastAdmin = admin;
    this.rendered = true;
    this.data =
      source?.attributes.zeekr_plus === true && source.state !== "unavailable"
        ? source.attributes
        : null;
    this.$("#player").hidden = !(this.data?.video_enabled && admin);
    if (!this.data) {
      this.pictures = null;
      this.$("main").innerHTML =
        "<section>" +
        t("请选择一个可用的 Zeekr Plus 车况数据实体。多车时需指定 entity。") +
        "</section>";
      return;
    }
    this.draw();
  }
  draw() {
    const zh = this.zh,
      t = translate(zh),
      stat = (title, value, unit, precision) =>
        metric(t(title), value, t(unit), precision);
    const d = this.data,
      f = fmt;
    const months = [...new Set([d.period, ...Object.keys(d.history || {})])]
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort()
      .reverse();
    const selected = months.includes(this.period) ? this.period : d.period;
    const r = d.history?.[selected] || {};
    const status =
      selected === d.period
        ? d.report_status
        : selected === d.previous_period
          ? d.previous_status
          : "archive";
    const report =
      status === "archive" ? "历史快照" : strings[status] || "暂无数据";
    const msg =
      d.source === "online"
        ? "已读取"
        : d.source === "partial"
          ? "部分可用"
          : "暂无车况";
    const charge =
      d.charging === true
        ? "正在充电"
        : d.plugged === true
          ? "已插枪"
          : d.charging === false
            ? "未充电"
            : "充电状态未知";
    const display = appearance(this, () => {
      if (this.data) this.draw();
    });
    const title = esc(
      display.title ||
        (display.model
          ? (zh ? "极氪 " : "Zeekr ") + display.model
          : zh
            ? "我的极氪"
            : "My Zeekr"),
    );
    const is8X = String(modelOf(display)).toUpperCase() === "8X";
    const hero = artwork(display.vehicle_image) || photoFor(display);
    const top = artwork(display.top_image);
    const hasReport = !!Object.keys(r).length;
    const hasSplit =
      Number.isFinite(d.total_kwh) &&
      d.total_kwh > 0 &&
      Number.isFinite(d.home_kwh) &&
      Number.isFinite(d.charge_kwh);
    const rate = hasSplit
      ? Math.max(0, Math.min(100, (100 * d.home_kwh) / d.total_kwh))
      : 0;
    const cell = Number.isFinite(d.soc) ? Math.max(0, Math.min(100, d.soc)) : 0;
    const label = t(d.source === "online" ? charge : msg);
    const line = (k, unit) =>
      Number.isFinite(d[k]) ? stat(unit[0], d[k], unit[1], 2) : "";
    const timeLabel = [
      d.home_date && t("住宅 ") + d.home_date,
      d.charge_date && t("家充 ") + d.charge_date,
    ]
      .filter(Boolean)
      .join(" · ");
    this.$("main").innerHTML = `
    <header>
      <div class="hero ${hero ? "" : "simple"}">
        <div class="info">
          <div><h2>${title}</h2>
            <div class="status ${d.source === "online" ? "" : "warn"}"><i></i>${label}</div>
          </div>
          <div>
            <div class="soc"><div class="cell" aria-hidden="true"><i style="width:${cell}%"></i></div>${f(d.soc)}%</div>
            <div class="range"><b>${f(d.range_km, 0)}</b><span>km</span><small>${is8X ? t("纯电续航") : t("预计续航")}</small></div>
          </div>
        </div>
        ${hero ? '<div class="car">' + photoMarkup(hero, zh ? "车辆外观图" : "Exterior") + "</div>" : ""}
      </div>
      <div class="summary">
        <div class="sub">${icon("distance")}<span>${t("总里程")}</span> ${f(d.odometer)} km</div>
        <div class="sub">${icon("cabin")}<span>${t("车内")}</span> ${f(d.temperature)} °C</div>
        ${d.reported ? "<time>" + t("车辆上报 ") + stamp(d.reported, zh) + "</time>" : ""}
      </div>
      ${d.charging === true ? '<div class="grid charge">' + stat("充电功率", d.kw, "kW", 2) + stat("充电电流", d.amps, "A") + stat("剩余时间", d.minutes_left, "min", 0) + "</div>" : ""}
    </header>
    <div class="panels">
    ${switchesPanel(this.switches, zh)}
    ${wheelPanel(this.wheels, top, zh)}
    <section>
      <div class="flex section-title"><h3>${icon("trip")}${t("行程月报")}</h3>
        <select aria-label="${t("选择行程月份")}" ${months.length === 1 ? "disabled" : ""}>
          ${months.map((m) => "<option " + (m === selected ? "selected" : "") + ">" + m + "</option>").join("")}
        </select>
      </div>
      ${
        hasReport
          ? `
        <div class="grid">${stat("行驶里程", r.km, "km")}${stat("行程次数", r.trips, "次", 0)}${stat("行驶时间", r.minutes, "min", 0)}
          ${stat("用电量", r.kwh, "kWh")}${stat("燃油用量", r.litres, "L")}${stat("纯电占比", r.ev_pct, "%")}</div>
        <p class="note ${["archive", "ok", "off"].includes(status) ? "" : "warn"}">${esc(t(report))}${!["ok", "archive"].includes(status) ? t(" · 显示上次快照") : ""}${selected === d.period && d.report_fetched ? " · " + stamp(d.report_fetched, zh) : ""}</p>
      `
          : `<div class="empty">${icon("distance")}<strong>${status === "off" ? t("月报未启用") : t("暂无本月行程数据")}</strong>${status === "off" ? "" : "<p>" + esc(t(report)) + "</p>"}</div>`
      }
    </section>
    <section>
      <div class="flex section-title"><h3>${icon("grid")}${t("家庭用电")}</h3><span>${esc(d.period)}</span></div>
      ${
        hasSplit
          ? `<div class="total"><b>${f(d.total_kwh, 2)}</b><small>${t("kWh · 本月合计")}</small></div>
      <div class="track" aria-hidden="true"><i style="flex:${rate}"></i><i style="flex:${100 - rate}"></i></div>
      <div class="legend"><span class="key">${t("住宅 ")}<b>${f(d.home_kwh, 2)}</b> kWh</span><span class="key">${t("家充 ")}<b>${f(d.charge_kwh, 2)}</b> kWh</span></div>`
          : '<div class="grid">' +
            stat("住宅", d.home_kwh, "kWh", 2) +
            stat("家充", d.charge_kwh, "kWh", 2) +
            stat("合计", d.total_kwh, "kWh", 2) +
            "</div>"
      }
      ${Number.isFinite(d.valley_pct) || Number.isFinite(d.charge_cost) ? '<div class="grid">' + line("valley_pct", ["家充谷电", "%"]) + line("charge_cost", ["家充估费", "元"]) + line("home_cost_per_100km", ["百公里家充", "元"]) + "</div>" : ""}
      ${timeLabel ? '<p class="note">' + t("数据截至 ") + esc(timeLabel) + "</p>" : ""}
      ${Number.isFinite(d.charge_cost) ? `<p class="note">${t("按家充电价估算，不含外充及燃油。")}</p>` : ""}
    </section>
    </div>`;
    guardPhotos(this.$("main"), zh);
  }
}
if (!customElements.get("zeekr-plus-card"))
  customElements.define("zeekr-plus-card", ZeekrPlusCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "zeekr-plus-card"))
  window.customCards.push({
    type: "zeekr-plus-card",
    name: "Zeekr Plus",
    description:
      "Vehicle status, monthly trips and home energy · 车况、行程与家庭用电",
  });
