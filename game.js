(()=>{
const $=s=>document.querySelector(s);
const cv=$("#cv"),ctx=cv.getContext("2d"),stage=$("#stage"),root=document.documentElement,TAU=6.2832;
let vw=1,vh=1,dpr=1;
function fit(){dpr=Math.min(devicePixelRatio||1,2);const r=stage.getBoundingClientRect();vw=Math.max(1,r.width);vh=Math.max(1,r.height);cv.width=Math.round(vw*dpr);cv.height=Math.round(vh*dpr)}
fit();new ResizeObserver(fit).observe(stage);addEventListener("resize",fit);
const SP=9,HOT="#ff4fa3";
let W=3200,ws=null,myId=0,alive=false,wantJoin=false,needAim=false,why="",aim=0,frame=0,lb=[],shake=0,zoom=.8;
const snakes=new Map(),food=new Map(),info=new Map(),parts=[],cam={x:1600,y:1600};
const rad=n=>Math.min(17,6+n*.032);

/* ---------- input: mouse and keyboard on computers, stick and boost button on phones ---------- */
let kBoost=false,mBoost=false,tBoost=false;const down=new Set(),boosting=()=>kBoost||mBoost||tBoost;
const isTouch=()=>root.dataset.input==="touch";
cv.addEventListener("pointermove",e=>{if(e.pointerType!=="mouse")return;const r=cv.getBoundingClientRect();aim=Math.atan2(e.clientY-r.top-vh/2,e.clientX-r.left-vw/2)});
cv.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse")return;const r=cv.getBoundingClientRect();aim=Math.atan2(e.clientY-r.top-vh/2,e.clientX-r.left-vw/2);mBoost=true});
addEventListener("pointerup",e=>{if(e.pointerType==="mouse")mBoost=false});
const MOVE={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
function keys(){let dx=0,dy=0;for(const c of down)if(MOVE[c]){dx+=MOVE[c][0];dy+=MOVE[c][1]}if(dx||dy)aim=Math.atan2(dy,dx);kBoost=down.has("KeyQ")||down.has("Space")||down.has("ShiftLeft")||down.has("ShiftRight")}
addEventListener("keydown",e=>{if(e.target.tagName==="INPUT"||e.target.tagName==="TEXTAREA")return;if(MOVE[e.code]||e.code==="KeyQ"||e.code==="Space"||e.code.startsWith("Shift")){down.add(e.code);keys();if(alive&&(e.code==="Space"||e.code.startsWith("Arrow")))e.preventDefault()}});
addEventListener("keyup",e=>{down.delete(e.code);keys()});
addEventListener("blur",()=>{down.clear();kBoost=mBoost=tBoost=false});
const stick=$("#stick"),knob=$("#knob"),bBtn=$("#boost");let sid=null;
function stickMove(e){const r=stick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),max=r.width/2-12,d=Math.hypot(dx,dy),k=d>max?max/d:1;if(d>8)aim=Math.atan2(dy,dx);knob.style.transform="translate("+dx*k+"px,"+dy*k+"px)"}
stick.addEventListener("pointerdown",e=>{sid=e.pointerId;stick.setPointerCapture(e.pointerId);stickMove(e);e.preventDefault()});
stick.addEventListener("pointermove",e=>{if(e.pointerId===sid)stickMove(e)});
const rel=e=>{if(e.pointerId===sid){sid=null;knob.style.transform=""}};stick.addEventListener("pointerup",rel);stick.addEventListener("pointercancel",rel);
let bid=null;
bBtn.addEventListener("pointerdown",e=>{bid=e.pointerId;bBtn.setPointerCapture(e.pointerId);tBoost=true;bBtn.classList.add("on");e.preventDefault()});
const brel=e=>{if(e.pointerId===bid){bid=null;tBoost=false;bBtn.classList.remove("on")}};bBtn.addEventListener("pointerup",brel);bBtn.addEventListener("pointercancel",brel);
addEventListener("contextmenu",e=>{if(isTouch())e.preventDefault()});
setInterval(()=>{if(alive&&!needAim&&ws&&ws.readyState===1)ws.send(JSON.stringify({t:"in",a:Math.round(aim*100)/100,b:boosting()?1:0}))},50);

/* ---------- live multiplayer connection ---------- */
function over(title,sub){alive=false;kBoost=mBoost=tBoost=false;document.body.classList.remove("playing");$("#hud").hidden=true;$("#controls").hidden=true;$("#dt").textContent=title;$("#dsub").textContent=sub;$("#dead").hidden=false}
function connect(){if(ws&&ws.readyState<=1)return;why="";
 ws=new WebSocket((location.protocol==="https:"?"wss://":"ws://")+location.host+"/ws");
 ws.onopen=()=>{if(wantJoin){wantJoin=false;ws.send('{"t":"join"}')}};
 ws.onmessage=e=>on(JSON.parse(e.data));
 ws.onclose=ev=>{const had=alive||wantJoin;snakes.clear();if(!had&&!why)return;wantJoin=false;
  over("Connection lost.",why||(ev.code===4000?"You opened the game somewhere else.":"Check your connection and press Play again."))}}
function burst(x,y,h,n,sp){for(let i=0;i<n&&parts.length<400;i++){const a=Math.random()*TAU,v=.5+Math.random()*sp;parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:1,h,s:2+Math.random()*3})}}
function on(m){
 if(m.t==="init"){W=m.world;food.clear();for(const f of m.food)food.set(f[0],{x:f[1],y:f[2],h:f[3],v:f[4]});for(const i of m.i)info.set(i[0],{name:i[1],hue:i[2]})}
 else if(m.t==="joined"){myId=m.id;alive=true;needAim=true;document.body.classList.add("playing");$("#start").hidden=true;$("#dead").hidden=true;$("#hud").hidden=false;$("#controls").hidden=false}
 else if(m.t==="s"){
  for(const i of m.i)info.set(i[0],{name:i[1],hue:i[2]});
  for(const f of m.fa)food.set(f[0],{x:f[1],y:f[2],h:f[3],v:f[4]});
  for(const id of m.fr)food.delete(id);
  const seen=new Set();
  for(const [id,x,y,a,len,b] of m.s){seen.add(id);let s=snakes.get(id);
   if(!s){s={x,y,a,len,b,tx:x,ty:y,seg:[]};for(let i=0;i<len;i++)s.seg.push({x:x-Math.cos(a)*i*SP,y:y-Math.sin(a)*i*SP});snakes.set(id,s)}
   else if(id===myId&&len>s.len)burst(s.x,s.y,(info.get(id)||{hue:170}).hue,5,2);
   s.tx=x;s.ty=y;s.a=a;s.len=len;s.b=b}
  for(const [id,s] of snakes)if(!seen.has(id)){burst(s.x,s.y,(info.get(id)||{hue:0}).hue,26,4);snakes.delete(id)}
  const me=snakes.get(myId);if(needAim&&me){aim=me.a;needAim=false}
  lb=m.lb}
 else if(m.t==="dead"){shake=16;over("You got eaten.","Final length: "+m.len)}
 else if(m.t==="full"){why="The arena is full right now. Try again in a minute."}}
