import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
const { window } = new JSDOM("<!doctype html><body></body>", {
  pretendToBeVisual: true,
});
Object.assign(globalThis, {
  window,
  CustomEvent: window.CustomEvent,
  document: window.document,
  HTMLElement: window.HTMLElement,
  customElements: window.customElements,
});
const { LiveView } =
  await import("../custom_components/zeekr_plus/www/zeekr-plus.js");
const data = {
  zeekr_plus: true,
  source: "online",
  video_enabled: true,
  plus_entry: "demo",
  period: "2026-04",
  previous_period: "2026-03",
  soc: 77,
  history: { "2026-04": { km: 650 }, "2026-03": { km: 502 } },
  report_status: "ok",
  previous_status: "ok",
  charge_kwh: 51,
  charge_cost: 20,
};
const fixture = () => {
  const calls = [],
    events = {},
    track = [];
  let joined;
  const engine = {
    on: (id, func) => {
      events[id] = func;
    },
    joinRoom: async (...args) => {
      joined = args[3];
      track.push("joined");
    },
    leaveRoom: async () => track.push("leave"),
    destroy: () => track.push("destroy"),
    setRemoteVideoPlayer: async () => track.push("render"),
  };
  const sdk = async () => ({
    default: {
      createEngine: () => engine,
      events: new Proxy({}, { get: (_, key) => key }),
    },
    MediaType: { VIDEO: 2, AUDIO_AND_VIDEO: 3 },
    StreamIndex: { STREAM_INDEX_MAIN: 0 },
  });
  const hass = {
    language: "zh-Hans",
    user: { is_admin: true },
    states: { "sensor.plus": { attributes: data, state: "online" } },
    callWS: async (req) => {
      calls.push(req.type);
      if (req.type === "zeekr_plus/video_target") return { vin: "simulated" };
      if (req.type === "zeekr/start_sentinel")
        return {
          roomId: "demo",
          accessToken: "test",
          userId: "viewer",
          appId: "demo",
        };
      throw new Error("unexpected");
    },
  };
  const view = new LiveView(document.createElement("div"), () => {}, sdk);
  return { view, hass, events, calls, track, options: () => joined, sdk };
};
test("no video for ordinary users, disabled entries or declined consent", async () => {
  const { view, hass, calls } = fixture();
  await view.open(hass, data, () => false);
  await view.open(hass, { ...data, video_enabled: false }, () => true);
  await view.open({ ...hass, user: { is_admin: false } }, data, () => true);
  assert.deepEqual(calls, []);
});
test("explicit start is subscription-only and cannot be duplicated", async () => {
  const { view, hass, calls, events, options, track } = fixture();
  await view.open(hass, data, () => true);
  await view.open(hass, data, () => true);
  assert.deepEqual(calls, ["zeekr_plus/video_target", "zeekr/start_sentinel"]);
  assert.deepEqual(options(), {
    isAutoPublish: false,
    isAutoSubscribeAudio: false,
    isAutoSubscribeVideo: true,
  });
  await events.onUserPublishStream({ userId: "camera", mediaType: 2 });
  events.onRemoteVideoFirstFrame({ userId: "camera" });
  await view.stop();
  await events.onUserPublishStream({ userId: "late", mediaType: 2 });
  assert.deepEqual(track, ["joined", "render", "leave", "destroy"]);
});
test("stop while resolving permissions cannot open a late room", async () => {
  const { view, hass } = fixture();
  let finish;
  let n = 0;
  hass.callWS = () => {
    n++;
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  const pending = view.open(hass, data, () => true);
  await Promise.resolve();
  await view.stop();
  finish({ vin: "simulated" });
  await pending;
  assert.equal(n, 1);
  assert.equal(view.active, false);
});
test("render dashboard, change month, preserve escaping, no automatic vehicle calls", async () => {
  const { hass, calls, sdk, track } = fixture();
  const card = document.createElement("zeekr-plus-card");
  document.body.append(card);
  card.setConfig({ title: "<img src=x>" });
  card.hass = hass;
  const root = card.shadowRoot;
  assert.match(root.textContent, /650/);
  assert.equal(root.querySelector("img"), null);
  const select = root.querySelector("select");
  select.value = "2026-03";
  select.dispatchEvent(new window.Event("change", { bubbles: true }));
  assert.match(root.textContent, /502/);
  assert.deepEqual(calls, []);
  card.live.sdk = sdk;
  await card.live.open(hass, data, () => true);
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: true,
  });
  document.dispatchEvent(new window.Event("visibilitychange"));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(track, ["joined", "leave", "destroy"]);
  card.remove();
});
test("provider error does not surface a credential", async () => {
  const { view, hass } = fixture();
  let label;
  view.status = (text) => {
    label = text;
  };
  hass.callWS = async () => {
    throw new Error("SIMULATED_SECRET");
  };
  await view.open(hass, data, () => true);
  assert.ok(!label.includes("SIMULATED_SECRET"));
  assert.equal(view.active, false);
});
test("viewer and unavailable source never display the playback button", () => {
  const { hass } = fixture();
  const card = document.createElement("zeekr-plus-card");
  card.setConfig({});
  card.hass = { ...hass, user: { is_admin: false } };
  assert.equal(card.shadowRoot.querySelector("#player").hidden, true);
  card.hass = { ...hass, states: {} };
  assert.equal(card.shadowRoot.querySelector("#player").hidden, true);
  assert.match(card.shadowRoot.textContent, /请选择/);
});

