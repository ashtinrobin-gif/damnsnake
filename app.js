(()=>{
const $=s=>document.querySelector(s);
const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
async function api(p,o){const r=await fetch(p,{credentials:"same-origin",...o});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Request failed");return j}
const post=(p,b)=>api(p,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b||{})});
let me={user:null,access:false},cur=null,wantPlay=false,loaded=false,gs=null,linking=false;
const am=$("#am"),um=$("#um"),wm=$("#wm"),short=a=>a.slice(0,4)+"…"+a.slice(-4);
const b64=u8=>btoa(String.fromCharCode(...u8));

/* wallets: connect, disconnect and sign one message to prove ownership. Nothing here can send funds. */
const browse=b=>u=>b+encodeURIComponent(u)+"?ref="+encodeURIComponent(location.origin);
const WALLETS=[
 {n:"Phantom",get:()=>window.phantom&&window.phantom.solana||(window.solana&&window.solana.isPhantom?window.solana:null),url:"https://phantom.app/download",browse:browse("https://phantom.app/ul/browse/")},
 {n:"Solflare",get:()=>window.solflare&&window.solflare.isSolflare?window.solflare:null,url:"https://solflare.com",browse:browse("https://solflare.com/ul/v1/browse/")},
 {n:"Backpack",get:()=>window.backpack||null,url:"https://backpack.app",browse:browse("https://backpack.app/ul/v1/browse/")}];
const detected=()=>WALLETS.find(w=>w.get());
async function openIn(w){let u=location.origin+"/";if(me.user){try{u+="?h="+(await post("/api/handoff")).token}catch(e){}}location.href=w.browse(u)}
function openWallet(){list();if(!wm.open)wm.showModal()}
function list(){const wl=$("#wl"),werr=$("#werr");werr.textContent="";wl.innerHTML="";
 const lk=me.user&&me.user.wallet;
 if(lk){const n=document.createElement("p");n.className="note";n.style.marginTop="0";n.textContent="Linked to your account: "+short(lk);wl.appendChild(n)}
 if(cur){const c=document.createElement("div");c.innerHTML="<p class='note' style='margin:0'>Status: connected via "+cur.n+"</p><code></code>";c.querySelector("code").textContent=cur.addr;
  const r=document.createElement("div");r.className="row";
  if(me.user&&me.user.username&&lk!==cur.addr){const lb=document.createElement("button");lb.className="btn";lb.textContent="Verify and link";lb.onclick=linkWallet;r.appendChild(lb)}
  const dc=document.createElement("button");dc.className="btn hot";dc.textContent="Disconnect";dc.onclick=async()=>{try{await cur.p.disconnect()}catch(e){}cur=null;ui();list()};
  r.appendChild(dc);c.appendChild(r);wl.appendChild(c);return}
 if(mobile&&!detected()){const n=document.createElement("p");n.className="note";n.style.marginTop="0";n.textContent="Phone browsers can’t see wallet apps. Tap your wallet to reopen this site inside it, then connect there.";wl.appendChild(n)}
 for(const w of WALLETS){const p=w.get(),row=document.createElement("div");row.className="wrow";const l=document.createElement("div");l.innerHTML="<b></b><br><small></small>";l.querySelector("b").textContent=w.n;l.querySelector("small").textContent=p?"Detected":mobile?"Opens in the "+w.n+" app":"Not detected";row.appendChild(l);
  const b=document.createElement("button");b.className="btn";
  if(p){b.textContent="Connect";b.onclick=()=>connect(w,p)}
  else if(mobile){b.textContent="Open in "+w.n;b.onclick=()=>openIn(w)}
  else{b.className="btn alt";b.textContent="Get wallet";b.onclick=()=>window.open(w.url,"_blank","noopener")}
  row.appendChild(b);wl.appendChild(row)}}
async function connect(w,p){$("#werr").textContent="";try{const res=await p.connect();const pk=(res&&res.publicKey)||p.publicKey;if(!pk)throw new Error("no key");cur={n:w.n,p,addr:pk.toString()};
 if(p.on)p.on("disconnect",()=>{cur=null;ui();if(wm.open)list()});ui();
 if(me.user&&me.user.username&&me.user.wallet!==cur.addr)await linkWallet();else list()}catch(e){$("#werr").textContent="The connection request was declined or failed. Try again."}}
async function linkWallet(){if(linking||!cur||!me.user||!me.user.username)return;linking=true;const werr=$("#werr");werr.textContent="";if(!wm.open)wm.showModal();
 try{const n=await post("/api/wallet/nonce");const r=await cur.p.signMessage(new TextEncoder().encode(n.message),"utf8");
  me=await post("/api/wallet/link",{token:n.token,address:cur.addr,signature:b64(r.signature||r)});ui();wm.close();if(wantPlay)step()}
 catch(e){werr.textContent=e.message&&e.message.length<120?e.message:"Couldn’t verify your wallet. Try again."}finally{linking=false;if(wm.open)list()}}
$("#wbtn").onclick=openWallet;$("#wclose").onclick=()=>wm.close();
addEventListener("solana#initialized",()=>{if(wm.open&&!cur)list()});

/* account */
function ui(){const u=me.user,n=$("#nm"),lk=u&&u.wallet;$("#abtn").textContent=u?(u.username||"Pick name"):"Sign in";n.value=u&&u.username?u.username:"";n.placeholder=u?"Pick a username":"Sign in to pick a name";
 $("#wbtn").textContent=cur?short(cur.addr):lk?short(lk):"Connect wallet";$("#wst").textContent=lk?"Wallet linked":cur?"Wallet not linked":"No wallet";$("#wst").classList.toggle("on",!!lk)}
async function refresh(){try{me=await api("/api/me")}catch(e){me={user:null,access:false}}ui()}
function loadGoogle(){return gs||(gs=new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=ok;s.onerror=()=>{gs=null;no(new Error("Couldn’t load Google sign-in. Check your connection."))};document.head.appendChild(s)}))}
async function openAcct(){const e=$("#aerr");e.textContent="";const u=me.user;$("#ain").hidden=!!u;$("#aout").hidden=!u;if(!am.open)am.showModal();
 if(u){$("#awho").textContent=(u.username||"No username yet")+" · "+u.email;return}
 try{const c=await api("/api/config");await loadGoogle();google.accounts.id.initialize({client_id:c.googleClientId,callback:onCred});const g=$("#gbtn");g.innerHTML="";google.accounts.id.renderButton(g,{theme:"outline",size:"large",width:260,text:"continue_with"})}catch(x){e.textContent=x.message}}
