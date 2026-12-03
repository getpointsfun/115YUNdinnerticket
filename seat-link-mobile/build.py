# 由 seat-link/index.html 產生手機版 seat-link-mobile/index.html(桌機版不動)
import re,sys
src=open('seat-link/index.html',encoding='utf-8').read()
s=src
s=s.replace('<meta name="viewport" content="width=device-width,initial-scale=1">','<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',1)
s=s.replace('<title>西螺森活武樹園區 座位排位(連動試算表)</title>','<title>座位排位(手機版・連動試算表)</title>',1)
css=r'''
/* ===== 手機版(只有地圖;點桌子從底部彈出面板) ===== */
html,body{overscroll-behavior:none;-webkit-text-size-adjust:100%}
body{font-size:16px;padding-bottom:env(safe-area-inset-bottom)}
main{padding:6px 8px 10px}
h1,.sub,.note,.more,.hint,.legend,.tools label,#tgFull,#tgEdit,#edBar,#fsBar,#fsInfo,#tgLit,#panel,#tbrief,#info,#chips,.mapcard>div:last-child{display:none!important}
.layout{display:block}
.mapcard{padding:6px;border-radius:12px}
.tools{margin:0 0 6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.tools::-webkit-scrollbar{display:none}
.tools button{min-height:42px;min-width:46px;font-size:16px;flex:none;white-space:nowrap}
#mstat{font-size:12px;color:var(--mut);flex:none;white-space:nowrap}
.chips{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px;scrollbar-width:none;margin:0 0 6px}.chips::-webkit-scrollbar{display:none}
.chips button{white-space:nowrap;min-height:38px;font-size:14px;flex:none}
#cbar{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 6px;align-items:center}#cbar::-webkit-scrollbar{display:none}
#cbar span{font-size:12px;color:var(--mut);flex:none}#cbar button{flex:none;min-height:34px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-size:13px;padding:0 9px;font-family:inherit}
#mapwrap{height:calc(100vh - 215px);height:calc(100dvh - 215px);min-height:300px;max-height:none}
#sheet{position:fixed;left:0;right:0;bottom:0;z-index:80;height:58vh;height:58dvh;background:var(--card);border-radius:16px 16px 0 0;border-top:2px solid var(--acc);box-shadow:0 -6px 22px rgba(0,0,0,.28);display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom)}
#sheet[hidden]{display:none}
#sheet .hd{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px 6px}
#sheet .hd b{font-size:20px}#sheet .hd .sm2{font-size:13px;color:var(--mut)}
#sheet .hd button{border:0;background:none;font-size:22px;min-height:40px;min-width:40px;color:var(--mut)}
#sheet .bd{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 14px 8px}
#sheet .here .r{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line);font-size:15px}
#sheet .here button{min-height:40px;padding:4px 14px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-family:inherit}
#sheet .sec{font-size:13px;color:var(--mut);margin:10px 0 4px}
#sheet input[type=search]{width:100%;min-height:46px;font-size:16px;border:1px solid var(--line);border-radius:10px;padding:0 12px;background:var(--bg);color:var(--fg);margin:2px 0 6px}
#sheet .fl{display:flex;gap:10px;align-items:center;font-size:13px;margin:0 0 4px}
#sheet .sqr{display:block;width:100%;text-align:left;margin:5px 0;padding:11px 13px;border-radius:10px;font-size:15px;line-height:1.35;min-height:50px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-family:inherit}
#sheet .sqr.sel{outline:2px solid var(--acc);background:var(--chip)}
#sheet .cf{border-top:1px solid var(--line);padding:8px 14px;background:var(--card)}
#sheet .cf .t{font-size:15px;font-weight:700;margin-bottom:6px}#sheet .cf .w{font-size:13px;color:var(--warn);margin-bottom:6px}
#sheet .cf .r{display:flex;gap:8px}#sheet .cf button{flex:1;min-height:48px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-size:16px;font-family:inherit}
#sheet .cf button.go2{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:700;flex:2}
#sheet .cf button.warn2{background:var(--warn);border-color:var(--warn);color:#fff;font-weight:700;flex:2}
#mtoast{position:fixed;left:10px;right:10px;top:calc(8px + env(safe-area-inset-top));z-index:90;background:#1f2a21;color:#fff;border-radius:10px;padding:10px 14px;font-size:14px;box-shadow:0 4px 16px rgba(0,0,0,.3)}
#mtoast.warn{background:#9a3d12}
#mtoast[hidden]{display:none}
'''
s=s.replace('</style>',css+'</style>',1)
# 地圖下方加「選到的桌」摘要
s=s.replace('<div class="hint">滾輪或雙指縮放','<div id="tbrief"></div>\n  <div class="hint">滾輪或雙指縮放',1)
js=r'''
/* ===== 手機版:只有地圖。點桌子 → 底部面板(這桌有誰、選一位排入) ===== */
(function(){
 const $$=id=>document.getElementById(id);
 const sh=document.createElement("div");sh.id="sheet";sh.hidden=true;
 const tt=document.createElement("div");tt.id="mtoast";tt.hidden=true;
 document.body.append(sh,tt);
 // 工具列:狀態 + 重新讀取
 const tools=document.querySelector(".tools");
 const st=document.createElement("span");st.id="mstat";st.textContent="讀取名單中…";
 const rl=document.createElement("button");rl.textContent="↻ 重新讀取";rl.onclick=()=>{if(!LINK.busy)loadLink()};
 tools.append(rl,st);
 // 地圖上沒有位置的桌 C01–C20
 const cb=document.createElement("div");cb.id="cbar";const cl=document.createElement("span");cl.textContent="其他桌:";cb.append(cl);
 for(let n=1;n<=EXTRA_N;n++){const k="C"+String(n).padStart(2,"0"),b=document.createElement("button");b.textContent=k;b.dataset.k=k;b.onclick=()=>openSheet(k);cb.append(b)}
 // 快速跳轉:全區、沙灘桌(一個按鈕)、星芒帳 1–7(各一個)、其他設施
 const zb=document.createElement("div");zb.id="zbar";zb.className="chips";
 function zBtn(label,fn){const b=document.createElement("button");b.textContent=label;b.onclick=()=>{fn();[...zb.children].forEach(x=>x.classList.remove("on"));b.classList.add("on")};zb.append(b);return b}
 function fitBox(pts,pad,minW){const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),r=ratio();
  const w=Math.max(minW,(x1-x0)*pad,((y1-y0)*pad)/r);focusOn((x0+x1)/2,(y0+y1)/2,w)}
 zBtn("全區",()=>fit());
 zBtn("沙灘桌",()=>{const pts=beachTables().filter(t=>t.x!=null);if(pts.length)fitBox(pts,1.35,300)});
 CFG.tents.forEach((t,i)=>zBtn("星芒帳 "+(i+1),()=>focusOn(t.x,t.y,250)));
 [["入口與報到",[1030,640,560]],["取餐區",[1400,450,1300]],["市集",[1450,800,900]]].forEach(([n,v])=>zBtn(n,()=>focusOn(v[0],v[1],v[2])));
 document.getElementById("mapwrap").addEventListener("pointerdown",()=>{[...zb.children].forEach(x=>x.classList.remove("on"))});
 document.getElementById("chips").after(zb);zb.after(cb);
 let tab="",q="",showAll=false,selP=null,tmr=0,lastMsg="",lastWarn="";
 function toast(t,warn){if(!t)return;tt.textContent=t;tt.className=warn?"warn":"";tt.hidden=false;clearTimeout(tmr);tmr=setTimeout(()=>{tt.hidden=true},warn?6000:2600)}
 function tInfo(k){const u=LINK.cnt[k]||0,c=LINK.seats[k];return c===undefined?`${k}(不在桌位表)`:`${u}/${c} 席${u>c?"(超過)":""}`}
 function E(tag,cls,txt,p){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;if(p)p.appendChild(e);return e}
 function openSheet(no){
  if(!LINK.loaded){toast(LINK.busy?"名單還在讀取,請稍等":"還沒讀到名單,請按「↻ 重新讀取」",true);return}
  tab=no;selP=null;q="";LINK.pend=null;LINK.force=null;LINK.warn="";
  const t=allTables().find(x=>tkey(CFG.tableNo[x.id])===no);
  if(t&&t.x!=null){HL=t.id;renderMap(true);const r=ratio();vb.x=t.x-vb.w/2;vb.y=t.y-vb.h*0.18;applyVB()}
  renderSheet(true);
 }
 function closeSheet(){tab="";selP=null;LINK.pend=null;LINK.force=null;sh.hidden=true;HL=null;renderMap(true)}
 function renderSheet(full){
  if(!tab){sh.hidden=true;return}
  sh.hidden=false;
  const keepQ=sh.querySelector("input[type=search]"),hadFocus=keepQ&&document.activeElement===keepQ;
  sh.innerHTML="";
  const hd=E("div","hd","",sh),l=E("div","","",hd);E("b","",tab,l);E("div","sm2",tInfo(tab),l);
  const x=E("button","","✕",hd);x.onclick=closeSheet;
  const bd=E("div","bd","",sh);
  const here=LINK.people.filter(p=>p.table===tab);
  const hb=E("div","here","",bd);
  if(!here.length)E("div","sec","這桌還沒有人",hb);
  else{E("div","sec","這桌已排",hb);here.forEach(p=>{const r=E("div","r","",hb);E("span","",`${p.name||p.code}・${p.cat} ×${p.size}`,r);const m=E("button","","移出",r);m.disabled=LINK.busy;m.onclick=()=>{LINK.pend=p;linkAssign("")}})}
  E("div","sec","選一位排入這桌",bd);
  const qi=E("input","","",bd);qi.type="search";qi.placeholder="搜尋姓名、單位或代號";qi.value=q;qi.oninput=()=>{q=qi.value;renderList(lb)};
  const fl=E("label","fl","",bd);const ck=E("input","","",fl);ck.type="checkbox";ck.checked=showAll;ck.onchange=()=>{showAll=ck.checked;renderList(lb)};E("span","","也顯示已排在別桌的人",fl);
  const lb=E("div","","",bd);renderList(lb);
  const cf=E("div","cf","",sh);
  if(LINK.force){E("div","w",LINK.warn||"會超過座位數",cf);const r=E("div","r","",cf);const c=E("button","","取消",r);c.onclick=()=>{LINK.force=null;LINK.warn="";renderSheet()};const y=E("button","warn2","仍要排入 "+LINK.force.to,r);y.onclick=()=>linkAssign(LINK.force.to,true)}
  else if(selP){E("div","t",`排入 ${selP.name||selP.code}(×${selP.size}${selP.est?"?":""}) → ${tab}`,cf);if(selP.table)E("div","w",`目前在 ${selP.table},會改到 ${tab}`,cf);const r=E("div","r","",cf);const c=E("button","","取消",r);c.onclick=()=>{selP=null;LINK.pend=null;renderSheet()};const g=E("button","go2","確定排入",r);g.disabled=LINK.busy;g.onclick=()=>{LINK.pend=selP;linkAssign(tab)}}
  else cf.hidden=true;
  if(hadFocus){const n=sh.querySelector("input[type=search]");if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length)}}
 }
 function renderList(box){
  box.innerHTML="";const qq=q.trim().toLowerCase();let n=0,tot=0;
  LINK.people.forEach(p=>{
   if(p.table===tab)return;if(!showAll&&p.table)return;if(p.size<=0)return;
   if(qq&&!(p.name+" "+p.org+" "+p.code+" "+p.cat).toLowerCase().includes(qq))return;
   tot++;if(n>=60)return;n++;
   const b=E("button","sqr"+(selP===p?" sel":""),"",box);
   b.textContent=`${p.name||p.code}${p.org?"・"+p.org:""}・${p.cat}  ×${p.size}${p.est?"?":""}  ${p.table?"→ "+p.table:"(未排)"}`;
   b.onclick=()=>{selP=selP===p?null:p;LINK.pend=null;renderSheet()}});
  if(tot>n)E("div","sec",`只顯示前 ${n} 位,共 ${tot} 位,請用搜尋縮小範圍`,box);
  if(!tot)E("div","sec",q?"沒有符合的人":"沒有未排的人了 🎉",box);
 }
 function sync(){
  const un=LINK.loaded?LINK.people.filter(x=>!x.table&&x.size>0):[];
  st.textContent=LINK.busy&&!LINK.loaded?"讀取名單中…":(LINK.loaded?`未排 ${un.length} 組 / ${un.reduce((a,b)=>a+b.size,0)} 人`:(LINK.warn?"讀取失敗":"尚未讀取"));
  if(LINK.msg!==lastMsg){lastMsg=LINK.msg;if(/→|本來就在/.test(LINK.msg||""))toast("✔ "+LINK.msg)}
  if(LINK.warn!==lastWarn){lastWarn=LINK.warn;if(LINK.warn&&!LINK.force)toast(LINK.warn,true)}
  if(selP&&!LINK.people.includes(selP))selP=null;
  if(tab){if(!LINK.pend&&selP&&selP.table===tab&&/→/.test(LINK.msg||""))selP=null;renderSheet()}
 }
 const _rp=renderPanel;renderPanel=function(){_rp.apply(this,arguments);sync()};
 const _st=selectTable;
 selectTable=function(id,zoom){const n=tkey(CFG.tableNo[id]);if(n){openSheet(n);return}_st(id,zoom)};
 // 一開始放大到用餐區(舞台前沙灘桌+星芒帳),直立手機才不會上下留白;「全區」可看整張圖
 requestAnimationFrame(()=>{const r=ratio(),w=640;vb={x:1100-w/2,y:530-w*r/2,w:w,h:w*r};applyVB()});
 setTimeout(()=>{if(!LINK.on)document.getElementById("linkBtn").click()},300);
})();
'''
idx=s.rindex('</script>')
s=s[:idx]+js+s[idx:]
open('seat-link-mobile/index.html','w',encoding='utf-8').write(s)
print(len(s))
