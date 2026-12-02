/*! seatmap-embed v1
 * 活動報到系統用:讀取 seatmap.json,畫出「西螺森活武樹園區」場配圖,標示每張桌子的桌號,
 * 並可用桌號(或桌位 id)讓某一張桌子亮起來。不需要任何套件,純 JavaScript + SVG。
 *
 * 用法:
 *   <div id="map" style="height:70vh"></div>
 *   <script src="seatmap-embed.js"></script>
 *   <script>
 *     SeatMap.load("seatmap.json").then(function (data) {
 *       var m = SeatMap.mount(document.getElementById("map"), data, { interactive: true });
 *       m.highlight("A12");            // 以「桌號」亮出;也可傳 id,如 "B1-3"、"T2-5"
 *       m.onTableClick(function (t) { console.log(t.id, t.number, t.seats); });
 *     });
 *   </script>
 */
(function (g) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg", TS = 7.4;
  var VB0 = { x: 40, y: 715, w: 1600, h: 850 };

  function el(tag, a, txt, p) {
    var e = document.createElementNS(NS, tag);
    for (var k in (a || {})) e.setAttribute(k, a[k]);
    if (txt != null) e.textContent = txt;
    if (p) p.appendChild(e);
    return e;
  }
  function pts(a) { return a.map(function (p) { return p.join(","); }).join(" "); }
  function rot(x, y, u, v, th) {
    var r = th * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return [x + u * c - v * s, y + u * s + v * c];
  }
  function text(p, x, y, str, fs, cls, anchor) {
    String(str).split("\n").forEach(function (l, i, arr) {
      el("text", { x: x, y: y + (i - (arr.length - 1) / 2) * fs * 1.15 + fs * .35, "text-anchor": anchor || "middle", "font-size": fs, "class": cls || "sm-halo" }, l, p);
    });
  }

  var CSS = ".sm-halo{fill:#1d2a1f;paint-order:stroke;stroke:#fff;stroke-width:3.2px;stroke-linejoin:round;font-weight:600;pointer-events:none;font-family:-apple-system,'Noto Sans TC','PingFang TC',sans-serif}" +
    ".sm-no{fill:#1d2a1f;paint-order:stroke;stroke:#fff;stroke-width:1.5px;stroke-linejoin:round;font-weight:700;pointer-events:none;font-family:-apple-system,'Noto Sans TC',sans-serif}" +
    ".sm-fine{display:none}.sm-z1 .sm-fine{display:inline}.sm-nz{display:none}.sm-z3 .sm-nz{display:inline}.sm-always .sm-nz{display:inline}" +
    ".sm-pulse{fill:none;stroke:#e0422a;stroke-width:3;animation:smpl 1s ease-in-out infinite}@keyframes smpl{50%{stroke-opacity:.25}}" +
    ".sm-t{cursor:pointer}.sm-t:hover rect,.sm-t:hover circle.sm-top{stroke:#e0722a;stroke-width:2.4}";

  function drawBase(svg) {
    var defs = el("defs", {}, null, svg);
    function lg(id, c1, c2) { var g2 = el("linearGradient", { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, null, defs); el("stop", { offset: 0, "stop-color": c1 }, null, g2); el("stop", { offset: 1, "stop-color": c2 }, null, g2); }
    var rg = el("radialGradient", { id: "smLawn", cx: .55, cy: .55, r: .8 }, null, defs); el("stop", { offset: 0, "stop-color": "#b7da9f" }, null, rg); el("stop", { offset: 1, "stop-color": "#93be7c" }, null, rg);
    lg("smTent", "#fffaf0", "#f1e3bd"); lg("smStage", "#a03088", "#721259"); lg("smPond", "#aadbe8", "#6db4cc"); lg("smRoad", "#d8dadd", "#c9ccd0");
    var cp = el("clipPath", { id: "smClip" }, null, defs); el("rect", { x: 48, y: 722, width: 1578, height: 834, rx: 32 }, null, cp);
    var f = el("g", { "clip-path": "url(#smClip)" }, null, svg);
    el("rect", { x: 48, y: 722, width: 1578, height: 834, fill: "url(#smLawn)" }, null, f);
    var FOREST = [[640, 722], [1216, 724], [946, 802], [786, 876], [730, 892], [696, 914], [486, 964], [444, 968], [428, 982], [224, 1062], [48, 1122], [48, 860], [472, 760], [640, 722]];
    el("polygon", { points: pts(FOREST), fill: "#6a9d6f", stroke: "#6a9d6f", "stroke-width": 8, "stroke-linejoin": "round" }, null, f);
    el("polygon", { points: pts([[1618, 764], [1626, 764], [1626, 878], [1612, 878], [1600, 866], [1584, 836], [1580, 806], [1570, 796], [1612, 772]]), fill: "#6a9d6f" }, null, f);
    el("polygon", { points: pts([[48, 722], [626, 722], [48, 858]]), fill: "url(#smRoad)" }, null, f);
    var PATH = "#f4f1e8", EDGE = "#d6d1c3";
    function road(P, w) { [[EDGE, w + 5], [PATH, w]].forEach(function (c) { el("polyline", { points: pts(P), fill: "none", stroke: c[0], "stroke-width": c[1], "stroke-linecap": "round", "stroke-linejoin": "round" }, null, f); }); }
    road([[731, 1305], [735, 1215], [722, 1150], [705, 1100], [690, 1062]], 30);
    road([[690, 1062], [668, 1024], [664, 992], [684, 955], [722, 925], [775, 898], [838, 880]], 24);
    el("ellipse", { cx: 988, cy: 874, rx: 132, ry: 46, fill: EDGE }, null, f); el("ellipse", { cx: 988, cy: 874, rx: 128, ry: 42, fill: PATH }, null, f);
    road([[1100, 868], [1148, 858], [1268, 838], [1368, 818], [1488, 790], [1580, 758], [1640, 730]], 24);
    road([[690, 1090], [600, 1100], [498, 1122], [398, 1148], [298, 1172], [190, 1196]], 20);
    road([[430, 1158], [456, 1260], [482, 1368]], 22);
    road([[852, 1372], [1640, 1372]], 24);
    el("polygon", { points: pts([[198, 1212], [503, 1140], [538, 1297], [353, 1344], [76, 1407], [73, 1250], [198, 1239]]), fill: "#c3c7cd", stroke: "#aeb2b9", "stroke-width": 2, "stroke-linejoin": "round" }, null, f);
    [[[498, 984], [616, 957], [628, 1020], [458, 1057]], [[63, 1169], [193, 1155], [198, 1235], [70, 1245]]].forEach(function (P) { el("polygon", { points: pts(P), fill: "#e1d9c8", stroke: "#b6a98f", "stroke-width": 2, "stroke-linejoin": "round" }, null, f); });
    el("path", { d: "M643 1430 V1372 C643 1324 684 1295 730 1295 C776 1295 817 1324 817 1372 V1430 Z", fill: EDGE }, null, f);
    el("path", { d: "M648 1430 V1372 C648 1327 687 1300 730 1300 C773 1300 812 1327 812 1372 V1430 Z", fill: PATH }, null, f);
    el("rect", { x: 48, y: 1424, width: 1578, height: 112, fill: "url(#smRoad)" }, null, f);
    var POND = [[1594, 926], [1640, 926], [1640, 1098], [1564, 1102], [1520, 1090], [1498, 1074], [1476, 1038], [1470, 1010], [1472, 968], [1488, 948], [1500, 942], [1550, 930]];
    [["#d6d1c3", 122], ["#e2dfd4", 112], ["#a9cf93", 52]].forEach(function (c) { el("polygon", { points: pts(POND), fill: "none", stroke: c[0], "stroke-width": c[1], "stroke-linejoin": "round" }, null, f); });
    el("polygon", { points: pts(POND), fill: "url(#smPond)", "stroke-linejoin": "round" }, null, f);
    el("rect", { x: 48, y: 722, width: 1578, height: 834, rx: 32, fill: "none", stroke: "#cfd3c8", "stroke-width": 3 }, null, svg);
    text(svg, 190, 1478, "雲24 鄉道", 26, "sm-halo");
    text(svg, 1548, 1018, "生態池", 18, "sm-halo");
  }

  function drawTent(layer, t) {
    var isD = t.type === "D";
    var tips = isD ? [[-7.5, 0], [-4.8, -4.15], [0, -4.15], [4.8, -4.15], [7.5, 0], [4.8, 4.15], [0, 4.15], [-4.8, 4.15]]
      : [0, 1, 2, 3, 4, 5].map(function (k) { var a = (-90 + 60 * k) * Math.PI / 180; return [5 * Math.cos(a), 5 * Math.sin(a)]; });
    var ctl = isD ? function (p, q) { return [(p[0] + q[0]) / 2 * .12, (p[1] + q[1]) / 2 * .12]; }
      : function (p, q) { var m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], r = Math.hypot(m[0], m[1]); return [m[0] / r * 1.27, m[1] / r * 1.27]; };
    var d = "M" + tips[0][0] + " " + tips[0][1];
    tips.forEach(function (p, i) { var q = tips[(i + 1) % tips.length], c = ctl(p, q); d += " Q" + c[0] + " " + c[1] + " " + q[0] + " " + q[1]; });
    var g2 = el("g", { transform: "translate(" + t.x + " " + t.y + ") rotate(" + t.rot + ") scale(" + TS + ")" }, null, layer);
    el("path", { d: d + "Z", fill: "url(#smTent)", stroke: "#d4a22a", "stroke-width": 2.2, "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round" }, null, g2);
    text(layer, t.x, t.y - (isD ? 36 : 42) - (t.y < 1000 ? 12 : 0), t.name, 15, "sm-halo");
  }

  function mount(container, data, opts) {
    opts = opts || {};
    var root = el("svg", { viewBox: VB0.x + " " + VB0.y + " " + VB0.w + " " + VB0.h, style: "width:100%;height:100%;display:block;touch-action:none;user-select:none", role: "img", "aria-label": "場配圖" });
    el("style", {}, CSS, root);
    drawBase(root);
    var gItems = el("g", {}, null, root), gHL = el("g", {}, null, root);
    var clickCb = null, byId = {}, byNo = {}, curData = data, statusFn = opts.status || null;

    function numberOf(t) { return t.number || ""; }
    function build() {
      while (gItems.firstChild) gItems.removeChild(gItems.firstChild);
      byId = {}; byNo = {};
      var D = curData;
      // 市集
      (D.stalls || []).forEach(function (s) {
        var x = s.x - 11.75;
        el("rect", { x: x + .6, y: 1500, width: 22.2, height: 22.2, rx: 3, fill: "#2a8a4d", stroke: "#17582e", "stroke-width": 1.2 }, null, gItems);
        text(gItems, s.x, 1511, s.no, 11, "sm-no");
        el("text", { x: s.x + 3.5, y: 1493, "font-size": 9, "class": "sm-halo sm-fine", transform: "rotate(-90 " + (s.x + 3.5) + " 1493)", "text-anchor": "start" }, s.name, gItems);
      });
      // 取餐、行政區
      (D.food || []).forEach(function (f) {
        el("rect", { x: f.x - 22, y: f.y - 7.5, width: 44, height: 15, rx: 4, fill: f.kind === "素" ? "#1f6b3d" : "#bf6fb7", stroke: "rgba(0,0,0,.45)", "stroke-width": 1.2 }, null, gItems);
        text(gItems, f.x, f.y - 16, f.name, 11, "sm-halo sm-fine");
      });
      (D.admin || []).forEach(function (a) {
        el("rect", { x: a.x - 11, y: a.y - 11, width: 22, height: 22, rx: 4, fill: a.key === "D" || a.key === "E" ? "#8b3a5e" : "#33383e", stroke: "rgba(0,0,0,.45)", "stroke-width": 1.2 }, null, gItems);
        el("text", { x: a.x, y: a.y + 5, "text-anchor": "middle", "font-size": 13, fill: "#fff", "font-weight": 700, style: "pointer-events:none" }, a.key === "med" ? "+" : a.key, gItems);
        text(gItems, a.x + (a.x < 700 ? -20 : 20), a.y, a.name, 12, "sm-halo sm-fine", a.x < 700 ? "end" : "start");
      });
      // 地標
      (D.landmarks || []).forEach(function (m) {
        if (m.key === "stage") { var g2 = el("g", { transform: "rotate(" + (m.rot || 0) + " " + m.x + " " + m.y + ")" }, null, gItems); el("rect", { x: m.x - m.w / 2, y: m.y - m.h / 2, width: m.w, height: m.h, rx: 6, fill: "url(#smStage)", stroke: "#4a0b3b", "stroke-width": 1.6 }, null, g2); el("text", { x: m.x, y: m.y + 7, "text-anchor": "middle", "font-size": 20, fill: "#fff", "font-weight": 700 }, "舞台", g2); }
        else if (m.key === "exhA") { el("rect", { x: m.x - 6.65, y: m.y - 6.65, width: 13.3, height: 13.3, rx: 1.5, fill: "#6a2fa3", stroke: "#fff", "stroke-width": 1.4 }, null, gItems); el("text", { x: m.x, y: m.y + 3.3, "text-anchor": "middle", "font-size": 9, fill: "#fff", "font-weight": 700 }, "A", gItems); }
        else if (m.key === "exhB") { el("circle", { cx: m.x, cy: m.y, r: 7.4, fill: "#6a2fa3", stroke: "#fff", "stroke-width": 1.4 }, null, gItems); el("text", { x: m.x, y: m.y + 3.6, "text-anchor": "middle", "font-size": 10, fill: "#fff", "font-weight": 700 }, "B", gItems); }
        else if (m.key === "gate") { el("path", { d: "M726.7 1342 A18.3 18.3 0 0 1 763.3 1342", fill: "none", stroke: "#e0731e", "stroke-width": 7 }, null, gItems); text(gItems, 745, 1334, "入口", 18, "sm-halo"); }
        else if (m.key === "wc") { el("rect", { x: m.x - 11, y: m.y - 9, width: 22, height: 18, rx: 3, fill: "#5c6168", stroke: "#fff", "stroke-width": 1.2 }, null, gItems); el("text", { x: m.x, y: m.y + 3, "text-anchor": "middle", "font-size": 8.5, fill: "#fff", "font-weight": 700 }, "WC", gItems); }
        else if (m.key === "P") { el("rect", { x: m.x - 18, y: m.y - 18, width: 36, height: 36, rx: 6, fill: "#1f3b5c", stroke: "#fff", "stroke-width": 1.5 }, null, gItems); el("text", { x: m.x, y: m.y + 7, "text-anchor": "middle", "font-size": 18, fill: "#fff", "font-weight": 700 }, "P", gItems); }
        else if (m.key === "cam") { el("rect", { x: m.x - 15, y: m.y - 4, width: 30, height: 8, rx: 1.5, fill: "#1f7fd6", stroke: "#fff", "stroke-width": 1.2 }, null, gItems); }
      });
      // 星芒帳
      (D.tents || []).forEach(function (t) { drawTent(gItems, t); });
      // 桌子
      (D.tables || []).forEach(function (t) {
        byId[t.id] = t; if (t.number) byNo[String(t.number).toUpperCase()] = t;
        if (t.x == null) return; // 位置未定的桌子(如 C 區):可用桌號查詢,但地圖上不畫
        var f = !!t.number, st = statusFn ? statusFn(t) : null, g2 = el("g", { "class": "sm-t", "data-id": t.id }, null, gItems);
        if (t.kind === "beach") {
          for (var i = 0; i < 4; i++) { var a = i * Math.PI / 2 + Math.PI / 4; el("circle", { cx: t.x + 6.8 * Math.cos(a), cy: t.y + 6.8 * Math.sin(a), r: 2.7, fill: "#f1f1ee", stroke: "#7b7f86", "stroke-width": .8 }, null, g2); }
          el("circle", { "class": "sm-top", cx: t.x, cy: t.y, r: 4.5, fill: st ? st.fill : (f ? "#eaf7ef" : "#fff"), stroke: st ? st.stroke : (f ? "#2f8f5b" : "#7f8793"), "stroke-width": 1.3, "stroke-dasharray": (f || st) ? "none" : "2 1.5" }, null, g2);
        } else {
          var gg = el("g", { transform: "translate(" + t.x + " " + t.y + ") rotate(" + t.rot + ") scale(" + TS + ")" }, null, g2);
          for (var k = -1; k <= 1; k++) { el("circle", { cx: k * .6, cy: -.62, r: .24, fill: "#8aa6cf", stroke: "#3d5a85", "stroke-width": .05 }, null, gg); el("circle", { cx: k * .6, cy: .62, r: .24, fill: "#8aa6cf", stroke: "#3d5a85", "stroke-width": .05 }, null, gg); }
          el("rect", { x: -.9, y: -.3, width: 1.8, height: .6, fill: st ? st.fill : (f ? "#eaf7ef" : "#fff"), stroke: st ? st.stroke : (f ? "#2f8f5b" : "#7f8793"), "stroke-width": 1.3, "vector-effect": "non-scaling-stroke", "stroke-dasharray": (f || st) ? "none" : "2 1.5" }, null, gg);
        }
        if (f) el("text", { x: t.x, y: t.y + (st && st.label ? -.2 : 1.1), "text-anchor": "middle", "font-size": 3.3, "class": "sm-no sm-nz" }, numberOf(t), g2);
        if (st && st.label) el("text", { x: t.x, y: t.y + 3, "text-anchor": "middle", "font-size": 2.9, "class": "sm-no sm-nz" }, st.label, g2);
        g2.addEventListener("click", function (e) { e.stopPropagation(); if (clickCb && !moved) clickCb(t); });
      });
    }

    var vb = { x: VB0.x, y: VB0.y, w: VB0.w, h: VB0.h }, moved = false;
    function apply() {
      vb.w = Math.max(70, Math.min(VB0.w, vb.w)); vb.h = vb.w * VB0.h / VB0.w;
      vb.x = Math.max(VB0.x - 30, Math.min(VB0.x + VB0.w - vb.w + 30, vb.x)); vb.y = Math.max(VB0.y - 30, Math.min(VB0.y + VB0.h - vb.h + 30, vb.y));
      root.setAttribute("viewBox", vb.x + " " + vb.y + " " + vb.w + " " + vb.h);
      var z = VB0.w / vb.w; root.setAttribute("class", (z >= 1.7 ? "sm-z1 " : "") + (z >= 3 ? "sm-z3 " : "") + (opts.showNumbers === "always" ? "sm-always" : ""));
    }
    function zoomAt(px, py, f) { var nw = Math.max(70, Math.min(VB0.w, vb.w * f)), k = nw / vb.w; vb.x = px - (px - vb.x) * k; vb.y = py - (py - vb.y) * k; vb.w = nw; apply(); }
    function toSvg(cx, cy) { var r = root.getBoundingClientRect(); return { x: vb.x + (cx - r.left) / r.width * vb.w, y: vb.y + (cy - r.top) / r.height * vb.h }; }
    if (opts.interactive !== false) {
      root.addEventListener("wheel", function (e) { e.preventDefault(); var p = toSvg(e.clientX, e.clientY); zoomAt(p.x, p.y, e.deltaY < 0 ? .85 : 1.18); }, { passive: false });
      var ptr = {}, n = 0, last = null, d0 = 0;
      root.addEventListener("pointerdown", function (e) { ptr[e.pointerId] = [e.clientX, e.clientY]; n = Object.keys(ptr).length; moved = false; last = [e.clientX, e.clientY]; if (n === 2) { var v = Object.values(ptr); d0 = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); } });
      root.addEventListener("pointermove", function (e) {
        if (!ptr[e.pointerId]) return; ptr[e.pointerId] = [e.clientX, e.clientY]; n = Object.keys(ptr).length;
        if (n === 2) { var v = Object.values(ptr), d = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); if (d0) { var m = toSvg((v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2); zoomAt(m.x, m.y, d0 / d); d0 = d; } moved = true; return; }
        if (last) { var dx = e.clientX - last[0], dy = e.clientY - last[1]; if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; var r = root.getBoundingClientRect(); vb.x -= dx / r.width * vb.w; vb.y -= dy / r.height * vb.h; last = [e.clientX, e.clientY]; apply(); }
      });
      function up(e) { delete ptr[e.pointerId]; if (Object.keys(ptr).length < 2) d0 = 0; if (!Object.keys(ptr).length) { last = null; setTimeout(function () { moved = false; }, 0); } }
      root.addEventListener("pointerup", up); root.addEventListener("pointercancel", up);
    }
    container.innerHTML = ""; container.appendChild(root); build(); apply();

    var api = {
      svg: root,
      table: function (key) { key = String(key); return byId[key] || byNo[key.toUpperCase()] || null; },
      highlight: function (key, o) {
        o = o || {}; var keys = Array.isArray(key) ? key : [key], first = null;
        if (!o.add) while (gHL.firstChild) gHL.removeChild(gHL.firstChild);
        keys.forEach(function (k) { var t = api.table(k); if (!t) return; first = first || t; if (t.x == null) return; el("circle", { cx: t.x, cy: t.y, r: 13, "class": "sm-pulse" }, null, gHL); });
        if (first && first.x != null && o.zoom !== false) api.zoomTo(first.x, first.y, o.width || 330);
        return first;
      },
      clearHighlight: function () { while (gHL.firstChild) gHL.removeChild(gHL.firstChild); },
      zoomTo: function (x, y, w) { vb.w = w || 330; vb.h = vb.w * VB0.h / VB0.w; vb.x = x - vb.w / 2; vb.y = y - vb.h / 2; apply(); },
      fit: function () { vb = { x: VB0.x, y: VB0.y, w: VB0.w, h: VB0.h }; apply(); },
      setStatus: function (fn) { statusFn = fn; build(); },
      refresh: function () { build(); },
      setNumbers: function (map) { (curData.tables || []).forEach(function (t) { if (map[t.id] !== undefined) t.number = map[t.id]; }); build(); },
      setData: function (d) { curData = d; build(); },
      onTableClick: function (fn) { clickCb = fn; }
    };
    return api;
  }

  function load(url) { return fetch(url, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("seatmap.json " + r.status); return r.json(); }); }
  g.SeatMap = { mount: mount, load: load, version: 1 };
})(window);