function play(){wantJoin=true;if(ws&&ws.readyState===1){wantJoin=false;ws.send('{"t":"join"}')}else connect()}

/* ---------- rendering ---------- */
const star=document.createElement("canvas");star.width=star.height=512;
{const c=star.getContext("2d");for(let i=0;i<90;i++){c.fillStyle="hsla("+(200+Math.random()*120|0)+",80%,"+(70+Math.random()*25|0)+"%,"+(.12+Math.random()*.4)+")";c.beginPath();c.arc(Math.random()*512,Math.random()*512,.5+Math.random()*1.3,0,TAU);c.fill()}}
const starPat=ctx.createPattern(star,"repeat"),spr={};
function sprite(h){const k=Math.round(h/20)%18;if(spr[k])return spr[k];const c=document.createElement("canvas");c.width=c.height=48;const x=c.getContext("2d"),H=k*20,g=x.createRadialGradient(24,24,0,24,24,24);
 g.addColorStop(0,"hsla("+H+",100%,92%,1)");g.addColorStop(.22,"hsla("+H+",100%,66%,.95)");g.addColorStop(.55,"hsla("+H+",100%,55%,.32)");g.addColorStop(1,"hsla("+H+",100%,50%,0)");x.fillStyle=g;x.fillRect(0,0,48,48);return spr[k]=c}
