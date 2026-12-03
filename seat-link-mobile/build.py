# 由 seat-link/index.html 產生手機版 seat-link-mobile/index.html(桌機版不動)
import re,sys
src=open('seat-link/index.html',encoding='utf-8').read()
s=src
s=s.replace('<meta name="viewport" content="width=device-width,initial-scale=1">','<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',1)
s=s.replace('<title>西螺森活武樹園區 座位排位(連動試算表)</title>','<title>座位排位(手機版・連動試算表)</title>',1)
css=r'''
/* ===== 手機版 ===== */
:root{--navH:58px}
html,body{overscroll-behavior:none;-webkit-text-size-adjust:100%}
body{font-size:16px;padding-bottom:calc(var(--navH) + env(safe-area-inset-bottom))}
main{padding:8px 10px 24px}
h1{font-size:18px;margin:2px 0 0}
.sub,.note,.more,.hint,.legend,.tools label,#tgFull,#tgEdit,#edBar,#fsBar,#fsInfo,#tgLit{display:none!important}
.layout{display:block}
.mapcard{padding:6px;border-radius:12px;margin-top:6px}
.tools{margin:0 0 6px}.tools button{min-height:42px;min-width:46px;font-size:16px}
.chips{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button{white-space:nowrap;min-height:40px;font-size:14px;flex:none}
#mapwrap{height:calc(100vh - 205px);height:calc(100dvh - 205px);min-height:260px;max-height:none}
body[data-tab=map] h1{display:none}
body[data-tab=map] main{padding-top:4px}
body.haspend #mapwrap{height:calc(100vh - 335px);height:calc(100dvh - 335px)}
body[data-tab=list] .mapcard{position:absolute;left:-300vw;top:0;width:calc(100vw - 20px);visibility:hidden;pointer-events:none}
body[data-tab=map] .panel{display:none}
.panel{position:static;max-height:none;border-radius:12px;padding:10px;margin-top:6px}
.panel button,.panel select,.panel input{min-height:44px;font-size:16px}
.panel .btnrow button{flex:1}
.panel select{max-width:100%}
.tools2 .g{flex-wrap:nowrap}.tools2 .g select{flex:1;min-width:0}
.sqr{display:block;width:100%;text-align:left;margin:6px 0;padding:11px 13px;border-radius:10px;font-size:15px;line-height:1.4;min-height:50px;border:1px solid var(--line);background:var(--card);color:var(--fg)}
.sqr:active{background:var(--chip)}
#seatForm .note{display:none}
.btnrow:has(#linkBtn),.btnrow:has(#recAll),#recSt,#seatSum{display:none!important}
#info{font-size:13px}
#tbrief{margin-top:8px;font-size:14px}#tbrief .r{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)}#tbrief button{min-height:40px;padding:4px 12px}
#mnav{position:fixed;left:0;right:0;bottom:0;z-index:70;display:flex;background:var(--card);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
#mnav button{flex:1;min-height:var(--navH);border:0;border-top:3px solid transparent;background:none;font-size:16px;color:var(--mut);font-family:inherit}
#mnav button.on{color:var(--acc);font-weight:700;border-top-color:var(--acc)}
#pendBar{position:fixed;left:0;right:0;bottom:calc(var(--navH) + env(safe-area-inset-bottom));z-index:69;background:var(--card);border-top:2px solid var(--acc);padding:8px 10px;box-shadow:0 -4px 14px rgba(0,0,0,.18)}
#pendBar[hidden]{display:none}
#pendBar .t{font-size:15px;font-weight:700;display:flex;justify-content:space-between;gap:8px}
#pendBar .t button{border:0;background:none;font-size:15px;color:var(--warn);min-height:32px;padding:0 4px}
#pendBar .r{display:flex;gap:6px;margin:6px 0 4px}
#pendBar input{flex:1;min-width:0;min-height:46px;font-size:18px;border:1px solid var(--line);border-radius:10px;padding:0 10px;background:var(--bg);color:var(--fg);text-transform:uppercase}
#pendBar .r button{min-height:46px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-size:15px;padding:0 14px;font-family:inherit}
#pendBar .r button.go2{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:700}
#pendBar .cs{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:2px;scrollbar-width:none}#pendBar .cs::-webkit-scrollbar{display:none}
#pendBar .cs button{flex:none;min-height:36px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-size:13px;padding:0 9px;font-family:inherit}
#pendBar .hn{font-size:12px;color:var(--mut)}
#mtoast{position:fixed;left:10px;right:10px;top:calc(8px + env(safe-area-inset-top));z-index:90;background:#1f2a21;color:#fff;border-radius:10px;padding:10px 14px;font-size:14px;box-shadow:0 4px 16px rgba(0,0,0,.3)}
#mtoast.warn{background:#9a3d12}
#mtoast[hidden]{display:none}
'''
s=s.replace('</style>',css+'</style>',1)
# 地圖下方加「選到的桌」摘要
s=s.replace('<div class="hint">滾輪或雙指縮放','<div id="tbrief"></div>\n  <div class="hint">滾輪或雙指縮放',1)
js=r'''
/* ===== 手機版:分頁(名單/地圖)、底部「已選的人」排入列、提示 ===== */
(function(){
 const nav=document.createElement("nav");nav.id="mnav";nav.innerHTML='<button data-t="map">🗺 地圖</button><button data-t="list" id="navList">📋 名單</button>';
 const pb=document.createElement("div");pb.id="pendBar";pb.hidden=true;
 const tt=document.createElement("div");tt.id="mtoast";tt.hidden=true;
 document.body.append(pb,nav,tt);
 let tab="map",target="",lastPend=null,barFor=null,lastMsg="",lastWarn="",tmr=0,inp=null;
 function setTab(t){tab=t;document.body.dataset.tab=t;nav.querySelectorAll("button").forEach(b=>b.classList.toggle("on",b.dataset.t===t));if(t==="map")requestAnimationFrame(()=>{applyVB()});else window.scrollTo(0,0)}
 nav.onclick=e=>{const b=e.target.closest("button");if(b)setTab(b.dataset.t)};
 function toast(t,warn){if(!t)return;tt.textContent=t;tt.className=warn?"warn":"";tt.hidden=false;clearTimeout(tmr);tmr=setTimeout(()=>{tt.hidden=true},warn?6000:2600)}
 function tableInfo(k){const used=LINK.cnt[k]||0,cap=LINK.seats[k];return cap===undefined?`${k}(不在桌位表)`:`${k}:已 ${used}/${cap} 席`}
 function buildBar(p){
  pb.innerHTML="";barFor=p;
  const t=document.createElement("div");t.className="t";const nm=document.createElement("span");nm.textContent=`${p.name||p.code}(×${p.size})`+(p.table?`・現在 ${p.table}`:"");
  const x=document.createElement("button");x.textContent="✕ 取消";x.onclick=()=>{LINK.pend=null;renderPanel()};t.append(nm,x);
  const r=document.createElement("div");r.className="r";inp=document.createElement("input");inp.placeholder="輸入桌號,如 A1-1";inp.autocomplete="off";inp.autocapitalize="characters";inp.setAttribute("enterkeyhint","go");
  const go=document.createElement("button");go.className="go2";go.textContent="排入";go.id="pbGo";
  const doGo=()=>{const v=inp.value.trim();if(v)linkAssign(v)};go.onclick=doGo;inp.onkeydown=e=>{if(e.key==="Enter")doGo()};
  inp.oninput=()=>{hn.textContent=inp.value.trim()?tableInfo(tkey(inp.value)):hintTxt};
  r.append(inp,go);
  if(p.table){const mv=document.createElement("button");mv.textContent="移出";mv.id="pbMv";mv.onclick=()=>linkAssign("");r.append(mv)}
  const hn=document.createElement("div");hn.className="hn";const hintTxt="點地圖上的桌子會帶入桌號,確認後按「排入」";hn.textContent=hintTxt;hn.id="pbHint";
  const cs=document.createElement("div");cs.className="cs";
  for(let n=1;n<=EXTRA_N;n++){const k="C"+String(n).padStart(2,"0"),b=document.createElement("button");b.textContent=`${k} ${LINK.cnt[k]||0}/${LINK.seats[k]||4}`;b.onclick=()=>{inp.value=k;hn.textContent=tableInfo(k)};cs.append(b)}
  pb.append(t,r,hn,cs);
  if(target){inp.value=target;hn.textContent=tableInfo(target);target=""}
 }
 function brief(){
  const box=document.getElementById("tbrief");if(!box)return;box.innerHTML="";
  if(!(LINK.on&&LINK.loaded)||LINK.pend||!SELT)return;
  const tb=tableById(SELT),no=tb&&tkey(CFG.tableNo[tb.id]);if(!no)return;
  const b=document.createElement("b");b.textContent=tableInfo(no);box.append(b);
  const add=document.createElement("button");add.textContent="＋ 排入一位來賓";add.style.cssText="margin:6px 0;min-height:44px;width:100%;border-radius:10px;border:1px solid var(--acc);background:var(--acc);color:#fff;font-size:15px";add.onclick=()=>{target=no;setTab("list");toast("選一位要排入 "+no+" 的來賓")};box.append(add);
  const here=LINK.people.filter(p=>p.table===no);
  if(!here.length){const e=document.createElement("div");e.className="sum";e.textContent="這桌還沒有人。";box.append(e)}
  here.forEach(p=>{const r=document.createElement("div");r.className="r";const s=document.createElement("span");s.textContent=`${p.name||p.code}・${p.cat} ×${p.size}`;const m=document.createElement("button");m.textContent="移出";m.disabled=LINK.busy;m.onclick=()=>{LINK.pend=p;linkAssign("")};r.append(s,m);box.append(r)});
 }
 function sync(){
  const p=LINK.on&&LINK.pend?LINK.pend:null;
  document.body.classList.toggle("haspend",!!p);pb.hidden=!p;
  if(p){if(barFor!==p)buildBar(p);const g=document.getElementById("pbGo");if(g)g.disabled=LINK.busy;const m=document.getElementById("pbMv");if(m)m.disabled=LINK.busy}
  else barFor=null;
  if(p&&!lastPend)setTab("map");else if(!p&&lastPend)setTab("map");
  lastPend=p;
  if(LINK.msg!==lastMsg){lastMsg=LINK.msg;if(/→|本來就在/.test(LINK.msg||""))toast("✔ "+LINK.msg)}
  if(LINK.warn!==lastWarn){lastWarn=LINK.warn;if(LINK.warn)toast(LINK.warn,true)}
  const nl=document.getElementById("navList");if(nl){const un=LINK.loaded?LINK.people.filter(x=>!x.table&&x.size>0).length:0;nl.textContent=LINK.loaded?`📋 名單(未排 ${un})`:"📋 名單"}
  brief();
 }
 const _rp=renderPanel;renderPanel=function(){_rp.apply(this,arguments);sync()};
 // 有選人時,點地圖上的桌子 = 把桌號帶入底部輸入框(再按「排入」才寫入,避免手指誤觸)
 const _st=selectTable;
 selectTable=function(id,zoom){
  if(LINK.on&&LINK.pend){const n=CFG.tableNo[id];if(n&&inp){inp.value=tkey(n);const h=document.getElementById("pbHint");if(h)h.textContent=tableInfo(tkey(n));HL=id;renderMap(true);return}}
  _st(id,zoom);
 };
 setTab("map");sync();
 // 一開始放大到用餐區(舞台前沙灘桌+星芒帳),直立手機才不會上下留白;「全區」按鈕可看整張圖
 requestAnimationFrame(()=>{const r=ratio(),w=640;vb={x:1100-w/2,y:530-w*r/2,w:w,h:w*r};applyVB()});
 // 手機版直接進入連動模式(第一次會請你同意使用 Google Sheets)
 setTimeout(()=>{if(!LINK.on)document.getElementById("linkBtn").click()},300);
})();
'''
idx=s.rindex('</script>')
s=s[:idx]+js+s[idx:]
open('seat-link-mobile/index.html','w',encoding='utf-8').write(s)
print(len(s))
