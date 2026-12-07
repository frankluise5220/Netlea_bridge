/* 尼特利主灯 · 一体化灯控卡（圆环 + 色谱 + 功率/风扇）
 * 用法：
 *   type: custom:netlea-light-card
 *   entity: light.netlea_tank_light          # 主灯光源（rgb）
 *   power_entity: sensor.ni_te_li_shui_zu_shi_guang_zhu_deng_gong_lu
 *   fan_entity: sensor.ni_te_li_shui_zu_shi_guang_zhu_deng_feng_shan_dang_wei  # 只读，风扇跟随功率
 *   preset_entity: select.netlea_master_preset
 *
 * 圆环：点圆心 = 开关；沿圆环拖动 = 明度（0-100%）；弧线颜色 = 当前灯光色
 * 底部：实时功率 / 风扇档位
 */
(function () {
  const TAG = "netlea-light-card";
  const R = 46;                 // 圆环半径（viewBox 单位）
  const C = 2 * Math.PI * R;    // 周长

  function hsv2rgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(1, s));
    v = Math.max(0, Math.min(1, v));
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function rgb2hsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d !== 0) {
      if (mx === r) h = 60 * (((g - b) / d) % 6);
      else if (mx === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return [h, mx === 0 ? 0 : d / mx, mx];
  }

  const CSS = [
    ":host{display:block;height:100%}",
    "ha-card.card{padding:10px 12px 9px;position:relative;display:flex;flex-direction:column;justify-content:space-between;height:100%;",
    "width:100%;max-width:100%;box-sizing:border-box;margin:0;overflow:hidden}",
    ".card > .hd{margin:0}",
    ".hd{display:flex;align-items:baseline;gap:8px}",
    ".hd .t{font-size:14px;font-weight:600;color:var(--primary-text-color)}",
    ".hd .p{margin-left:auto;font-size:11px;max-width:52%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--secondary-text-color)}",
    ".ringbar{display:flex;align-items:center;gap:6px;margin:2px 0 0}",
    ".ring{position:relative;flex:1 1 auto;display:flex;justify-content:center}",
    ".ring canvas{width:100%;max-width:132px;aspect-ratio:1/1;height:auto;border-radius:50%;",
    "touch-action:none;cursor:crosshair;box-shadow:0 0 0 1px rgba(0,0,0,.12)}",
    ".vcol{display:flex;gap:12px;align-items:flex-end;flex:0 0 auto;padding-bottom:15px}",
    ".vbox{display:flex;flex-direction:column;align-items:center;gap:3px}",
    ".vbar{position:relative;width:13px;height:104px;border-radius:7px;cursor:pointer;touch-action:none;",
    "box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}",
    ".vbar .kn{position:absolute;left:-4px;width:21px;height:9px;border-radius:5px;background:#fff;",
    "border:2px solid rgba(0,0,0,.35);box-sizing:border-box;transform:translateY(-50%);",
    "pointer-events:none;box-shadow:0 1px 2px rgba(0,0,0,.25)}",
    ".vlbl{font-size:9px;line-height:1.1;color:var(--secondary-text-color)}",
    ".mid{position:absolute;left:0;right:0;top:0;bottom:0;display:flex;flex-direction:column;",
    "align-items:center;justify-content:center;pointer-events:none;gap:0}",
    ".dot{position:absolute;width:12px;height:12px;border-radius:50%;box-sizing:border-box;",
    "border:2px solid #fff;transform:translate(-50%,-50%);pointer-events:none;",
    "box-shadow:0 0 0 1px rgba(0,0,0,.45),0 1px 3px rgba(0,0,0,.4)}",
    ".pct{font-size:24px;font-weight:700;color:#fff;line-height:1.1;text-shadow:0 1px 4px rgba(0,0,0,.65)}",
    ".watt{font-size:11px;color:var(--secondary-text-color);font-variant-numeric:tabular-nums}",
    ".onoff{font-size:10px;letter-spacing:.06em;color:#fff;margin-top:1px;text-shadow:0 1px 4px rgba(0,0,0,.65)}",
    ".row{display:flex;align-items:center;gap:6px;margin-top:7px}",
    ".lb{width:22px;font-size:10px;color:var(--secondary-text-color);text-align:right;flex:0 0 auto}",
    "input[type=range]{-webkit-appearance:none;appearance:none;flex:1 1 auto;min-width:0;height:14px;",
    "margin:0;background:transparent;outline:none;cursor:pointer}",
    "input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:4px;",
    "background:linear-gradient(to right,var(--primary-color,#0aa) 0 var(--p,50%),",
    "var(--divider-color,rgba(0,0,0,.18)) var(--p,50%) 100%)}",
    "input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;",
    "margin-top:-2px;border-radius:50%;background:#fff;border:2px solid rgba(0,0,0,.35);",
    "box-shadow:0 1px 2px rgba(0,0,0,.3)}",
    "input[type=range]::-moz-range-track{height:8px;border-radius:4px;",
    "background:linear-gradient(to right,var(--primary-color,#0aa) 0 var(--p,50%),",
    "var(--divider-color,rgba(0,0,0,.18)) var(--p,50%) 100%)}",
    "input[type=range]::-moz-range-thumb{width:12px;height:12px;border-radius:50%;",
    "background:#fff;border:2px solid rgba(0,0,0,.35)}",
    "#hue::-webkit-slider-runnable-track{background:linear-gradient(to right,",
    "hsl(0,100%,50%),hsl(30,100%,50%),hsl(60,100%,50%),hsl(90,100%,50%),",
    "hsl(120,100%,50%),hsl(150,100%,50%),hsl(180,100%,50%),hsl(210,100%,50%),",
    "hsl(240,100%,50%),hsl(270,100%,50%),hsl(300,100%,50%),hsl(330,100%,50%),hsl(360,100%,50%))}",
    "#hue::-moz-range-track{background:linear-gradient(to right,",
    "hsl(0,100%,50%),hsl(30,100%,50%),hsl(60,100%,50%),hsl(90,100%,50%),",
    "hsl(120,100%,50%),hsl(150,100%,50%),hsl(180,100%,50%),hsl(210,100%,50%),",
    "hsl(240,100%,50%),hsl(270,100%,50%),hsl(300,100%,50%),hsl(330,100%,50%),hsl(360,100%,50%))}",
    ".sec{display:flex;align-items:center;gap:6px;margin:7px 0 3px;font-size:10px;white-space:nowrap;",
    "color:var(--secondary-text-color);letter-spacing:.04em}",
    ".psw{display:flex;flex-wrap:wrap;gap:5px;align-items:center}\n    #grp{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}\n    #grp::-webkit-scrollbar{display:none}",
    ".psw+.psw{margin-top:5px}",
    "#itm{flex-wrap:nowrap;overflow-x:auto;padding-bottom:2px;scrollbar-width:none;",
    "-webkit-overflow-scrolling:touch}",
    "#itm::-webkit-scrollbar{display:none}",
    "#itm .pchip{flex:0 0 auto}",
    ".gchip{white-space:nowrap;flex:0 0 auto;border:none;background:none;font:inherit;font-size:12px;line-height:1.2;",
    "color:var(--secondary-text-color);padding:1px 1px;margin-right:7px;cursor:pointer;",
    "border-bottom:2px solid transparent;transition:color .15s,border-color .15s}",
    ".gchip.on{color:var(--primary-color,#0aa);border-bottom-color:var(--primary-color,#0aa);font-weight:600}",
    ".pchip{border:1px solid var(--divider-color,rgba(0,0,0,.15));background:transparent;",
    "color:var(--primary-text-color);font:inherit;font-size:12px;line-height:1.2;",
    "white-space:nowrap;padding:4px 9px;border-radius:8px;cursor:pointer;transition:background .15s,color .15s}",
    ".pchip:active{transform:scale(.97)}",
    ".pchip.on{background:var(--primary-color,#0aa);color:var(--text-primary-color,#fff);",
    "border-color:transparent;font-weight:600}",
    ".auxrow{display:flex;align-items:center;gap:5px;margin-top:6px;width:100%;box-sizing:border-box}",
    ".ic{--mdc-icon-size:15px;color:var(--secondary-text-color);flex:0 0 auto}",
    ".vlb{font-size:11px;color:var(--secondary-text-color);flex:0 0 auto;margin-right:12px}",
    ".rl{font-size:11px;color:var(--secondary-text-color);flex:0 0 auto;width:34px;text-align:right}",
    ".fol{flex:0 0 auto;border:1px solid var(--divider-color,rgba(0,0,0,.15));background:transparent;",
    "color:var(--secondary-text-color);font:inherit;font-size:10px;line-height:1.1;padding:2px 4px;",
    "border-radius:6px;cursor:pointer;width:38px;box-sizing:border-box;text-align:center}",
    ".tg{position:relative;width:28px;height:15px;border-radius:8px;border:none;padding:0;flex:0 0 auto;",
    "background:var(--divider-color,rgba(0,0,0,.2));cursor:pointer;transition:background .15s}",
    ".tg i{position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;",
    "background:#fff;transition:left .15s;box-shadow:0 1px 1px rgba(0,0,0,.25)}",
    ".tg.on{background:var(--primary-color,#0aa)}",
    ".tg.on i{left:15px}",
    ".fol.on{color:var(--primary-color,#0aa);border-color:var(--primary-color,#0aa)}",
    ".ft{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}",    ".chip{flex:1 1 0;min-width:0;background:var(--secondary-background-color,rgba(0,0,0,.05));",
    "border-radius:8px;padding:4px 8px;display:flex;align-items:center;gap:4px}",
    ".chip ha-icon{--mdc-icon-size:15px;color:var(--secondary-text-color)}",
    ".chip .k{font-size:11px;color:var(--secondary-text-color);white-space:nowrap}",
    ".chip .v{font-size:13px;font-weight:600;color:var(--primary-text-color);",
    "font-variant-numeric:tabular-nums;margin-left:auto}",
  ].join("");

  class NetleaLightCard extends HTMLElement {
    constructor() {
      super();
      this._built = false;
      this._touchAt = 0;
      this._lastSend = 0;
      this._pending = null;
      this._dragging = false;
      this._touchAux = {};
      this._dotH = null;      // 用户手选的色相/饱和（设备量化后回读会略微不同，这里保留用户意图）
      this._dotS = null;
    }

    setConfig(config) {
      const c = config || {};
      this._entity = c.entity || "light.netlea_tank_light";
      this._powerEntity = c.power_entity || "sensor.ni_te_li_shui_zu_shi_guang_zhu_deng_gong_lu";
      this._fanEntity = c.fan_entity || "sensor.ni_te_li_shui_zu_shi_guang_zhu_deng_feng_shan_dang_wei";
      this._presetEntity = c.preset_entity || "select.netlea_master_preset";
      this._name = c.name || "主灯";
      this._auxCfg = {
        spot: {
          light: c.spot_entity || "light.netlea_tank_spot",
          follow: c.spot_follow_entity || "select.netlea_tank_spot_follow",
          label: "射灯", icon: "mdi:spotlight",
        },
        atmo: {
          light: c.atmo_entity || "light.netlea_tank_atmo",
          follow: c.atmo_follow_entity || "select.netlea_tank_atmo_follow",
          label: "氛围灯", icon: "mdi:lightbulb-outline",
        },
      };
      this._voxCfg = [
        { id: c.voice_entity || "switch.ni_te_li_shui_zu_shi_guang_yu_yin_kai_guan",
          label: "语音", icon: "mdi:microphone" },
        { id: c.power_play_entity || "switch.ni_te_li_shui_zu_shi_guang_kai_ji_bo_bao",
          label: "播报", icon: "mdi:bullhorn" },
      ];
      if (this._built) this._paintAll();
    }

    set hass(h) {
      this._hass = h;
      if (!this._built) return;
      try {
        this._paintChips();
        this._paintAux();
        if (!this._dragging && Date.now() - this._touchAt > 1500) this._syncFromState();
        else this._paintRing();
      } catch (err) {
        console.error("netlea-light-card:", err);
      }
    }

    getCardSize() { return 5; }

    connectedCallback() {
      if (this._built) return;
      const root = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = CSS;
      root.appendChild(style);

      const wrap = document.createElement("ha-card");
      wrap.className = "card";
      wrap.innerHTML =
        '<div class="hd"><span class="t"></span><span class="p" id="sub"></span></div>' +
        '<div class="ringbar"><div class="ring">' +
        '<canvas id="wheel"></canvas>' +
        '<div class="dot" id="dot"></div>' +
        '<div class="mid"><div class="pct" id="pct">--</div>' +
        '<div class="onoff" id="onoff"></div></div>' +
        '</div></div>' +
        '<div class="auxrow"><span class="rl" id="btl" title="点一下开关灯">明度</span>' +
        '<input id="brt" type="range" min="1" max="100" step="1" value="100"></div>' +
        '<div class="psw" id="grp"></div><div class="psw" id="itm"></div>' +
        '<div id="aux"></div>' +
        '<div id="vox"></div>' +
        '<div class="ft">' +
        '<div class="chip"><ha-icon icon="mdi:flash"></ha-icon><span class="k">功率</span><span class="v" id="pw">-</span></div>' +
        '<div class="chip"><ha-icon icon="mdi:fan"></ha-icon><span class="k">风扇</span><span class="v" id="fan">-</span></div>' +
        '</div>';
      root.appendChild(wrap);
      this._root = root;

      const wheel = this._$("wheel");
      if (wheel) {
        wheel.addEventListener("pointerdown", (e) => this._onDown(e));
        wheel.addEventListener("pointermove", (e) => this._onMove(e));
        wheel.addEventListener("pointerup", (e) => this._onUp(e));
        wheel.addEventListener("pointercancel", () => this._onUp(null));
      }
      this._drawWheel();
      if (wheel && window.ResizeObserver) {
        try {
          this._ro = new ResizeObserver(() => { if (this._built) this._paintRing(); });
          this._ro.observe(wheel);
        } catch (_) { }
      }
      const brt = this._$("brt");
      if (brt) {
        brt.addEventListener("input", () => {
          this._touchAt = Date.now();
          brt.style.setProperty("--p", brt.value + "%");
          this._sendBright(Number(brt.value) / 100);
        });
        brt.addEventListener("change", () => {
          this._touchAt = Date.now();
          if (Number(brt.value) <= 2) this._hass.callService("light", "turn_off", { entity_id: this._entity });
        });
      }
      const btl = this._$("btl");
      if (btl) {
        btl.addEventListener("click", () => {
          this._touchAt = Date.now();
          const on = this._on;
          this._hass.callService("light", on ? "turn_off" : "turn_on", { entity_id: this._entity });
        });
      }

      this._built = true;
      this._buildAux();
      try { this._paintAll(); } catch (err) { console.error("netlea-light-card:", err); }
    }

    _buildAux() {
      const box = this._$("aux");
      const vox = this._$("vox");
      if (!box) return;
      box.innerHTML = "";
      const order = ["spot", "atmo"];
      order.forEach((k) => {
        const a = this._auxCfg[k];
        if (!a) return;
        const row = document.createElement("div");
        row.className = "auxrow";
        row.innerHTML =
          '<span class="rl">' + a.label + '</span>' +
          '<button class="tg" title="' + a.label + '"><i></i></button>' +
          '<input type="range" min="1" max="100" step="1" value="50" class="auxb">' +
          '<button class="fol" title="跟随模式"></button>';
        const tg = row.querySelector(".tg");
        const sl = row.querySelector(".auxb");
        const fol = row.querySelector(".fol");
        tg.addEventListener("click", () => {
          const s = this._st(a.light);
          const on = !!(s && s.state === "on");
          this._hass.callService("light", on ? "turn_off" : "turn_on", { entity_id: a.light });
        });
        sl.addEventListener("input", () => {
          this._touchAux[k] = Date.now();
          sl.style.setProperty("--p", sl.value + "%");
          this._hass.callService("light", "turn_on", {
            entity_id: a.light, brightness: Number(sl.value),
          });
        });
        sl.addEventListener("change", () => { this._touchAux[k] = Date.now(); });
        fol.addEventListener("click", () => {
          const st = this._st(a.follow);
          const cur = st ? st.state : "手动控制";
          const manual = cur === "手动控制" || cur === "手动";
          this._hass.callService("select", "select_option", {
            entity_id: a.follow,
            option: manual ? "随主灯亮" : "手动控制",
          });
        });
        box.appendChild(row);
      });
      // 语音 / 开机播报开关并排放一行
      if (vox && this._voxCfg) {
        vox.innerHTML = "";
        const row = document.createElement("div");
        row.className = "auxrow";
        this._voxCfg.forEach((v) => {
          const b = document.createElement("button");
          b.className = "tg";
          b.dataset.ent = v.id;
          b.title = v.label;
          b.innerHTML = "<i></i>";
          b.addEventListener("click", () => {
            const s = this._st(v.id);
            const on = !!(s && s.state === "on");
            this._hass.callService("switch", on ? "turn_off" : "turn_on", { entity_id: v.id });
          });
          const ic = document.createElement("ha-icon");
          ic.className = "ic";
          ic.setAttribute("icon", v.icon || "mdi:toggle-switch");
          const lb = document.createElement("span");
          lb.className = "vlb";
          lb.textContent = v.label;
          row.appendChild(b);
          row.appendChild(ic);
          row.appendChild(lb);
        });
        vox.appendChild(row);
      }
    }

    _paintAux() {
      const box = this._$("aux");
      if (!box) return;
      box.querySelectorAll(".auxrow").forEach((row, idx) => {
        const k = ["spot", "atmo"][idx];
        const a = this._auxCfg[k];
        if (!a) return;
        const s = this._st(a.light);
        const on = !!(s && s.state === "on");
        row.querySelector(".tg").classList.toggle("on", on);
        const sl = row.querySelector(".auxb");
        if (!this._touchAux || Date.now() - (this._touchAux[k] || 0) > 1500) {
          const b = s && s.attributes ? s.attributes.brightness : null;
          if (b != null) { sl.value = b; sl.style.setProperty("--p", b + "%"); }
        }
        const fol = row.querySelector(".fol");
        const fs = this._st(a.follow);
        const state = fs ? fs.state : "手动控制";
        const manual = state === "手动控制" || state === "手动";
        fol.textContent = manual ? "手动" : "跟随";
        fol.classList.toggle("on", !manual);
      });
      const vox = this._$("vox");
      if (vox && this._voxCfg) {
        vox.querySelectorAll(".tg").forEach((b, i) => {
          const v = this._voxCfg[i];
          if (!v) return;
          const s = this._st(v.id);
          b.classList.toggle("on", !!(s && s.state === "on"));
        });
      }
    }

    _$ (id) { return this._root.querySelector("#" + id); }

    _st(id) {
      return this._hass && this._hass.states ? this._hass.states[id] : null;
    }

    get _on() {
      const s = this._st(this._entity);
      return !!(s && s.state === "on");
    }

    get _hsv() {
      const s = this._st(this._entity);
      const rgb = s && s.attributes ? s.attributes.rgb_color : null;
      if (!rgb) return [0, 1, 1];
      return rgb2hsv(rgb[0], rgb[1], rgb[2]);
    }

    get _hs() {
      if (this._dotH != null) return [this._dotH, this._dotS];
      const hsv = this._hsv;
      return [hsv[0], hsv[1]];
    }

    _paintAll() {
      this._paintChips();
      this._paintAux();
      this._syncFromState();
    }

    _paintChips() {
      const p = this._st(this._powerEntity);
      this._$("pw").textContent = p && p.state !== "unknown" && p.state !== "unavailable" ? p.state + " W" : "-";
      const f = this._st(this._fanEntity);
      this._$("fan").textContent = f ? f.state + " 档" : "-";
      const ps = this._st(this._presetEntity);
      this._$("sub").textContent = ps ? ps.state : "";
      const nm = this._root.querySelector(".hd .t");
      nm.textContent = this._name;
      this._paintPresets(ps);
    }

    _paintPresets(ps) {
      const grpBox = this._$("grp");
      const itmBox = this._$("itm");
      if (!grpBox || !ps) return;
      const opts = (ps.attributes && ps.attributes.options) || [];
      const sig = opts.join("|");
      if (this._psSig !== sig) {                    // 选项变了才重建按钮
        this._psSig = sig;
        this._psMap = {};                           // {组: [{opt,label}]}
        opts.forEach((o) => {
          let g, lab;
          if (o.indexOf("·") >= 0) { g = o.split("·")[0]; lab = o.split("·")[1]; }
          else { g = "自定义"; lab = o.replace(/（.*$/, ""); }
          (this._psMap[g] = this._psMap[g] || []).push({ opt: o, label: lab });
        });
        grpBox.innerHTML = "";
        itmBox.innerHTML = "";
        Object.keys(this._psMap).forEach((g) => {
          const b = document.createElement("button");
          b.className = "gchip";
          b.dataset.grp = g;
          b.textContent = g;
          b.addEventListener("click", () => {
            const cur = this._st(this._presetEntity);
            const inside = cur && this._psMap[g].some((x) => x.opt === cur.state);
            this._grp = g;
            this._renderItems();
            if (!inside) this._pick(this._psMap[g][0].opt);   // 点组=切到该组第一个
          });
          grpBox.appendChild(b);
        });
        this._grp = this._groupOf(ps.state);
        this._renderItems();
      }
      if (!this._grp || !this._psMap[this._grp]) this._grp = this._groupOf(ps.state);
      if (this._psLast !== ps.state) {              // 状态被外部改（自动化/APP）时跟随到对应组
        this._psLast = ps.state;
        if (ps.state.indexOf("自定义") < 0) { this._dotH = null; this._dotS = null; }  // 切成具体预设才作废手选色
        const g = this._groupOf(ps.state);
        if (g && g !== this._grp) { this._grp = g; this._renderItems(); }
      }
      const cur = ps.state;
      grpBox.querySelectorAll(".gchip").forEach((b) => {
        b.classList.toggle("on", b.dataset.grp === this._grp);
      });
      itmBox.querySelectorAll(".pchip").forEach((b) => {
        b.classList.toggle("on", b.dataset.opt === cur);
      });
    }

    _groupOf(state) {
      for (const g of Object.keys(this._psMap || {})) {
        if (this._psMap[g].some((x) => x.opt === state)) return g;
      }
      return Object.keys(this._psMap || {})[0];
    }

    _renderItems() {
      const box = this._$("itm");
      if (!box) return;
      box.innerHTML = "";
      (this._psMap[this._grp] || []).forEach((x) => {
        const b = document.createElement("button");
        b.className = "pchip";
        b.dataset.opt = x.opt;
        b.textContent = x.label;
        b.addEventListener("click", () => this._pick(x.opt));
        box.appendChild(b);
      });
    }

    _pick(opt) {
      this._touchAt = Date.now();
      this._hass.callService("select", "select_option", {
        entity_id: this._presetEntity,
        option: opt,
      });
    }

    _syncFromState() {
      this._paintRing();
      const brt = this._$("brt");
      const s = this._st(this._entity);
      if (brt && !this._dragging && Date.now() - this._touchAt > 1500) {
        if (!this._on) {                            // 关灯时滑条留在最左，不拿回读值把条拽回右边
          brt.value = 1;
          brt.style.setProperty("--p", "1%");
          return;
        }
        const b = s && s.attributes ? s.attributes.brightness : null;
        const v = b != null ? b / 255 : this._hsv[2];
        const pct = Math.max(2, Math.round(v * 100));
        brt.value = pct;
        brt.style.setProperty("--p", pct + "%");
      }
    }

    _drawWheel() {
      const cv = this._$("wheel");
      if (!cv || !cv.getContext) return;
      const N = 160;
      cv.width = N; cv.height = N;
      const ctx = cv.getContext("2d");
      const img = ctx.createImageData(N, N);
      const c = N / 2;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const dx = (x + 0.5 - c) / c, dy = (y + 0.5 - c) / c;
          const r = Math.sqrt(dx * dx + dy * dy);
          const i = (y * N + x) * 4;
          if (r > 1) { img.data[i + 3] = 0; continue; }
          const h = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
          const s = Math.min(1, r);
          const rgb = hsv2rgb(h, s, 1);
          img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2];
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    _paintRing() {
      const on = this._on;
      const v = Math.max(0.02, this._hsv[2]);
      const pct = this._$("pct");
      if (pct) pct.textContent = on ? Math.round(v * 100) + "%" : "关";
      const oo = this._$("onoff");
      if (oo) oo.textContent = on ? "已开" : "已关";
      const btl = this._$("btl");
      if (btl) btl.textContent = on ? "明度" : "已关";
      const hs = this._hs;
      if (!this._dragging) this._paintDot(hs[0], hs[1]);
    }

    _paintDot(hue, sat) {
      const dot = this._$("dot"), cv = this._$("wheel"), host = dot && dot.parentElement;
      if (!dot || !cv || !host) return;
      const cr = cv.getBoundingClientRect(), hr = host.getBoundingClientRect();
      if (!cr.width || !hr.width) return;
      const R2 = cr.width / 2;
      const rad = (hue * Math.PI) / 180;
      const x = (cr.left - hr.left) + cr.width / 2 + Math.sin(rad) * sat * R2;
      const y = (cr.top - hr.top) + cr.height / 2 - Math.cos(rad) * sat * R2 * (cr.height / cr.width);
      dot.style.left = x.toFixed(1) + "px";
      dot.style.top = y.toFixed(1) + "px";
      dot.style.background = "hsl(" + Math.round(hue) + "," + Math.round(sat * 100) + "%,52%)";
    }

    _wheelPick(ev) {
      const cv = this._$("wheel");
      const rect = cv.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      const dx = ev.clientX - cx, dy = ev.clientY - cy;
      const r = Math.sqrt(dx * dx + dy * dy) / (rect.width / 2);
      const hue = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
      return { hue: hue, sat: Math.max(0, Math.min(1, r)), r: r };
    }

    _onDown(e) {
      const p = this._wheelPick(e);
      this._touchAt = Date.now();
      if (p.r < 0.16) {                            // 圆心 → 开关
        const on = this._on;
        this._hass.callService("light", on ? "turn_off" : "turn_on", { entity_id: this._entity });
        return;
      }
      this._dragging = true;
      try { this._$("wheel").setPointerCapture(e.pointerId); } catch (_) { }
      this._setColor(p.hue, p.sat);
      e.preventDefault();
    }

    _onMove(e) {
      if (!this._dragging) return;
      this._touchAt = Date.now();
      const p = this._wheelPick(e);
      this._setColor(p.hue, p.sat);
      e.preventDefault();
    }

    _onUp(e) {
      if (!this._dragging) return;
      this._dragging = false;
      try { this._$("wheel").releasePointerCapture(e ? e.pointerId : 0); } catch (_) { }
      this._commit();
    }

    _setColor(hue, sat) {
      const v = Math.max(0.02, this._hsv[2], this._on ? this._hsv[2] : 0.8);
      this._dotH = hue;
      this._dotS = sat;
      this._paintDot(hue, sat);
      this._send(hsv2rgb(hue, sat, v));
    }

    _sendBright(v) {
      const hs = this._hs;
      this._send(hsv2rgb(hs[0], hs[1], Math.max(0.02, v)));
    }

    _commit() { this._touchAt = Date.now(); this._send(this._lastRgb); }

    _send(rgb) {
      if (!this._hass) return;
      if (!rgb) {
        const hs = this._hs;
        rgb = hsv2rgb(hs[0], hs[1], Math.max(0.02, this._hsv[2]));
      }
      this._lastRgb = rgb;
      const now = Date.now();
      const gap = 110;
      if (this._pending) clearTimeout(this._pending);
      if (now - this._lastSend >= gap) {
        this._lastSend = now;
        this._hass.callService("light", "turn_on", { entity_id: this._entity, rgb_color: rgb });
      } else {
        this._pending = setTimeout(() => {
          this._pending = null;
          this._lastSend = Date.now();
          this._hass.callService("light", "turn_on", { entity_id: this._entity, rgb_color: this._lastRgb });
        }, gap);
      }
    }
  }

  if (!customElements.get(TAG)) customElements.define(TAG, NetleaLightCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: TAG,
    name: "尼特利灯控（圆环版）",
    description: "圆环开关+明度、色谱滑条、功率与风扇档位，一卡搞定",
    preview: true,
  });
})();