const fac=(i,n)=>{const k=n-i;return k>=16?1:.55+.45*k/16};
function drawSnake(s,inf,isMe,t,L,R,T,B){
 const n=s.seg.length,r=rad(s.len),h=inf.hue,vis=[];
 for(let i=n-1;i>=0;i--){const q=s.seg[i];if(q.x>L&&q.x<R&&q.y>T&&q.y<B)vis.push(i)}
 if(!vis.length)return;
 const path=(f,ox=0,oy=0,pick)=>{ctx.beginPath();for(const i of vis){if(pick&&!pick(i))continue;const q=s.seg[i],rr=r*fac(i,n)*f;ctx.moveTo(q.x+ox+rr,q.y+oy);ctx.arc(q.x+ox,q.y+oy,rr,0,TAU)}};
 if(s.b||isMe){ctx.globalCompositeOperation="lighter";ctx.fillStyle="hsla("+h+",95%,55%,"+(s.b?.17:.07)+")";path(2.3);ctx.fill();ctx.globalCompositeOperation="source-over"}
 ctx.fillStyle="hsl("+h+" 55% 13%)";path(1.2);ctx.fill();
 ctx.fillStyle="hsl("+h+" 72% 48%)";path(1);ctx.fill();
 ctx.fillStyle="hsl("+h+" 85% 62%)";path(.78,0,0,i=>i%6<3);ctx.fill();
 ctx.fillStyle="rgba(255,255,255,.2)";path(.3,-r*.22,-r*.3,i=>i%2===0);ctx.fill();
 if(vis[vis.length-1]===0){const hd=s.seg[0],hr=r*1.12,ca=Math.cos(s.a),sa=Math.sin(s.a);
  const tl=hr*(.9+.45*Math.sin(t*9));ctx.strokeStyle="#ff5c8a";ctx.lineWidth=2;ctx.lineCap="round";ctx.beginPath();
  const bx=hd.x+ca*hr,by=hd.y+sa*hr,ex=bx+ca*tl,ey=by+sa*tl;ctx.moveTo(bx,by);ctx.lineTo(ex,ey);ctx.moveTo(ex,ey);ctx.lineTo(ex+Math.cos(s.a+.55)*hr*.4,ey+Math.sin(s.a+.55)*hr*.4);ctx.moveTo(ex,ey);ctx.lineTo(ex+Math.cos(s.a-.55)*hr*.4,ey+Math.sin(s.a-.55)*hr*.4);ctx.stroke();
  for(const k of[-1,1]){const ex2=hd.x+Math.cos(s.a+k*.8)*hr*.55,ey2=hd.y+Math.sin(s.a+k*.8)*hr*.55;
   ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(ex2,ey2,hr*.36,0,TAU);ctx.fill();
   ctx.fillStyle="#150d33";ctx.beginPath();ctx.arc(ex2+ca*hr*.12,ey2+sa*hr*.12,hr*.19,0,TAU);ctx.fill();
   ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(ex2+ca*hr*.12-hr*.06,ey2+sa*hr*.12-hr*.07,hr*.06,0,TAU);ctx.fill()}
  ctx.font="800 "+Math.round(13+r*.25)+"px 'Bricolage Grotesque',system-ui,sans-serif";ctx.textAlign="center";ctx.lineWidth=4;ctx.strokeStyle="rgba(8,4,24,.85)";ctx.strokeText(inf.name,hd.x,hd.y-hr-12);ctx.fillStyle=isMe?"#7dffee":"#fff";ctx.fillText(inf.name,hd.x,hd.y-hr-12)}
 if(s.b&&frame%3===0){const q=s.seg[n-1];if(q)parts.push({x:q.x,y:q.y,vx:(Math.random()-.5)*.6,vy:(Math.random()-.5)*.6,l:.7,h,s:2+Math.random()*2})}}
function update(){
 for(const s of snakes.values()){
  if(Math.hypot(s.tx-s.x,s.ty-s.y)>300){s.x=s.tx;s.y=s.ty}else{s.x+=(s.tx-s.x)*.35;s.y+=(s.ty-s.y)*.35}
  const h=s.seg[0];h.x=s.x;h.y=s.y;
  while(s.seg.length<s.len){const t=s.seg[s.seg.length-1];s.seg.push({x:t.x,y:t.y})}
  if(s.seg.length>s.len)s.seg.length=s.len;
  for(let i=1;i<s.seg.length;i++){const p=s.seg[i-1],q=s.seg[i],dx=p.x-q.x,dy=p.y-q.y,dd=Math.hypot(dx,dy);if(dd>SP){q.x+=dx*(dd-SP)/dd;q.y+=dy*(dd-SP)/dd}}}
 for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx;p.y+=p.vy;p.vx*=.95;p.vy*=.95;p.l-=.025;if(p.l<=0)parts.splice(i,1)}
 const me=snakes.get(myId);if(alive&&me){cam.x+=(me.x-cam.x)*.12;cam.y+=(me.y-cam.y)*.12}}