test("Card renders local artwork, exact energy totals and no invented trip data", () => {
  const card = document.createElement("zeekr-plus-card");
  card.setConfig({
    title: "极氪 8X",
    language: "zh-Hans",
    vehicle_image: "/local/exterior.webp",
  });
  const attrs = {
    ...data,
    history: {},
    report_status: "error",
    total_kwh: 123.45,
    home_kwh: 78.02,
    charge_kwh: 45.43,
    charge_cost: undefined,
  };
  card.hass = {
    user: { is_admin: false },
    states: { "sensor.mock": { state: "online", attributes: attrs } },
  };
  const root = card.shadowRoot;
  assert.equal(
    root.querySelector(".car img").getAttribute("src"),
    "/local/exterior.webp",
  );
  assert.match(root.querySelector(".range").textContent, /预计续航/);
  assert.match(root.querySelector(".total").textContent, /123.45/);
  assert.match(root.querySelector(".empty").textContent, /查询失败/);
  assert.doesNotMatch(root.querySelector("main").textContent, /家充估费/);
  card.setConfig({ title: "极氪 7X", language: "zh-Hans" });
  assert.equal(root.querySelector(".car"), null);
  assert.match(root.querySelector(".range").textContent, /预计续航/);
});

const measure = (state, unit) => ({
  state: String(state),
  attributes: { unit_of_measurement: unit },
});
test("tire positions, conversions, missing data and changes without a new main state", () => {
  const { hass, calls } = fixture();
  const card = document.createElement("zeekr-plus-card");
  card.setConfig({});
  const states = {
    ...hass.states,
    "sensor.zeekr_a_tire_pressure_front_left": measure(268, "cbar"),
    "sensor.zeekr_a_tire_pressure_front_right": measure(2.69, "bar"),
    "sensor.zeekr_a_tire_pressure_rear_left": measure(39, "psi"),
    "sensor.zeekr_a_tire_pressure_rear_right": measure("unavailable", "kPa"),
    "sensor.zeekr_a_tire_temperature_rear_right": measure(50, "°F"),
    "switch.zeekr_a_sentry_mode": measure("off", ""),
  };
  card.hass = { ...hass, states };
  const q = (s) => card.shadowRoot.querySelector(s);
  assert.deepEqual(
    [...card.shadowRoot.querySelectorAll(".wheel b")].map(
      (el) => el.textContent,
    ),
    ["268", "269", "269", "—"],
  );
  assert.equal(q(".rear_right .temp span").textContent, "10 °C");
  assert.equal(q(".front_right .temp span").textContent, "— °C");
  assert.equal(q(".switches button, .switches input, .switches a"), null);
  assert.equal(q("[data-key=sentry] span").textContent, "已关");
  assert.equal(q("[data-key=windows] span").textContent, "未知");
  card.hass = {
    ...hass,
    states: {
      ...states,
      "sensor.zeekr_a_tire_pressure_rear_right": measure(260, "kPa"),
    },
  };
  assert.equal(q(".rear_right b").textContent, "260");
  assert.deepEqual(calls, []);
});
test("tire and switch fields never mix two vehicles or guess unclear readings", () => {
  const { hass } = fixture();
  const card = document.createElement("zeekr-plus-card");
  const id = "sensor.zeekr_one_tire_pressure_front_left";
  const states = {
    ...hass.states,
    [id]: measure(255, "kPa"),
    "sensor.zeekr_two_tire_pressure_rear_left": measure(270, "kPa"),
    "switch.zeekr_two_sentry_mode": measure("on", ""),
  };
  card.setConfig({});
  card.hass = { ...hass, states };
  const q = (s) => card.shadowRoot.querySelector(s);
  assert.equal(q(".front_left b").textContent, "—");
  assert.equal(q("[data-key=sentry] span").textContent, "未知");
  card.setConfig({ tires: { front_left: { pressure: id, temperature: id } } });
  assert.equal(q(".front_left b").textContent, "255");
  assert.equal(q(".front_left .temp span").textContent, "— °C");
  assert.equal(q(".rear_left b").textContent, "—");
});
test("editor permits local artwork and preserves entity bindings across model changes", () => {
  const Editor = customElements.get("zeekr-plus-card");
  const editor = Editor.getConfigElement();
  const config = {
    entity: "sensor.mock",
    model: "8X",
    vehicle_image: "/local/mine.webp",
    top_image: "https://example.com/vehicle.png",
    tires: { front_left: { pressure: "sensor.lf" } },
  };
  editor.setConfig(config);
  const root = editor.shadowRoot;
  assert.equal(root.querySelectorAll("img").length, 1);
  assert.equal(
    root.querySelector("img").getAttribute("src"),
    "/local/mine.webp",
  );
  let value;
  editor.addEventListener("config-changed", (e) => (value = e.detail.config));
  const picker = root.querySelector("select");
  picker.value = "7X";
  picker.dispatchEvent(new window.Event("change"));
  assert.equal(value.model, "7X");
  assert.equal(value.entity, config.entity);
  assert.deepEqual(value.tires, config.tires);
  assert.equal(value.vehicle_image, undefined);
});
test("official photos require explicit paint, with no automatic substitutions", () => {
  const card = document.createElement("zeekr-plus-card"),
    { hass, calls } = fixture();
  card.hass = { ...hass, language: undefined };
  const root = card.shadowRoot;
  card.setConfig({ model: "8X" });
  assert.equal(root.querySelector("img"), null);
  assert.match(root.querySelector("main").textContent, /Monthly trips/);
  assert.doesNotMatch(
    root.querySelector("main").textContent,
    /[\u4e00-\u9fff]|\$\{/,
  );
  const sources = new Set();
  for (const model of ["001", "007", "007 GT", "009", "7X", "8X", "9X", "X"]) {
    for (const color of ["white", "black"]) {
      card.setConfig({ model, official_color: color });
      assert.match(root.querySelector(".range").textContent, /Est\. range/);
      const img = root.querySelector(".car img");
      if (color === "white" && model.startsWith("007")) {
        assert.equal(img, null);
        continue;
      }
      assert.ok(
        ["zeekrlife-oss.zeekrlife.com", "www.datocms-assets.com"].includes(
          new URL(img.src).hostname,
        ),
      );
      assert.equal(img.getAttribute("referrerpolicy"), "no-referrer");
      sources.add(img.src);
    }
  }
  assert.equal(sources.size, 14);
  for (const cfg of [
    { model: "8X", official_color: "red" },
    { model: "001 FR", official_color: "white" },
    { model: "constructor", official_color: "black" },
  ]) {
    card.setConfig(cfg);
    assert.equal(root.querySelector(".car img"), null);
  }
  card.setConfig({
    model: "7X",
    official_color: "black",
    vehicle_image: "/local/x.jpg",
    top_image: "/local/roof.png",
  });
  assert.equal(
    root.querySelector(".car img").getAttribute("src"),
    "/local/x.jpg",
  );
  assert.equal(
    root.querySelector(".plan img").getAttribute("src"),
    "/local/roof.png",
  );
  card.hass = hass;
  assert.match(root.querySelector("main").textContent, /行程月报/);
  assert.deepEqual(calls, []);
});
test("editor switches language, clears unavailable paint and accepts local uploads", async () => {
  const editor = customElements.get("zeekr-plus-card").getConfigElement();
  document.body.append(editor);
  const root = editor.shadowRoot;
  let value;
  editor.addEventListener("config-changed", (e) => (value = e.detail.config));
  editor.setConfig({ model: "8X", entity: "sensor.sample" });
  const select = (id, v) => {
    const source = root.querySelector(id);
    source.value = v;
    source.dispatchEvent(new window.Event("change"));
  };
  assert.ok(!root.querySelector("img"));
  root.querySelector("[data-paint=white]").click();
  assert.equal(value.official_color, "white");
  select("#model", "007");
  assert.ok(!value.official_color);
  assert.equal(root.querySelector("[data-paint=white]").disabled, true);
  select("#language", "zh-Hans");
  assert.match(root.textContent, /车头朝上/);
  root.querySelector("[data-paint=black]").click();
  const input = root.querySelector("[data-field=vehicle_image]"),
    canvas = window.HTMLCanvasElement.prototype;
  const original = [
    canvas.getContext,
    canvas.toDataURL,
    globalThis.createImageBitmap,
  ];
  try {
    globalThis.createImageBitmap = async () => ({
      width: 320,
      height: 150,
      close() {},
    });
    canvas.getContext = () => ({ drawImage() {} });
    canvas.toDataURL = () => "data:image/webp;base64,YWJj";
    Object.defineProperty(input, "files", {
      value: [{ type: "image/jpeg", size: 55 }],
    });
    await input.onchange();
    assert.equal(value.vehicle_image, "data:image/webp;base64,YWJj");
    assert.equal(value.official_color, undefined);
    assert.equal(value.entity, "sensor.sample");
    assert.equal(root.querySelector("img").src, value.vehicle_image);
  } finally {
    [canvas.getContext, canvas.toDataURL, globalThis.createImageBitmap] =
      original;
    editor.remove();
  }
});
test("inherit uploaded images, isolate vehicles and drop stale photo replies", async () => {
  const { hass } = fixture(),
    reqs = [],
    responses = [];
  hass.callWS = (req) => {
    reqs.push(req);
    return new Promise((resolve) => responses.push(resolve));
  };
  const state = (model, paint, revision) => ({
    state: "online",
    attributes: { ...data, appearance: { model, paint, revision } },
  });
  hass.states["sensor.plus"] = state("8X", "white", "rev-a");
  const card = document.createElement("zeekr-plus-card");
  card.setConfig({});
  card.hass = hass;
  const root = card.shadowRoot;
  assert.match(root.textContent, /极氪 8X/);
  assert.equal(root.querySelectorAll("img").length, 0);
  card.hass = hass;
  assert.deepEqual(reqs, [
    { type: "zeekr_plus/photos", entity_id: "sensor.plus" },
  ]);
  hass.states["sensor.plus"] = state("7X", "local", "rev-b");
  card.hass = hass;
  responses[0]({ vehicle_image: "/local/old.png" });
  await Promise.resolve();
  assert.equal(root.querySelectorAll("img").length, 0);
  responses[1]({
    vehicle_image: "/local/new.webp",
    top_image: "/local/top.webp",
  });
  await Promise.resolve();
  assert.match(root.textContent, /极氪 7X/);
  assert.deepEqual(
    Array.from(root.querySelectorAll("img"), (x) => x.getAttribute("src")),
    ["/local/new.webp", "/local/top.webp"],
  );
  card.setConfig({ model: "001" });
  assert.equal(root.querySelectorAll("img").length, 0);
  card.setConfig({ official_color: "black" });
  assert.match(root.querySelector("img").src, /zeekrlife/);
  card.setConfig({ vehicle_image: "/local/mine.webp" });
  assert.equal(
    root.querySelector("img").getAttribute("src"),
    "/local/mine.webp",
  );
  card.hass = { ...hass, user: { id: "another" } };
  assert.doesNotMatch(root.innerHTML, /local\/top/);
  assert.ok(reqs.every((r) => r.type === "zeekr_plus/photos"));
});
test("editor inherits defaults without copying them into dashboard YAML", () => {
  const { hass, calls } = fixture();
  hass.states["sensor.plus"].attributes = {
    ...data,
    appearance: { model: "009", paint: "white" },
  };
  const cls = customElements.get("zeekr-plus-card"),
    editor = cls.getConfigElement();
  editor.hass = hass;
  editor.setConfig({
    language: "en",
    entity: "sensor.plus",
    model: "007",
    title: "Family",
    local_only: true,
  });
  let value;
  editor.addEventListener("config-changed", (e) => (value = e.detail.config));
  const root = editor.shadowRoot;
  root.querySelector("#inherit").click();
  assert.deepEqual(value, {
    language: "en",
    entity: "sensor.plus",
    title: "Family",
  });
  assert.equal(root.querySelector("#model").value, "009");
  assert.match(root.querySelector("img").src, /zeekrlife/);
  root.querySelector('[data-paint=""]').click();
  assert.equal(root.querySelector("img"), null);
  const multi = {
    ...hass,
    states: {
      ...hass.states,
      "sensor.b": {
        attributes: { ...data, appearance: { model: "001", paint: "local" } },
      },
    },
  };
  assert.deepEqual(cls.getStubConfig(multi), {});
  editor.hass = multi;
  const sel = root.querySelector("#entity");
  sel.value = "sensor.b";
  sel.dispatchEvent(new window.Event("change"));
  assert.equal(value.entity, "sensor.b");
  assert.equal(root.querySelector("#model").value, "001");
  assert.deepEqual(calls, []);
});

test("a card title never selects a model, a photo or a range type", () => {
  const { hass, calls } = fixture();
  const card = document.createElement("zeekr-plus-card");
  const editor = customElements.get("zeekr-plus-card").getConfigElement();
  card.hass = editor.hass = hass;
  for (const title of ["极氪 8X", "Zeekr 8x", "Zeekr 001", "My Zeekr"]) {
    const config = { title, official_color: "black" };
    card.setConfig(config);
    editor.setConfig(config);
    assert.equal(editor.shadowRoot.querySelector("#model").value, "");
    assert.equal(editor.shadowRoot.querySelector("img"), null);
    assert.equal(card.shadowRoot.querySelector(".car img"), null);
    assert.match(
      card.shadowRoot.querySelector(".range").textContent,
      /预计续航/,
    );
  }
  assert.deepEqual(calls, []);
});
