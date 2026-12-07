(()=>{
const $=s=>document.querySelector(s);
const cv=$("#cv"),ctx=cv.getContext("2d"),stage=$("#stage");
let vw,vh,dpr;
function fit(){dpr=Math.min(devicePixelRatio||1,2);const r=stage.getBoundingClientRect();vw=r.width;vh=r.height;cv.width=vw*dpr;cv.height=vh*dpr;cv.style.width=vw+"px";cv.style.height=vh+"px"}
addEventListener("resize",fit);fit();
const W=3200,SP=9,BOTS=22,NAMES=["Naga","Mamba","Viper","Cobra","Asp","Boa","Taipan","Krait","Adder","Python","Sidewinder","Rattler","Anaconda","Racer","Copper","Coral","Garter","Zig","Slink","Fang","Hiss","Noodle"];
const rnd=(a,b)=>a+Math.random()*(b-a);
let snakes=[],food=[],me=null,boosting=false,tx=0,ty=0,cam={x:W/2,y:W/2},frame=0;
const rad=s=>Math.min(16,6+s.seg.length*.03);
function mk(name,bot,hue){const x=rnd(300,W-300),y=rnd(300,W-300),a=rnd(0,6.28),s={name,bot,a,ta:a,hue:hue??(Math.random()*360|0),seg:[],pend:0,alive:true,t:0};for(let i=0;i<14;i++)s.seg.push({x:x-Math.cos(a)*i*SP,y:y-Math.sin(a)*i*SP});return s}
function bots(){while(snakes.filter(s=>s.bot).length<BOTS){let s=mk(NAMES[Math.random()*NAMES.length|0],true);if(Math.abs(s.hue-172)<30)s.hue+=70;snakes.push(s)}}
function foodTop(){while(food.length<460)food.push({x:rnd(30,W-30),y:rnd(30,W-30),h:Math.random()*360|0,v:Math.random()<.1?3:1})}
function ai(s){const h=s.seg[0];s.k=(s.k||0)+1;
 if(s.k%15===1){let b=null,bd=380;for(const f of food){const d=Math.hypot(f.x-h.x,f.y-h.y);if(d<bd){bd=d;b=f}}s.goal=b?Math.atan2(b.y-h.y,b.x-h.x):s.a+rnd(-1,1);s.bb=Math.random()<.04}
 s.ta=s.goal;const m=240;if(h.x<m||h.y<m||h.x>W-m||h.y>W-m)s.ta=Math.atan2(W/2-h.y,W/2-h.x);
 const ax=h.x+Math.cos(s.a)*60,ay=h.y+Math.sin(s.a)*60;
 for(const o of snakes){if(o===s||!o.alive)continue;for(let i=0;i<o.seg.length;i+=3){const q=o.seg[i];if(Math.hypot(q.x-ax,q.y-ay)<rad(o)+26){s.ta=s.a+1.6;return}}}}
function step(){
 for(const s of snakes){if(!s.alive)continue;
  if(s.bot)ai(s);else s.ta=Math.atan2(ty-vh/2,tx-vw/2);
  let d=s.ta-s.a;d=Math.atan2(Math.sin(d),Math.cos(d));s.a+=Math.max(-.075,Math.min(.075,d));
  const b=(s.bot?s.bb:boosting)&&s.seg.length>14,sp=b?4.2:2.6,h=s.seg[0],r=rad(s);
  h.x+=Math.cos(s.a)*sp;h.y+=Math.sin(s.a)*sp;
  for(let i=1;i<s.seg.length;i++){const p=s.seg[i-1],q=s.seg[i],dx=p.x-q.x,dy=p.y-q.y,dd=Math.hypot(dx,dy);if(dd>SP){q.x+=dx*(dd-SP)/dd;q.y+=dy*(dd-SP)/dd}}
  if(b&&++s.t%7===0){const t=s.seg.pop();food.push({x:t.x,y:t.y,h:s.hue,v:.5})}
  for(let i=food.length-1;i>=0;i--){const f=food[i];if(Math.hypot(f.x-h.x,f.y-h.y)<r+8){s.pend+=f.v*.6;food.splice(i,1)}}
  while(s.pend>=1){const t=s.seg[s.seg.length-1];s.seg.push({x:t.x,y:t.y});s.pend--}
  if(h.x<r||h.y<r||h.x>W-r||h.y>W-r)s.alive=false}
 for(const s of snakes){if(!s.alive)continue;const h=s.seg[0],r=rad(s);
  for(const o of snakes){if(o===s||!o.alive)continue;const ro=rad(o);
   for(let i=0;i<o.seg.length;i+=2){const q=o.seg[i];if(Math.hypot(q.x-h.x,q.y-h.y)<ro+r*.7){s.alive=false;break}}
   if(!s.alive)break}}
 for(const s of snakes)if(!s.alive&&!s.done){s.done=true;s.seg.forEach((q,i)=>{if(i%2===0)food.push({x:q.x+rnd(-6,6),y:q.y+rnd(-6,6),h:s.hue,v:1.5})});if(s===me)die()}
 snakes=snakes.filter(s=>!s.done);bots();foodTop()}
function draw(){
 const cs=getComputedStyle(document.documentElement),bg=cs.getPropertyValue("--cv"),dot=cs.getPropertyValue("--dot"),hot=cs.getPropertyValue("--hot").trim();
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=bg;ctx.fillRect(0,0,vw,vh);
 const f=me&&me.alive?me:snakes.find(s=>s.bot);
 if(f){cam.x+=(f.seg[0].x-cam.x)*.12;cam.y+=(f.seg[0].y-cam.y)*.12}
 const z=Math.max(.6,Math.min(1,vw/900));
 ctx.translate(vw/2,vh/2);ctx.scale(z,z);ctx.translate(-cam.x,-cam.y);
 const L=cam.x-vw/2/z-40,R=cam.x+vw/2/z+40,T=cam.y-vh/2/z-40,B=cam.y+vh/2/z+40;
 ctx.fillStyle=dot;for(let x=Math.max(0,Math.floor(L/80)*80);x<Math.min(W,R);x+=80)for(let y=Math.max(0,Math.floor(T/80)*80);y<Math.min(W,B);y+=80)ctx.fillRect(x-1.5,y-1.5,3,3);
 ctx.strokeStyle=hot;ctx.lineWidth=8;ctx.strokeRect(0,0,W,W);
 for(const o of food){if(o.x<L||o.x>R||o.y<T||o.y>B)continue;ctx.fillStyle="hsl("+o.h+" 90% 60%)";ctx.beginPath();ctx.arc(o.x,o.y,3+o.v*2,0,6.3);ctx.fill()}
 for(const s of snakes){const r=rad(s);
  for(let i=s.seg.length-1;i>=0;i--){const q=s.seg[i];if(q.x<L||q.x>R||q.y<T||q.y>B)continue;ctx.fillStyle="hsl("+s.hue+" 80% "+(i%6<3?58:48)+"%)";ctx.beginPath();ctx.arc(q.x,q.y,r,0,6.3);ctx.fill()}
  const h=s.seg[0];ctx.fillStyle="#fff";for(const k of[-1,1]){ctx.beginPath();ctx.arc(h.x+Math.cos(s.a+k*.7)*r*.55,h.y+Math.sin(s.a+k*.7)*r*.55,r*.3,0,6.3);ctx.fill()}
  ctx.fillStyle="#120e2b";for(const k of[-1,1]){ctx.beginPath();ctx.arc(h.x+Math.cos(s.a+k*.7)*r*.65+Math.cos(s.a)*1.5,h.y+Math.sin(s.a+k*.7)*r*.65+Math.sin(s.a)*1.5,r*.15,0,6.3);ctx.fill()}
  ctx.fillStyle=cs.getPropertyValue("--ink");ctx.font="700 13px system-ui";ctx.textAlign="center";ctx.fillText(s.name,h.x,h.y-r-8)}
}
function hud(){if(!me||!me.alive)return;$("#len").textContent=me.seg.length;const top=[...snakes].sort((a,b)=>b.seg.length-a.seg.length).slice(0,5);const ol=$("#lb");ol.innerHTML="";for(const s of top){const li=document.createElement("li");li.textContent=s.name+" "+s.seg.length;if(s===me)li.className="me";ol.appendChild(li)}}
function loop(){step();draw();if(++frame%10===0)hud();requestAnimationFrame(loop)}
function die(){boosting=false;$("#fl").textContent=me.seg.length;$("#hud").hidden=true;$("#boost").hidden=true;$("#dead").hidden=false}
function play(){let n=$("#nm").value.trim()||"You";try{localStorage.setItem("ds-name",n)}catch(e){}me=mk(n,false,172);snakes.push(me);cam.x=me.seg[0].x;cam.y=me.seg[0].y;tx=vw/2;ty=vh/2;$("#start").hidden=true;$("#dead").hidden=true;$("#hud").hidden=false;$("#boost").hidden=false}
window.DS={play};
cv.addEventListener("pointermove",e=>{const r=cv.getBoundingClientRect();tx=e.clientX-r.left;ty=e.clientY-r.top});
cv.addEventListener("pointerdown",e=>{const r=cv.getBoundingClientRect();tx=e.clientX-r.left;ty=e.clientY-r.top;if(e.pointerType!=="touch")boosting=true});
addEventListener("pointerup",()=>{boosting=false});
addEventListener("keydown",e=>{if(e.code==="Space"&&e.target.tagName!=="INPUT"){boosting=true;e.preventDefault()}});
addEventListener("keyup",e=>{if(e.code==="Space")boosting=false});
const bb=$("#boost");bb.addEventListener("pointerdown",e=>{boosting=true;e.stopPropagation()});bb.addEventListener("pointerup",()=>{boosting=false});
bots();foodTop();for(let i=0;i<40;i++)step();loop();
})();