function draw(t){
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#07041a";ctx.fillRect(0,0,vw,vh);
 try{starPat.setTransform(new DOMMatrix().translate(-cam.x*.25,-cam.y*.25))}catch(e){}
 ctx.fillStyle=starPat;ctx.fillRect(0,0,vw,vh);
 const me=snakes.get(myId),zt=Math.max(.6,Math.min(1,vw/900))/(1+Math.min(.5,(me?me.len:30)/1400));zoom+=(zt-zoom)*.05;const z=zoom;
 const ox=shake>.3?(Math.random()-.5)*shake:0,oy=shake>.3?(Math.random()-.5)*shake:0;shake*=.9;
 ctx.translate(vw/2+ox,vh/2+oy);ctx.scale(z,z);ctx.translate(-cam.x,-cam.y);
 const L=cam.x-vw/2/z-60,R=cam.x+vw/2/z+60,T=cam.y-vh/2/z-60,B=cam.y+vh/2/z+60;
 const g=ctx.createRadialGradient(W/2,W/2,150,W/2,W/2,W*.78);g.addColorStop(0,"#241a5c");g.addColorStop(.6,"#130c34");g.addColorStop(1,"#0a0620");ctx.fillStyle=g;ctx.fillRect(0,0,W,W);
 ctx.strokeStyle="rgba(150,130,255,.09)";ctx.lineWidth=1.5;ctx.beginPath();
 for(let x=Math.max(0,Math.floor(L/100)*100);x<=Math.min(W,R);x+=100){ctx.moveTo(x,Math.max(0,T));ctx.lineTo(x,Math.min(W,B))}
 for(let y=Math.max(0,Math.floor(T/100)*100);y<=Math.min(W,B);y+=100){ctx.moveTo(Math.max(0,L),y);ctx.lineTo(Math.min(W,R),y)}ctx.stroke();
 for(const [w,a] of[[90,.05],[50,.08],[24,.14],[8,1]]){ctx.strokeStyle=HOT;ctx.globalAlpha=a;ctx.lineWidth=w;ctx.strokeRect(0,0,W,W)}ctx.globalAlpha=1;
 for(const [id,o] of food){if(o.x<L||o.x>R||o.y<T||o.y>B)continue;const sz=(11+o.v*7)*(1+.14*Math.sin(t*3+id*1.7));ctx.drawImage(sprite(o.h),o.x-sz/2,o.y-sz/2,sz,sz)}
 for(const [id,s] of snakes)if(id!==myId)drawSnake(s,info.get(id)||{name:"",hue:0},false,t,L,R,T,B);
 if(me)drawSnake(me,info.get(myId)||{name:"",hue:170},true,t,L,R,T,B);
 ctx.globalCompositeOperation="lighter";for(const p of parts){ctx.fillStyle="hsla("+p.h+",100%,65%,"+p.l*.8+")";ctx.beginPath();ctx.arc(p.x,p.y,p.s*p.l+.5,0,TAU);ctx.fill()}ctx.globalCompositeOperation="source-over";
 ctx.setTransform(dpr,0,0,dpr,0,0);
 if(alive){const ms=vw<520?84:118,mx=10,my=vh<480?66:76,k=ms/W;
  ctx.fillStyle="rgba(14,9,40,.6)";ctx.strokeStyle="rgba(255,255,255,.18)";ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(mx,my,ms,ms,10);ctx.fill();ctx.stroke();
  for(const [id,s] of snakes){const mine=id===myId;ctx.fillStyle=mine?"#fff":"hsl("+((info.get(id)||{hue:0}).hue)+" 85% 62%)";ctx.beginPath();ctx.arc(mx+s.x*k,my+s.y*k,mine?3.2:1.8,0,TAU);ctx.fill()}
  ctx.strokeStyle="rgba(255,255,255,.35)";ctx.strokeRect(mx+(cam.x-vw/2/z)*k,my+(cam.y-vh/2/z)*k,vw/z*k,vh/z*k)}}
function hud(){const me=snakes.get(myId);if(!alive||!me)return;$("#len").textContent=me.len;
 const lens=[...snakes.values()].map(s=>s.len).sort((a,b)=>b-a);$("#rk").textContent="Rank "+(lens.indexOf(me.len)+1)+" of "+lens.length;
 const ol=$("#lb");ol.innerHTML="";lb.forEach(([id,name,len],i)=>{const li=document.createElement("li"),a=document.createElement("span"),b=document.createElement("span");a.textContent=(i+1)+". "+name;b.textContent=len;li.append(a,b);if(id===myId)li.className="me";ol.appendChild(li)})}
function loop(ts){update();draw(ts/1000);if(++frame%6===0)hud();requestAnimationFrame(loop)}
window.DS={play};requestAnimationFrame(loop);
})();
