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
 el("rect",{x:1135,y:352,width:30,height:30,rx:3,fill:"#6aa37a",stroke:"#4d8060","stroke-width":2},f);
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
