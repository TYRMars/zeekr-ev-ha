// Zeekr Plus • local dashboard module. No remote scripts, credentials or controls.
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (v, max = 1) =>
  Number.isFinite(v)
    ? v.toLocaleString("zh-CN", { maximumFractionDigits: max })
    : "—";
const stamp = (v) =>
  v && Number.isFinite(Date.parse(v))
    ? new Date(v).toLocaleString("zh-CN", {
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

const styles = `
:host{display:block;--ink:#eaf3fc;--dim:#9daec3;--mint:#72e1cd;--line:#304358;--panel:#152638;container-type:inline-size}
*{box-sizing:border-box}
ha-card{display:block;overflow:hidden;color:var(--ink);border:1px solid #344457;background:#0d1a2a;border-radius:22px;box-shadow:0 12px 36px #06162e18;font:14px/1.5 system-ui,"PingFang SC",sans-serif;font-variant-numeric:tabular-nums}
header{background:radial-gradient(ellipse at 100% 110%,#24605b77,transparent 68%),linear-gradient(115deg,#182d42,#102031);padding:21px 21px 19px}
.flex{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
h2,h3,p{margin:0}h2{font-size:17px;letter-spacing:.4px}h3{font-size:15px}
.brand{font-size:10px;letter-spacing:2px;color:var(--mint);font-weight:750;margin-bottom:5px}
.badge{font-size:12px;background:#123b40;color:var(--mint);border-radius:16px;padding:4px 10px}
.warn{color:#ffca83}.badge.warn{background:#483626}
.main{display:flex;align-items:baseline;gap:8px;margin:14px 0 9px;line-height:1.2}
.main strong{font-size:46px;letter-spacing:-1.9px;font-weight:600}
.main b{font-size:22px;margin-left:auto}span,small,p{color:var(--dim);font-size:12px}
.battery{height:7px;border-radius:6px;background:#365062;overflow:hidden;margin-bottom:9px}
.battery div{height:100%;background:linear-gradient(90deg,#40bbbd,#abf2cf);border-radius:6px}
section{padding:17px 20px;border-top:1px solid var(--line)}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px 10px;margin:14px 0 0}
.metric{min-width:0;overflow-wrap:anywhere}.metric span{display:block;margin-bottom:4px}
.metric strong{font-size:21px;font-weight:550;letter-spacing:-.5px}.metric small{margin-left:4px;font-size:11px}
select,button{background:#1c3449;color:var(--ink);border:1px solid #395367;border-radius:9px;padding:7px 10px;cursor:pointer;font:inherit;font-size:12px}
button:hover{border-color:var(--mint)}button:focus-visible,select:focus-visible{outline:2px solid var(--mint)}
p{margin-top:12px;line-height:1.7}.note{font-size:11px}
[hidden]{display:none!important}
#screen{background:#050c15;aspect-ratio:16/9;margin-top:12px;border-radius:13px;overflow:hidden}
#screen video{width:100%;height:100%;object-fit:contain}
#stop{color:#ffc3b9}#player{background:#13273a}
@container(max-width:365px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}section,header{padding:14px}.main strong{font-size:38px}}
@container(min-width:660px){.grid{grid-template-columns:repeat(6,minmax(0,1fr))}.main strong{font-size:54px}}
`;

export class ZeekrPlusCard extends HTMLElement {
  static getStubConfig(hass) {
    const entity = Object.keys(hass.states).find(
      (id) => hass.states[id].attributes.zeekr_plus === true,
    );
    return entity ? { entity } : {};
  }
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${styles}</style><ha-card>
      <main></main>
      <section id="player" hidden>
        <div class="flex"><h3>哨兵视频</h3><div>
          <button id="watch">开始观看</button><button id="stop" hidden>结束观看</button>
        </div></div>
        <div id="screen" hidden></div><p id="status" aria-live="polite">仅手动开启 · 最长 2 分钟</p>
      </section></ha-card>`;
    this.$ = (k) => root.querySelector(k);
    this.live = new LiveView(this.$("#screen"), (msg, active) => {
      this.$("#status").textContent = msg;
      this.$("#watch").hidden = active;
      this.$("#stop").hidden = !active;
      this.$("#screen").hidden = !active;
    });
    this.$("#watch").onclick = () => {
      if (!this.data || document.hidden || !this.isConnected) return;
      this.live.open(this._hass, this.data, () =>
        window.confirm(
          "开启「" +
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
    return 10;
  }
  update() {
    if (!this._hass || !this.config) return;
    const h = this._hass;
    const list = this.config.entity
      ? [h.states[this.config.entity]]
      : Object.values(h.states).filter((s) => s.attributes.zeekr_plus === true);
    const source = list.length === 1 ? list[0] : null;
    const admin = !!h.user?.is_admin;
    if (this.lastState === source && this.lastAdmin === admin && this.rendered)
      return;
    if (
      this.live.active &&
      (!admin ||
        !source?.attributes?.video_enabled ||
        source.attributes.plus_entry !== this.data?.plus_entry ||
        source.state === "unavailable")
    )
      this.live.stop();
    this.lastState = source;
    this.lastAdmin = admin;
    this.rendered = true;
    this.data =
      source?.attributes.zeekr_plus === true && source.state !== "unavailable"
        ? source.attributes
        : null;
    this.$("#player").hidden = !(this.data?.video_enabled && admin);
    if (!this.data) {
      this.$("main").innerHTML =
        "<section>请选择一个可用的 Zeekr Plus 车况数据实体。多车时需指定 entity。</section>";
      return;
    }
    this.draw();
  }
  draw() {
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
    const title = esc(this.config.title || "我的极氪");
    this.$("main").innerHTML = `
    <header>
      <div class="flex"><div><div class="brand">ZEEKR &nbsp; / &nbsp; PLUS</div><h2>${title}</h2></div>
      <div class="badge ${d.source === "online" ? "" : "warn"}">${msg} · ${charge}</div></div>
      <div class="main"><strong>${f(d.soc)}</strong><span>% 电量</span><b>${f(d.range_km, 0)}</b><span>km 预计续航</span></div>
      <div class="battery"><div style="width:${Number.isFinite(d.soc) ? Math.min(100, Math.max(0, d.soc)) : 0}%"></div></div>
      <div class="flex"><span>总里程 ${f(d.odometer)} km</span><span>车内 ${f(d.temperature)} °C</span></div>
      ${d.charging === true ? '<div class="grid">' + metric("充电功率", d.kw, "kW", 2) + metric("充电电流", d.amps, "A") + metric("剩余时间", d.minutes_left, "min", 0) + "</div>" : ""}
      <p class="note">车辆上报　${d.reported ? stamp(d.reported) : "上游未提供时间"}</p>
    </header>
    <section><div class="flex"><h3>行程月报</h3><select aria-label="选择行程月份">
    ${months.map((m) => "<option " + (m === selected ? "selected" : "") + ">" + m + "</option>").join("")}</select></div>
    <div class="grid">${metric("行驶里程", r.km, "km")}${metric("行程次数", r.trips, "次", 0)}${metric("行驶时间", r.minutes, "min", 0)}
    ${metric("用电量", r.kwh, "kWh")}${metric("燃油用量", r.litres, "L")}${metric("纯电里程占比", r.ev_pct, "%")}</div>
    <p class="${["archive", "ok", "off"].includes(status) ? "" : "warn"}">${esc(report)}${r && Object.keys(r).length && !["ok", "archive"].includes(status) ? " · 显示上次快照" : ""}${selected === d.period && d.report_fetched ? " · " + stamp(d.report_fetched) : ""}</p></section>
    <section><div class="flex"><h3>家庭用电</h3><span>${esc(d.period)} · 本月累计</span></div>
      <div class="grid">${metric("住宅", d.home_kwh, "kWh")}${metric("家充", d.charge_kwh, "kWh")}${metric("合计", d.total_kwh, "kWh")}
      ${metric("家充谷电", d.valley_pct, "%")}${metric("家充估费", d.charge_cost, "元", 2)}${metric("每百公里家充", d.home_cost_per_100km, "元", 2)}</div>
      <p class="note">电表数据截至　住宅 ${esc(d.home_date || "—")}　家充 ${esc(d.charge_date || "—")}<br>家充费用按所填电价估算，不含外充及燃油。横线表示暂无数据。</p>
    </section>`;
  }
}
if (!customElements.get("zeekr-plus-card"))
  customElements.define("zeekr-plus-card", ZeekrPlusCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "zeekr-plus-card"))
  window.customCards.push({
    type: "zeekr-plus-card",
    name: "Zeekr Plus",
    description: "车况、行程月报与家庭用电",
  });
