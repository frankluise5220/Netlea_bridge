/* 尼特利主灯 · 一体化灯控卡（圆环 + 色谱 + 功率/风扇）
 * 用法：
 *   type: custom:netlea-light-card
 *   entity: light.netlea_tank_light          # 主灯光源（rgb）
 *   power_entity: sensor.ni_te_li_shui_zu_shi_guang_zhu_deng_gong_lu
 *   fan_entity: sensor.ni_te_li_shui_zu_shi_guang_zhu_deng_feng_shan_dang_wei  # 只读，风扇跟随功率
 *   preset_entity: select.netlea_master_preset
 *
 * 圆环：点圆心 = 开关；沿圆环拖动 = 选色相（环本身是彩虹色轮）；弧长 = 当前明度
 * 竖条：饱和；明度（0-100%）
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
    ".ring svg{width:100%;max-width:134px;aspect-ratio:1/1;height:auto;touch-action:none;cursor:pointer}",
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
    ".pct{font-size:24px;font-weight:700;color:var(--primary-text-color);line-height:1.1}",
    ".watt{font-size:11px;color:var(--secondary-text-color);font-variant-numeric:tabular-nums}",
    ".onoff{font-size:10px;letter-spacing:.06em;color:var(--secondary-text-color);margin-top:1px}",
    ".row{display:flex;align-items:center;gap:6px;margin-top:7px}",
    ".lb{width:22px;font-size:10px;color:var(--secondary-text-color);text-align:right;flex:0 0 auto}",
    "input[type=range]{-webkit-appearance:none;appearance:none;flex:1 1 auto;height:17px;",
    "margin:0;background:transparent;outline:none;cursor:pointer}",
    "input[type=range]::-webkit-slider-runnable-track{height:17px;border-radius:5px}",
    "input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;",
    "margin-top:2px;border-radius:50%;background:#fff;border:2px solid rgba(0,0,0,.35);",
    "box-shadow:0 1px 2px rgba(0,0,0,.3)}",
    "input[type=range]::-moz-range-track{height:17px;border-radius:5px}",
    "input[type=range]::-moz-range-thumb{width:13px;height:13px;border-radius:50%;",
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
    ".auxrow{display:flex;align-items:center;gap:6px;margin-top:6px}",
    ".ic{--mdc-icon-size:15px;color:var(--secondary-text-color);flex:0 0 auto}",
    ".tg{position:relative;width:28px;height:15px;border-radius:8px;border:none;padding:0;flex:0 0 auto;",
    "background:var(--divider-color,rgba(0,0,0,.2));cursor:pointer;transition:background .15s}",
    ".tg i{position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;",
    "background:#fff;transition:left .15s;box-shadow:0 1px 1px rgba(0,0,0,.25)}",
    ".tg.on{background:var(--primary-color,#0aa)}",
    ".tg.on i{left:15px}",
    ".fol{flex:0 0 auto;border:1px solid var(--divider-color,rgba(0,0,0,.15));background:transparent;",
    "color:var(--secondary-text-color);font:inherit;font-size:10px;line-height:1.1;padding:2px 4px;",
    "border-radius:6px;cursor:pointer;min-width:34px}",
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
        '<div class="ringbar">' +
        '<div class="ring"><svg viewBox="0 0 120 120" id="svg">' +
        '<g id="hueg"></g>' +
        '<circle id="arc" cx="60" cy="60" r="' + R + '" fill="none" stroke-width="9" ' +
        'stroke-linecap="round"/></svg>' +
        '<div class="mid"><div class="pct" id="pct">--</div>' +
        '<div class="watt" id="watt"></div><div class="onoff" id="onoff"></div></div></div>' +
        '<div class="vcol">' +
        '<div class="vbox"><div class="vbar" id="satbar"><div class="kn" id="satkn"></div></div>' +
        '<div class="vlbl">饱和</div></div>' +
        '<div class="vbox"><div class="vbar" id="bribar"><div class="kn" id="brikn"></div></div>' +
        '<div class="vlbl">明度</div></div>' +
        '</div></div>' +
        '<div class="psw" id="grp"></div><div class="psw" id="itm"></div>' +
        '<div id="aux"></div>' +
        '<div id="vox"></div>' +
        '<div class="ft">' +
        '<div class="chip"><ha-icon icon="mdi:flash"></ha-icon><span class="k">功率</span><span class="v" id="pw">-</span></div>' +
        '<div class="chip"><ha-icon icon="mdi:fan"></ha-icon><span class="k">风扇</span><span class="v" id="fan">-</span></div>' +
        '</div>';
      root.appendChild(wrap);
      this._root = root;

      const svg = this._$("svg");
      svg.addEventListener("pointerdown", (e) => this._onDown(e));
      svg.addEventListener("pointermove", (e) => this._onMove(e));
      svg.addEventListener("pointerup", (e) => this._onUp(e));
      svg.addEventListener("pointercancel", () => this._onUp(null));
      // 圆环 = 彩虹色轮（36 段），内圈留白
      const hueg = this._$("hueg");
      if (hueg) {
        const NS = "http://www.w3.org/2000/svg";
        for (let i = 0; i < 36; i++) {
          const a0 = (i * 10) * Math.PI / 180, a1 = ((i + 1) * 10) * Math.PI / 180;
          const x0 = 60 + R * Math.sin(a0), y0 = 60 - R * Math.cos(a0);
          const x1 = 60 + R * Math.sin(a1), y1 = 60 - R * Math.cos(a1);
          const p = document.createElementNS(NS, "path");
          p.setAttribute("d", "M" + x0.toFixed(2) + " " + y0.toFixed(2) + "A" + R + " " + R +
            " 0 0 1 " + x1.toFixed(2) + " " + y1.toFixed(2));
          p.setAttribute("fill", "none");
          p.setAttribute("stroke-width", "9");
          p.setAttribute("stroke", "hsl(" + (i * 10) + ",90%,55%)");
          hueg.appendChild(p);
        }
      }
      const satBar = this._$("satbar"), briBar = this._$("bribar");
      const bindBar = (bar, which) => {
        const move = (ev) => {
          ev.preventDefault();
          this._touchAt = Date.now();
          this._setBar(which, ev);
        };
        bar.addEventListener("pointerdown", (ev) => {
          try { bar.setPointerCapture(ev.pointerId); } catch (_) { }
          move(ev);
        });
        bar.addEventListener("pointermove", (ev) => { if (ev.buttons || ev.pressure) move(ev); });
        bar.addEventListener("pointerup", () => { this._touchAt = Date.now(); });
      };
      if (satBar) bindBar(satBar, "sat");
      if (briBar) bindBar(briBar, "bri");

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
          '<ha-icon class="ic" icon="' + a.icon + '"></ha-icon>' +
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
          this._hass.callService("light", "turn_on", {
            entity_id: a.light, brightness: Number(sl.value),
          });
        });
        sl.addEventListener("change", () => { this._touchAux[k] = Date.now(); });
        fol.addEventListener("click", () => {
          const st = this._st(a.follow);
          const opts = (st && st.attributes && st.attributes.options) || ["手动", "随主灯亮", "主灯灭时亮"];
          const i = Math.max(0, opts.indexOf(st ? st.state : ""));
          const next = opts[(i + 1) % opts.length];
          this._hass.callService("select", "select_option", { entity_id: a.follow, option: next });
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
          row.appendChild(b);
          row.appendChild(ic);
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
          if (b != null) sl.value = b;
        }
        const fol = row.querySelector(".fol");
        const fs = this._st(a.follow);
        const state = fs ? fs.state : "手动";
        fol.textContent = state.replace("主灯灭时亮", "逆主").replace("随主灯亮", "随主").replace("手动", "手动");
        fol.classList.toggle("on", state && state !== "手动");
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
      const hsv = this._hsv;
      const s = this._st(this._entity);
      this._hg = hsv[0];
      this._sg = hsv[1];
      const b = s && s.attributes ? s.attributes.brightness : null;
      this._bg = b != null ? Math.max(0.02, b / 255) : Math.max(0.02, hsv[2]);
      this._paintBars();
      this._paintRing();
    }

    _paintBars() {
      const sb = this._$("satbar"), bb = this._$("bribar");
      if (!sb || !bb) return;
      const H = Math.round(this._hg || 0);
      sb.style.background = "linear-gradient(to top,hsl(" + H + ",0%,64%),hsl(" + H + ",100%,52%))";
      bb.style.background = "linear-gradient(to top,#1b1b1b,#6d6d6d,hsl(" + H +
        "," + Math.round((this._sg == null ? 1 : this._sg) * 100) + "%,62%))";
      this._$("satkn").style.top = ((1 - (this._sg == null ? 1 : this._sg)) * 100).toFixed(1) + "%";
      this._$("brikn").style.top = ((1 - (this._bg == null ? 1 : this._bg)) * 100).toFixed(1) + "%";
    }

    _setBar(which, ev) {
      const bar = this._$(which === "sat" ? "satbar" : "bribar");
      if (!bar) return;
      const rect = bar.getBoundingClientRect();
      let f = (rect.bottom - ev.clientY) / rect.height;
      f = Math.max(0, Math.min(1, f));
      if (which === "sat") this._sg = f;
      else this._bg = 0.02 + f * 0.98;
      this._paintBars();
      this._paintRing();
      this._send(hsv2rgb(this._hg || 0, which === "sat" ? this._sg : this._sg, this._bg));
    }

    _paintRing() {
      const on = this._on;
      const v = this._bg == null ? this._hsv[2] : this._bg;
      const hue = this._hg == null ? this._hsv[0] : this._hg;
      const s = this._sg == null ? this._hsv[1] : this._sg;
      const base = "hsl(" + Math.round(hue) + "," + Math.round(s * 100) + "%,52%)";
      const arc = this._$("arc");
      const len = Math.max(0.06, on ? v : 0) * C;
      arc.setAttribute("stroke-dasharray", len.toFixed(1) + " " + C.toFixed(1));
      arc.setAttribute("stroke-dashoffset", "0");
      arc.setAttribute("stroke", on ? base : "var(--secondary-text-color)");
      arc.style.transform = "rotate(-90deg)";
      arc.style.transformOrigin = "60px 60px";
      this._$("pct").textContent = on ? Math.round(v * 100) + "%" : "关";
      const pw = this._$("pw").textContent;
      this._$("watt").textContent = on ? pw : "";
      this._$("onoff").textContent = on ? "已开" : "已关";
    }

    _angleFrac(ev) {
      const svg = this._$("svg");
      const box = svg.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const dx = ev.clientX - cx;
      const dy = ev.clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const norm = dist / (box.width / 2);         // 0 = 中心, 1 = 外沿
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;  // 0 = 右侧，顺时针增大
      deg = (deg + 90 + 360) % 360;                // 归零到正上方
      return { frac: deg / 360, norm: norm };
    }

    _onDown(e) {
      const { norm } = this._angleFrac(e);
      if (norm < 0.42) {                            // 圆心区域 → 开关
        this._touchAt = Date.now();
        const on = this._on;
        this._hass.callService("light", on ? "turn_off" : "turn_on", { entity_id: this._entity });
        return;
      }
      this._dragging = true;
      this._touchAt = Date.now();
      this._$("svg").setPointerCapture(e.pointerId);
      this._setHue(e);
    }

    _onMove(e) {
      if (!this._dragging) return;
      this._touchAt = Date.now();
      this._setHue(e);
    }

    _onUp(e) {
      if (!this._dragging) return;
      this._dragging = false;
      try { this._$("svg").releasePointerCapture(e ? e.pointerId : 0); } catch (_) { }
      this._commit();
    }

    _setHue(e) {
      const { frac } = this._angleFrac(e);
      this._hg = Math.round(Math.max(0, Math.min(1, frac)) * 360) % 360;
      this._paintBars();
      this._paintRing();
      this._send(hsv2rgb(this._hg, this._sg == null ? 1 : this._sg, this._bg == null ? 1 : this._bg));
    }

    _commit() { this._touchAt = Date.now(); this._send(this._lastRgb); }

    _send(rgb) {
      if (!this._hass) return;
      if (!rgb) rgb = hsv2rgb(this._hg || 0, this._sg == null ? 1 : this._sg, this._bg == null ? 1 : this._bg);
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






