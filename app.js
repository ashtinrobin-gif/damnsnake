(()=>{
const $=s=>document.querySelector(s);
/* wallets: connect and disconnect only; no transactions are ever requested */
const WALLETS=[
 {n:"Phantom",get:()=>window.phantom&&window.phantom.solana||(window.solana&&window.solana.isPhantom?window.solana:null),url:"https://phantom.app"},
 {n:"Solflare",get:()=>window.solflare&&window.solflare.isSolflare?window.solflare:null,url:"https://solflare.com"},
 {n:"Backpack",get:()=>window.backpack||null,url:"https://backpack.app"}];
let cur=null;const wm=$("#wm"),wl=$("#wl"),wst=$("#wst"),wbtn=$("#wbtn"),werr=$("#werr");
const short=a=>a.slice(0,4)+"…"+a.slice(-4);
function ui(){const on=!!cur;wst.textContent=on?"Connected: "+short(cur.addr):"Wallet not connected";wst.classList.toggle("on",on);wbtn.textContent=on?"Wallet":"Connect wallet"}
function list(){werr.textContent="";wl.innerHTML="";
 if(cur){const c=document.createElement("div");c.innerHTML="<p class='note' style='margin:0'>Status: connected via "+cur.n+"</p><code></code>";c.querySelector("code").textContent=cur.addr;
  const r=document.createElement("div");r.className="row";const cp=document.createElement("button");cp.className="btn alt";cp.textContent="Copy address";cp.onclick=async()=>{try{await navigator.clipboard.writeText(cur.addr);cp.textContent="Copied"}catch(e){werr.textContent="Copy isn’t available here. Select the address above instead."}};
  const dc=document.createElement("button");dc.className="btn hot";dc.textContent="Disconnect";dc.onclick=async()=>{try{await cur.p.disconnect()}catch(e){}cur=null;ui();list()};
  r.append(cp,dc);c.appendChild(r);wl.appendChild(c);return}
 for(const w of WALLETS){const p=w.get(),row=document.createElement("div");row.className="wrow";const l=document.createElement("div");l.innerHTML="<b></b><br><small></small>";l.querySelector("b").textContent=w.n;l.querySelector("small").textContent=p?"Detected":"Not installed";row.appendChild(l);
  if(p){const b=document.createElement("button");b.className="btn";b.textContent="Connect";b.onclick=()=>connect(w,p);row.appendChild(b)}
  else{const a=document.createElement("a");a.href=w.url;a.target="_blank";a.rel="noopener";a.textContent="Get wallet";a.style.color="var(--acc)";row.appendChild(a)}
  wl.appendChild(row)}}
async function connect(w,p){werr.textContent="";try{const res=await p.connect();const pk=(res&&res.publicKey)||p.publicKey;if(!pk)throw new Error("no key");cur={n:w.n,p,addr:pk.toString()};
 if(p.on)p.on("disconnect",()=>{cur=null;ui();if(wm.open)list()});ui();list()}catch(e){werr.textContent="The connection request was declined or failed. Try again."}}
wbtn.onclick=()=>{list();wm.showModal()};$("#wclose").onclick=()=>wm.close();ui();


/* entry-fee gate */
const pm=$("#pm"),pstat=$("#pstat"),perr=$("#perr");let inv=null,timer=null,loaded=false;
async function api(p,o){const r=await fetch(p,{credentials:"same-origin",...o});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Request failed");return j}
function loadGame(){return new Promise((ok,no)=>{if(loaded)return ok();const s=document.createElement("script");s.src="/api/game.js";s.onload=()=>{loaded=true;ok()};s.onerror=()=>no(new Error("denied"));document.body.appendChild(s)})}
async function start(){try{let me=await api("/api/me");
 if(!me.access){let t=null;try{t=localStorage.getItem("ds-inv")}catch(e){}if(t){try{const r=await api("/api/invoice/"+t);if(r.status==="paid")me=await api("/api/me")}catch(e){}}}
 if(!me.access)return openPay();await loadGame();window.DS.play()}catch(e){openPay()}}
async function openPay(){perr.textContent="";pstat.textContent="Creating your payment…";if(!pm.open)pm.showModal();clearInterval(timer);
 try{inv=await api("/api/invoice",{method:"POST"});try{localStorage.setItem("ds-inv",inv.id)}catch(e){}$("#pamt").textContent=inv.amountSol+" SOL";$("#pusd").textContent="$"+inv.usd.toFixed(2);$("#paddr").textContent=inv.recipient;
  const q=qrcode(0,"M");q.addData(inv.url);q.make();$("#pqr").innerHTML=q.createSvgTag(5,0);
  pstat.textContent="Waiting for payment…";timer=setInterval(poll,3000)}catch(e){pstat.textContent="";perr.textContent=e.message}}
async function poll(){if(!inv)return;try{const r=await api("/api/invoice/"+inv.id);
 if(r.status==="paid"){clearInterval(timer);pm.close();start()}
 else if(r.status==="expired"||r.status==="ended"){clearInterval(timer);pstat.textContent="";perr.textContent="This payment request is no longer active. Close this window and press Play for a new one."}}catch(e){}}
$("#pwallet").onclick=async()=>{perr.textContent="";if(!cur){pm.close();$("#wbtn").click();return}
 try{const {blockhash}=await api("/api/blockhash"),S=solanaWeb3,from=new S.PublicKey(cur.addr);
  const ix=S.SystemProgram.transfer({fromPubkey:from,toPubkey:new S.PublicKey(inv.recipient),lamports:inv.lamports});
  ix.keys.push({pubkey:new S.PublicKey(inv.reference),isSigner:false,isWritable:false});
  await cur.p.signAndSendTransaction(new S.Transaction({feePayer:from,recentBlockhash:blockhash}).add(ix));
  pstat.textContent="Payment sent. Waiting for confirmation…"}catch(e){perr.textContent="Your wallet didn’t send the payment. Try again, or scan the QR code."}};
$("#pcopy").onclick=async()=>{try{await navigator.clipboard.writeText(inv.recipient);$("#pcopy").textContent="Copied"}catch(e){perr.textContent="Copy isn’t available here. Select the address above instead."}};
$("#pclose").onclick=()=>pm.close();pm.addEventListener("close",()=>clearInterval(timer));
$("#play").onclick=start;$("#again").onclick=start;
$("#nm").addEventListener("keydown",e=>{if(e.key==="Enter")start()});
try{$("#nm").value=localStorage.getItem("ds-name")||""}catch(e){}

})();