async function onCred(r){try{me=await post("/api/auth/google",{credential:r.credential});ui();am.close();if(!me.user.username)openName();else if(wantPlay)step();else if(cur&&!me.user.wallet)linkWallet()}catch(e){$("#aerr").textContent=e.message}}
$("#alogout").onclick=async()=>{try{await post("/api/auth/logout")}catch(e){}me={user:null,access:false};ui();am.close()};
$("#aclose").onclick=()=>am.close();
function openName(){$("#uerr").textContent="";$("#ustat").textContent="";$("#uname").value="";if(!um.open)um.showModal()}
let chk=null;
$("#uname").addEventListener("input",()=>{clearTimeout(chk);const v=$("#uname").value.trim(),s=$("#ustat");s.textContent="";if(v.length<3)return;
 chk=setTimeout(async()=>{try{const r=await api("/api/username/check?name="+encodeURIComponent(v));s.textContent=r.ok?"Available":r.reason;s.style.color=r.ok?"var(--acc)":"var(--hot)"}catch(e){}},350)});
$("#uclaim").onclick=async()=>{$("#uerr").textContent="";try{me=await post("/api/username",{name:$("#uname").value.trim()});ui();um.close();if(wantPlay)step();else if(cur)linkWallet()}catch(e){$("#uerr").textContent=e.message}};
$("#uclose").onclick=()=>um.close();
$("#abtn").onclick=()=>{wantPlay=false;if(me.user&&!me.user.username)openName();else openAcct()};

/* play: free, but you need an account, a username and a verified wallet */
function loadGame(){return new Promise((ok,no)=>{if(loaded)return ok();const s=document.createElement("script");s.src="/api/game.js";s.onload=()=>{loaded=true;ok()};s.onerror=()=>no(new Error("denied"));document.body.appendChild(s)})}
async function start(){wantPlay=true;await refresh();step()}
async function step(){if(!me.user)return openAcct();if(!me.user.username)return openName();
 if(!me.access){if(cur)return linkWallet();return openWallet()}
 wantPlay=false;try{await loadGame();window.DS.play()}catch(e){await refresh();openWallet()}}
$("#play").onclick=start;$("#again").onclick=start;

/* arriving from a wallet app's browser: finish the one-time sign-in handoff */
(async()=>{const h=new URLSearchParams(location.search).get("h");if(h)history.replaceState(null,"",location.pathname);
 if(h){try{await post("/api/handoff/claim",{token:h})}catch(e){}}
 await refresh();
 if(h&&me.user&&me.user.username&&!me.access){wantPlay=true;openWallet()}})();
})();
