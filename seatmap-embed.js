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
  var NS = "http://www.w3.org/2000/svg", TS = 12;
  var VB0 = { x: 0, y: 0, w: 2000, h: 888 };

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

  /*BASE-BEGIN*/
// 底圖(自行繪製的向量圖,依主辦「場配圖 v2」空拍底圖描繪)。座標系:2000 × 888。
// venue-map.html 與 seatmap-embed.js 共用這一份;由 seat-backend/sync_base.py 同步貼入兩處(標記 BASE-BEGIN / BASE-END)。
function venueBaseDraw(svg,pfx){
 const NS="http://www.w3.org/2000/svg";
 const el=(t,a,p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);(p||svg).appendChild(e);return e};
 const pts=a=>a.map(p=>p.join(",")).join(" ");
 const defs=el("defs",{});
 const lin=(id,c1,c2)=>{const g=el("linearGradient",{id:pfx+id,x1:0,y1:0,x2:0,y2:1},defs);el("stop",{offset:0,"stop-color":c1},g);el("stop",{offset:1,"stop-color":c2},g)};
 lin("Road","#a9acb0","#92959a");lin("Pond","#5f8f86","#3e6a63");lin("Bld","#8b8f95","#6d7177");lin("Roof","#d8d5cc","#bfbab0");
 const rg=el("radialGradient",{id:pfx+"Lawn",cx:.55,cy:.5,r:.9},defs);el("stop",{offset:0,"stop-color":"#b6d392"},rg);el("stop",{offset:1,"stop-color":"#98c07a"},rg);
 el("clipPath",{id:pfx+"Clip"},defs).appendChild((()=>{const r=document.createElementNS(NS,"rect");[["x",0],["y",0],["width",2000],["height",888]].forEach(([k,v])=>r.setAttribute(k,v));return r})());
 const f=el("g",{"clip-path":`url(#${pfx}Clip)`});
 let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const inP=(p,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
 // 草地
 el("rect",{x:0,y:0,width:2000,height:888,fill:`url(#${pfx}Lawn)`},f);
 for(let i=0;i<340;i++){const x=rnd()*2000,y=250+rnd()*500;el("ellipse",{cx:x,cy:y,rx:10+rnd()*26,ry:3+rnd()*7,fill:rnd()<.5?"#a9cc88":"#8fb872",opacity:.32},f)}
 // 樹林(西北、北、東北)
 const W_FOREST=[[0,310],[130,275],[250,230],[350,185],[500,125],[700,70],[800,40],[940,0],[1180,0],[1150,70],[1070,140],[1000,200],[950,255],[935,300],[900,322],[760,288],[742,330],[700,330],[600,318],[500,330],[460,400],[430,440],[380,470],[320,500],[262,560],[240,640],[292,700],[292,760],[120,820],[0,800]];
 const N_FOREST=[[1180,0],[1420,0],[1400,90],[1300,150],[1200,190],[1130,215],[1070,235],[1000,262],[1010,215],[1070,140],[1150,70]];
 const NE_TREES=[[1860,0],[2000,0],[2000,300],[1930,330],[1880,260],[1870,160],[1850,60]];
 [W_FOREST,N_FOREST,NE_TREES].forEach(P=>{el("polygon",{points:pts(P),fill:"#4d7f52",stroke:"#4d7f52","stroke-width":10,"stroke-linejoin":"round"},f);
  for(let i=0;i<260;i++){const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]);const x=Math.min(...xs)+rnd()*(Math.max(...xs)-Math.min(...xs)),y=Math.min(...ys)+rnd()*(Math.max(...ys)-Math.min(...ys));if(!inP([x,y],P))continue;const l=rnd();el("circle",{cx:x,cy:y,r:14+rnd()*24,fill:l<.35?"#3f6f47":l<.7?"#5c8f5d":"#6f9f68",opacity:.8},f)}});
 // 北側雜草坡(東北角淺色草地)
 el("ellipse",{cx:1650,cy:70,rx:230,ry:90,fill:"#b9d08f",opacity:.7},f);
 // 北側道路(柏油,左上到上緣)
 el("polygon",{points:pts([[880,0],[700,35],[500,85],[350,135],[250,180],[130,225],[0,255],[0,310],[130,275],[250,230],[350,185],[500,125],[700,70],[800,40],[940,0]]),fill:"#3b3d42"},f);
 // 北側既有建物(左上)
 el("polygon",{points:pts([[0,0],[95,0],[100,30],[150,190],[60,155],[0,150]]),fill:"#6f7377"},f);
 el("polygon",{points:pts([[100,30],[205,20],[268,150],[150,190]]),fill:`url(#${pfx}Roof)`,stroke:"#9b968a","stroke-width":2},f);
 // 枯草坡
 el("polygon",{points:pts([[480,425],[498,362],[570,330],[650,330],[702,362],[692,412],[620,432],[540,446]]),fill:"#8a6a52",opacity:.8},f);
 // 步道
 const PATH="#efede4",EDGE="#cfcabb";
 const road=(P,w)=>{[[EDGE,w+5],[PATH,w]].forEach(c=>el("polyline",{points:pts(P),fill:"none",stroke:c[0],"stroke-width":c[1],"stroke-linecap":"round","stroke-linejoin":"round"},f))};
 // 舞台廣場(既有橢圓鋪面)
 el("ellipse",{cx:1240,cy:210,rx:112,ry:64,fill:"#b7c4bd",transform:"rotate(-8 1240 210)"},f);
 el("ellipse",{cx:1240,cy:210,rx:104,ry:57,fill:"#cbd6d0",transform:"rotate(-8 1240 210)"},f);
 road([[985,705],[988,610],[985,540],[978,470],[960,420],[945,360],[965,315],[990,280],[1030,245],[1090,232],[1160,222]],40);   // 入口 → 舞台
 road([[1320,203],[1400,196],[1500,185],[1600,172],[1700,150],[1800,115],[1880,80],[1960,15]],34);                              // 舞台 → 東北
 road([[962,448],[880,452],[800,462],[705,490],[620,512],[540,530],[480,556]],32);                                                // 往停車場
 road([[708,490],[740,560],[762,640]],38);
 road([[990,705],[1100,692],[1300,693],[1500,700],[1700,690],[1850,695],[2000,688]],34);                                           // 南側步道
 // 入口鋪面
 el("polygon",{points:pts([[893,660],[1008,640],[1040,700],[1160,704],[1160,772],[893,772]]),fill:"#cfcdc4",stroke:"#bdb9ad","stroke-width":2},f);
 // 生態池(含環池步道)
 el("polygon",{points:pts([[1715,330],[1730,270],[1790,225],[1870,208],[2000,214],[2000,476],[1900,478],[1810,452],[1760,412],[1724,372]]),fill:"#cbc8bb",stroke:"#bdb9ab","stroke-width":3,"stroke-linejoin":"round"},f);
 el("polygon",{points:pts([[1764,302],[1790,266],[1850,246],[1950,250],[2000,254],[2000,432],[1900,424],[1830,404],[1792,362]]),fill:`url(#${pfx}Pond)`,stroke:"#9fb59a","stroke-width":5,"stroke-linejoin":"round"},f);
 // 停車場(貴賓停車區)
 el("polygon",{points:pts([[380,600],[560,565],[740,600],[740,662],[510,692],[500,702],[380,742]]),fill:"#9ea1a6",stroke:"#85888d","stroke-width":2,"stroke-linejoin":"round"},f);
 el("polygon",{points:pts([[590,520],[690,508],[702,590],[600,592]]),fill:"#b9bcc0"},f);
 [[610,555],[640,552],[668,548]].forEach(p=>el("rect",{x:p[0]-9,y:p[1]-18,width:18,height:36,rx:5,fill:"#e9ebee",stroke:"#9a9da1","stroke-width":1},f));
 // 小房舍(停車場旁)、北側建物
 el("polygon",{points:pts([[360,522],[490,480],[497,547],[375,592]]),fill:"#c9a98a",stroke:"#9a7c60","stroke-width":2},f);
 el("polygon",{points:pts([[750,330],[925,325],[916,368],[758,392]]),fill:"#d9d6cc",stroke:"#aaa597","stroke-width":2},f);
 el("polygon",{points:pts([[762,298],[918,278],[925,330],[770,345]]),fill:`url(#${pfx}Bld)`,stroke:"#55595e","stroke-width":2},f);
 el("rect",{x:1822,y:5,width:32,height:34,rx:3,fill:"#5f9c6c"},f);el("rect",{x:1826,y:46,width:28,height:30,rx:3,fill:"#5f9c6c"},f);
 // 南側綠籬 + 樹
 el("polygon",{points:pts([[1100,742],[2000,730],[2000,772],[1100,776]]),fill:"#5a8c52",opacity:.9},f);
 [[1560,745,56],[1890,755,40],[1990,770,48],[1420,750,34]].forEach(c=>{el("circle",{cx:c[0],cy:c[1],r:c[2],fill:"#3f6f47",opacity:.88},f);el("circle",{cx:c[0]-8,cy:c[1]-6,r:c[2]*.62,fill:"#5c8f5d",opacity:.9},f)});
 // 道路(雲24 鄉道)
 el("rect",{x:0,y:772,width:2000,height:98,fill:`url(#${pfx}Road)`},f);
 el("line",{x1:0,y1:776,x2:2000,y2:776,stroke:"#fff",opacity:.8,"stroke-width":2},f);el("line",{x1:0,y1:866,x2:2000,y2:866,stroke:"#fff",opacity:.8,"stroke-width":2},f);
 el("line",{x1:0,y1:821,x2:2000,y2:821,stroke:"#f2d84a",opacity:.75,"stroke-width":2,"stroke-dasharray":"26 18"},f);
 el("rect",{x:0,y:870,width:2000,height:18,fill:"#7fae68"},f);
 // 停車場前圍籬
 el("line",{x1:262,y1:742,x2:812,y2:742,stroke:"#3f5a3a","stroke-width":5},f);
}
/*BASE-END*/
  function drawBase(svg) {
    venueBaseDraw(svg, "sm");
    text(svg, 420, 832, "雲24 鄉道", 26, "sm-halo"); text(svg, 1900, 345, "生態池", 20, "sm-halo");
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
    text(layer, t.x, t.y - (isD ? (Math.abs(Math.sin(t.rot * Math.PI / 180)) > .7 ? 90 : 50) : 60) - 22, t.name, 15, "sm-halo");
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
        el("rect", { x: s.x - 16.5, y: s.y - 12, width: 33, height: 24, rx: 3, fill: "#2a8a4d", stroke: "#17582e", "stroke-width": 1.2 }, null, gItems);
        text(gItems, s.x, s.y, s.no, 11, "sm-no");
        el("text", { x: s.x + 3.5, y: s.y - 16, "font-size": 10, "class": "sm-halo sm-fine", transform: "rotate(-90 " + (s.x + 3.5) + " " + (s.y - 16) + ")", "text-anchor": "start" }, s.name, gItems);
      });
      // 取餐、行政區
      (D.food || []).forEach(function (f) {
        el("rect", { x: f.x - 25, y: f.y - 9, width: 50, height: 18, rx: 4, fill: f.kind === "素" ? "#1f6b3d" : "#bf6fb7", stroke: "rgba(0,0,0,.45)", "stroke-width": 1.2 }, null, gItems);
        text(gItems, f.x, f.y - 18, f.name, 12, "sm-halo sm-fine");
      });
      (D.admin || []).forEach(function (a) {
        el("rect", { x: a.x - 11, y: a.y - 11, width: 22, height: 22, rx: 4, fill: a.key === "D" || a.key === "E" ? "#8b3a5e" : "#33383e", stroke: "rgba(0,0,0,.45)", "stroke-width": 1.2 }, null, gItems);
        el("text", { x: a.x, y: a.y + 5, "text-anchor": "middle", "font-size": 13, fill: "#fff", "font-weight": 700, style: "pointer-events:none" }, a.key === "med" ? "+" : a.key, gItems);
        if (a.l) text(gItems, a.x + a.l[0], a.y + a.l[1], a.name, 12, "sm-halo sm-fine", a.l[2]); else text(gItems, a.x + 18, a.y + (a.key === "med" ? 22 : 0), a.name, 12, "sm-halo sm-fine", a.key === "med" ? "middle" : "start");
      });
      // 地標
      (D.landmarks || []).forEach(function (m) {
        if (m.key === "stage") { var g2 = el("g", { transform: "rotate(" + (m.rot || 0) + " " + m.x + " " + m.y + ")" }, null, gItems); el("rect", { x: m.x - m.w / 2, y: m.y - m.h / 2, width: m.w, height: m.h, rx: 8, fill: "url(#smStage)", stroke: "#0b5f8f", "stroke-width": 1.8 }, null, g2); el("text", { x: m.x, y: m.y + 8, "text-anchor": "middle", "font-size": 24, fill: "#fff", "font-weight": 700 }, "舞台", g2); }
        else if (m.key === "exhA") { el("rect", { x: m.x - 7, y: m.y - 11, width: 14, height: 22, transform: "rotate(" + (m.rot || 0) + " " + m.x + " " + m.y + ")", rx: 1.5, fill: "#6a2fa3", stroke: "#fff", "stroke-width": 1.4 }, null, gItems); el("text", { x: m.x, y: m.y + 3.3, "text-anchor": "middle", "font-size": 9, fill: "#fff", "font-weight": 700 }, "A", gItems); }
        else if (m.key === "exhB") { el("circle", { cx: m.x, cy: m.y, r: 12, fill: "#6a2fa3", stroke: "#fff", "stroke-width": 1.4 }, null, gItems); el("text", { x: m.x, y: m.y + 3.6, "text-anchor": "middle", "font-size": 10, fill: "#fff", "font-weight": 700 }, "B", gItems); }
        else if (m.key === "gate") { el("path", { d: "M" + (m.x - 30) + " " + m.y + " A30 30 0 0 1 " + (m.x + 30) + " " + m.y, fill: "none", stroke: "#e0731e", "stroke-width": 8 }, null, gItems); text(gItems, m.x, m.y - 42, "入口", 15, "sm-halo"); }
        else if (m.key === "wc") { el("rect", { x: m.x - 15, y: m.y - 12, width: 30, height: 24, rx: 3, fill: "#5c6168", stroke: "#fff", "stroke-width": 1.2 }, null, gItems); el("text", { x: m.x, y: m.y + 3, "text-anchor": "middle", "font-size": 8.5, fill: "#fff", "font-weight": 700 }, "WC", gItems); }
        else if (m.key === "P") { el("rect", { x: m.x - 18, y: m.y - 18, width: 36, height: 36, rx: 6, fill: "#1f3b5c", stroke: "#fff", "stroke-width": 1.5 }, null, gItems); el("text", { x: m.x, y: m.y + 7, "text-anchor": "middle", "font-size": 18, fill: "#fff", "font-weight": 700 }, "P", gItems); }
        else if (m.key === "img") { el("rect", { x: m.x - 29.7, y: m.y - 17.7, width: 59.4, height: 35.4, transform: "rotate(" + (m.rot || 0) + " " + m.x + " " + m.y + ")", rx: 3, fill: "#fbd9b3", stroke: "#e0731e", "stroke-width": 2 }, null, gItems); text(gItems, m.x, m.y + 32, "入口意象 495×295 cm", 11, "sm-halo sm-fine"); }
        else if (m.key === "art") { el("rect", { x: m.x - 15, y: m.y - 15, width: 30, height: 30, rx: 4, fill: "#6aa37a", stroke: "#3f7a56", "stroke-width": 2 }, null, gItems); text(gItems, m.x + 22, m.y, "裝置藝術", 12, "sm-halo sm-fine", "start"); }
        else if (m.key === "cam") { el("rect", { x: m.x - 24, y: m.y - 5, width: 48, height: 10, transform: "rotate(" + (m.rot || 0) + " " + m.x + " " + m.y + ")", rx: 1.5, fill: "#1f7fd6", stroke: "#fff", "stroke-width": 1.2 }, null, gItems); }
      });
      (D.zones || []).forEach(function (z) { el("circle", { cx: z.x, cy: z.y, r: z.r, fill: "#ffd27a", opacity: .35, stroke: "#e0a63a", "stroke-width": 1.5, "stroke-dasharray": "5 4" }, null, gItems); });
      // 星芒帳
      (D.tents || []).forEach(function (t) { drawTent(gItems, t); });
      // 桌子
      (D.tables || []).forEach(function (t) {
        byId[t.id] = t; if (t.number) byNo[String(t.number).toUpperCase()] = t;
        if (t.x == null) return; // 位置未定的桌子(如 C 區):可用桌號查詢,但地圖上不畫
        var f = !!t.number, st = statusFn ? statusFn(t) : null, g2 = el("g", { "class": "sm-t", "data-id": t.id }, null, gItems);
        if (t.kind === "beach") {
          var ns = t.seats === 3 ? 3 : 4; for (var i = 0; i < ns; i++) { var a = i * 2 * Math.PI / ns + (ns === 4 ? Math.PI / 4 : -Math.PI / 2); el("circle", { cx: t.x + 8 * Math.cos(a), cy: t.y + 8 * Math.sin(a), r: 3, fill: "#f1f1ee", stroke: "#7b7f86", "stroke-width": .7 }, null, g2); }
          el("circle", { "class": "sm-top", cx: t.x, cy: t.y, r: 5.4, fill: st ? st.fill : (f ? "#eaf7ef" : "#fff"), stroke: st ? st.stroke : (f ? "#2f8f5b" : "#7f8793"), "stroke-width": 1.3, "stroke-dasharray": (f || st) ? "none" : "2 1.5" }, null, g2);
        } else {
          var gg = el("g", { transform: "translate(" + t.x + " " + t.y + ") rotate(" + t.rot + ") scale(" + TS + ")" }, null, g2);
          for (var k = -1; k <= 1; k++) { el("circle", { cx: k * .6, cy: -.62, r: .24, fill: "#8aa6cf", stroke: "#3d5a85", "stroke-width": .05 }, null, gg); el("circle", { cx: k * .6, cy: .62, r: .24, fill: "#8aa6cf", stroke: "#3d5a85", "stroke-width": .05 }, null, gg); }
          el("rect", { x: -.9, y: -.3, width: 1.8, height: .6, fill: st ? st.fill : (f ? "#eaf7ef" : "#fff"), stroke: st ? st.stroke : (f ? "#2f8f5b" : "#7f8793"), "stroke-width": 1.3, "vector-effect": "non-scaling-stroke", "stroke-dasharray": (f || st) ? "none" : "2 1.5" }, null, gg);
        }
        if (f) el("text", { x: t.x, y: t.y + (st && st.label ? -.2 : 1.1), "text-anchor": "middle", "font-size": 4.4, "class": "sm-no sm-nz" }, numberOf(t), g2);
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
