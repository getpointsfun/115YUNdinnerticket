# 由 seat-link-mobile/index.html 產生 apps-script-patch/seatm.html(Apps Script 版手機排位頁,不需要 Claude / 連接器)
s=open('seat-link-mobile/index.html',encoding='utf-8').read()
def rep(a,b):
    global s
    assert a in s,a[:60]
    s=s.replace(a,b,1)
rep('<title>座位排位(手機版・連動試算表)</title>','<title>座位排位(手機)</title>')
data=r'''
/* ===== Apps Script 版資料層:取代連接器,改呼叫 smApi(排位密碼) ===== */
let SMPIN="";try{SMPIN=localStorage.getItem("smpin")||""}catch(e){}
let SMWHO="";try{SMWHO=localStorage.getItem("smwho")||""}catch(e){}
function smCall(action,arg){return new Promise((res,rej)=>{if(!(window.google&&google.script&&google.script.run))return rej(new Error("請用報到系統的網址(?page=seatm)開啟這個頁面"));
 google.script.run.withSuccessHandler(res).withFailureHandler(e=>rej(e)).smApi(SMPIN,action,arg||{})})}
function smAuthFail(r){if(r&&r.auth===false){SMPIN="";try{localStorage.removeItem("smpin")}catch(e){}showPin(r.error);return true}return false}
async function loadLink(){
 if(LINK.busy)return;LINK.busy=true;LINK.msg="讀取試算表中…";LINK.warn="";renderPanel();
 try{
  const r=await smCall("data");if(smAuthFail(r)){LINK.busy=false;return}
  if(!r.ok)throw new Error(r.error||"讀取失敗");
  LINK.seats={};(r.tables||[]).forEach(t=>{const k=tkey(t.k);if(k)LINK.seats[k]=parseInt(t.seats,10)||0});
  if(!Object.keys(LINK.seats).length)throw new Error("讀不到「桌位」分頁(請先在試算表選單建立「桌位」分頁)");
  LINK.people=(r.people||[]).map(p=>Object.assign({},p,{table:tkey(p.table)}));LINK.loaded=true;recount();LINK.pend=null;LINK.force=null;
  LINK.msg=`已讀取:貴賓 ${LINK.people.filter(p=>p.kind==="貴賓").length} 組、民眾 ${LINK.people.filter(p=>p.kind==="民眾").length} 位`;
 }catch(e){LINK.warn="讀取失敗:"+(e&&e.message||e);LINK.loaded=false}
 LINK.busy=false;renderMap(true);renderPanel()}
async function linkAssign(to,force){
 const p=LINK.pend;if(!p||LINK.busy)return;to=tkey(to);
 if(to&&!(to in LINK.seats)){LINK.warn="沒有這個桌次:"+to;renderPanel();return}
 if(to===p.table){LINK.msg=p.name+" 本來就在這桌";LINK.pend=null;renderPanel();return}
 if(to&&!force){const used=LINK.cnt[to]||0,cap=LINK.seats[to];if(used+p.size>cap){LINK.force={to};LINK.warn=`${to} 桌 ${cap} 席,已有 ${used} 人,再加 ${p.size} 人會超過 ${used+p.size-cap} 席。`;renderPanel();return}}
 LINK.busy=true;LINK.force=null;LINK.warn="";renderPanel();
 try{
  const r=await smCall("assign",{code:p.code,src:p.src,row:p.row,table:to,from:p.table,force:!!force,who:SMWHO||"手機"});
  if(smAuthFail(r)){LINK.busy=false;return}
  if(r.conflict){const w=r.error;LINK.busy=false;LINK.pend=null;await loadLink();LINK.warn=w;renderPanel();return}
  if(r.full){LINK.force={to};LINK.warn=r.error;LINK.busy=false;renderPanel();return}
  if(!r.ok)throw new Error(r.error||"寫入失敗");
  p.table=to;recount();LINK.msg=`${p.name}(×${p.size})→ ${to||"移出座位"}`;LINK.pend=null;
 }catch(e){LINK.warn="寫入失敗:"+(e&&e.message||e)}
 LINK.busy=false;renderMap(true);renderPanel()}
function showPin(msg){
 let b=document.getElementById("pinBox");if(!b){b=document.createElement("div");b.id="pinBox";document.body.appendChild(b)}
 b.innerHTML="";const c=document.createElement("div");c.className="pc";b.appendChild(c);
 const h=document.createElement("b");h.textContent="座位排位";c.appendChild(h);
 const m=document.createElement("div");m.className="pm";m.textContent=msg||"請輸入排位密碼";c.appendChild(m);
 const pi=document.createElement("input");pi.type="password";pi.placeholder="排位密碼";pi.autocomplete="current-password";c.appendChild(pi);
 const wi=document.createElement("input");wi.type="text";wi.placeholder="你的稱呼(紀錄用,選填)";wi.value=SMWHO;c.appendChild(wi);
 const go=document.createElement("button");go.textContent="進入";c.appendChild(go);
 const doGo=()=>{SMPIN=pi.value.trim();SMWHO=wi.value.trim();if(!SMPIN)return;try{localStorage.setItem("smpin",SMPIN);localStorage.setItem("smwho",SMWHO)}catch(e){}b.remove();loadLink()};
 go.onclick=doGo;pi.onkeydown=e=>{if(e.key==="Enter")doGo()};setTimeout(()=>pi.focus(),50)}
function smBoot(){LINK.on=true;renderMap(true);renderPanel();loadLink()}   // 先直接讀;伺服器要密碼才會跳出輸入框
'''
marker='/* ===== 手機版:只有地圖。點桌子'
assert marker in s
s=s.replace(marker,data+marker,1)
rep(' setTimeout(()=>{if(!LINK.on)document.getElementById("linkBtn").click()},300);',' setTimeout(smBoot,200);')
css='''
#pinBox{position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px}
#pinBox .pc{background:var(--card);color:var(--fg);border-radius:16px;padding:20px;width:min(360px,100%);display:grid;gap:10px}
#pinBox .pc b{font-size:20px}#pinBox .pm{font-size:14px;color:var(--mut)}
#pinBox input{min-height:48px;font-size:17px;border:1px solid var(--line);border-radius:10px;padding:0 12px;background:var(--bg);color:var(--fg)}
#pinBox button{min-height:50px;border-radius:10px;border:0;background:var(--acc);color:#fff;font-size:17px;font-weight:700}
'''
rep('</style>',css+'</style>')
open('apps-script-patch/seatm.html','w',encoding='utf-8').write(s)
print(len(s.encode('utf-8')))
