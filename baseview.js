/* Long Conquest base view: an isometric look at one country.
   Build here (where you build decides how hard you are to crack), or watch a battle and command it.
   It only draws and sends orders. The rules live in engine.js. */
const Base=(()=>{
const TW=64,TH=32,TAU=Math.PI*2,CX=BW/2,CY=BH/2;
const AIR=['jet','bmb','drone'],SEAK=['navy','sub'],KINDS=['inf','sf','tank','art','aa','jet','bmb','drone','navy','sub'];
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const rn=(a,b=0,c=0)=>{const s=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return s-Math.floor(s)};
const esc_=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=n=>n>=10000?Math.round(n/1000)+'k':n>=1000?(n/1000).toFixed(1)+'k':String(Math.floor(n));
const TNAME={p:'Plains',f:'Forest',h:'Hills',m:'Mountain',w:'Water'};
const LINENAME=['Front line','Middle','Rear'];
let C=null,root,wrap,cv,g,panel,info,W=1,H=1,dpr=1;
let isOpen=false,idx=-1,mode='base',tool=null,hoverT=null,armed=null,cam={x:0,y:0,z:1},goalZ=1,t0=0,last=0,sig='';
let sel=new Set(),sqv=0,ents=[],shots=[],parts=[],decals=[],wrecks=[],statics=[],sess=null,banner=null,msgs=[],lastHud=0;
const pts=new Map;let moved=0;

/* ---------- small helpers ---------- */
const S_=()=>C.S(),RD=()=>C.S().round,RS=()=>C.S().rounds,uid_=()=>C.uid();
const hNow=()=>{const w=C.world();return (C.now()-w.start)/36e5*w.speed};
const iso=(x,y)=>[(x-y)*TW/2,(x+y)*TH/2];
const toScr=(x,y,alt=0)=>{const[a,b]=iso(x,y);return[(a-cam.x)*cam.z+W/2,(b-alt-cam.y)*cam.z+H/2]};
const toGrid=(sx,sy)=>{const a=(sx-W/2)/cam.z+cam.x,b=(sy-H/2)/cam.z+cam.y;return[(a/(TW/2)+b/(TH/2))/2,(b/(TH/2)-a/(TW/2))/2]};
const col=(h,f,snow=0)=>{let r=parseInt(h.slice(1,3),16),gg=parseInt(h.slice(3,5),16),b=parseInt(h.slice(5,7),16);if(snow){r+=(238-r)*snow;gg+=(244-gg)*snow;b+=(250-b)*snow}return`rgb(${Math.round(clamp(r*f,0,255))},${Math.round(clamp(gg*f,0,255))},${Math.round(clamp(b*f,0,255))})`};
const GROUND={p:['#5f8f4b','#679a52','#58853f'],f:['#3f6b3a','#477641','#386233'],h:['#8f9a55','#98a35c','#848f4d'],m:['#7b7f86','#868b92','#70747b'],w:['#2a78a6','#2f84b3','#256e9b']};
const sprites=new Map;
function sprite(k,color){const key=k+color;let s=sprites.get(key);if(s)return s;s=document.createElement('canvas');s.width=s.height=96;const c=s.getContext('2d'),p=new Path2D(ICONS[k]);c.translate(12,12);c.scale(3,3);c.lineJoin='round';
  c.strokeStyle='#07101a';c.lineWidth=2.6;c.stroke(p);c.fillStyle=color;c.fill(p,'evenodd');c.globalCompositeOperation='source-atop';
  const gr=c.createLinearGradient(0,0,0,24);gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(.55,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(0,0,0,.3)');c.fillStyle=gr;c.fillRect(0,0,24,24);sprites.set(key,s);return s}
const puffs={};function puff(color){if(!puffs[color]){const s=document.createElement('canvas');s.width=s.height=64;const c=s.getContext('2d'),gr=c.createRadialGradient(32,32,2,32,32,32);gr.addColorStop(0,`rgba(${color},1)`);gr.addColorStop(.5,`rgba(${color},.5)`);gr.addColorStop(1,`rgba(${color},0)`);c.fillStyle=gr;c.fillRect(0,0,64,64);puffs[color]=s}return puffs[color]}
const blob=(color,x,y,r,a)=>{if(a<=0||r<=0)return;g.globalAlpha=Math.min(1,a);g.drawImage(puff(color),x-r,y-r,r*2,r*2);g.globalAlpha=1};
const SMOKE='40,40,46',FIRE='255,140,40',FLASH='255,236,170',DUST='190,165,120',ASH='120,118,116';

/* ---------- map data for the open country ---------- */
const bm=()=>baseMap(idx,C.MAP);
function snap(x,y,allowOff){const b=bm();let tx=Math.floor(x),ty=Math.floor(y);
  if(allowOff&&(tx<0||ty<0||tx>=BW||ty>=BH))return[x,y];
  tx=clamp(tx,0,BW-1);ty=clamp(ty,0,BH-1);
  const ok=(a,c)=>{const q=tileAt(b,a,c);return q==='p'||q==='f'||q==='h'};
  if(ok(tx,ty))return[clamp(x,tx+.15,tx+.85),clamp(y,ty+.15,ty+.85)];
  for(let r=1;r<8;r++)for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++)if(Math.max(Math.abs(a),Math.abs(c))===r&&ok(tx+a,ty+c))return[tx+a+.5+(rn(x,y)-.5)*.4,ty+c+.5+(rn(y,x)-.5)*.4];
  return[CX,CY]}
function buildStatics(){statics=[];const b=bm(),S=S_(),winter=S?seasonAt(hNow())==='winter':false;
  for(let y=0;y<BH;y++)for(let x=0;x<BW;x++){const t=b.t[y][x];
    if(t==='f'){const n=1+Math.floor(rn(x,y,1)*2.2);for(let k=0;k<n;k++)statics.push({o:'tree',x:x+.2+rn(x,y,k)*.6,y:y+.2+rn(y,x,k+3)*.6,s:.8+rn(x,y,k+9)*.5,w:winter})}
    else if(t==='m')statics.push({o:'mtn',x:x+.5,y:y+.5,s:1+rn(x,y,2)*.6,w:winter});
    else if(t==='h'){statics.push({o:'hill',x:x+.5,y:y+.5,s:1,w:winter});if(rn(x,y,4)>.6)statics.push({o:'tree',x:x+.3+rn(x,y,5)*.4,y:y+.3+rn(y,x,6)*.4,s:.7,w:winter})}
    else if(t==='p'&&rn(x,y,7)>.86)statics.push({o:'bush',x:x+.2+rn(x,y,8)*.6,y:y+.2+rn(y,x,9)*.6,s:1})}}
const dirTo=j=>approachDir(idx,j,C.MAP);
function mainThreat(){const S=S_(),me=uid_();const b=S.battles.find(v=>v.to===idx);if(b)return dirTo(b.from);
  const ns=C.MAP[idx].l;let pick=ns.find(j=>S.c[j].o&&S.c[j].o!==S.c[idx].o&&!S.friends(S.c[idx].o||'',S.c[j].o))??ns.find(j=>S.c[j].o!==S.c[idx].o)??ns[0];
  return pick===undefined?[1,.4]:dirTo(pick)}
const edgeDist=d=>Math.min(CX/(Math.abs(d[0])||1e-6),CY/(Math.abs(d[1])||1e-6));

/* ---------- entities: sprites standing for the units ---------- */
const colorOf=side=>{const S=S_();if(side==='a'){const b=sess&&sess.b;return b&&S.P[b.id]?S.P[b.id].color:'#ff6b6b'}const o=S.c[idx].o||(sess&&sess.b&&sess.b.def);return o&&S.P[o]?S.P[o].color:'#9fb4c4'};
function wanted(units,ups){const t={};for(const k of KINDS){const n=units[k]||0;if(n>0)t[k]=AIR.includes(k)?Math.min(4,Math.ceil(n/(ups*3))):Math.max(1,Math.ceil(n/ups))}return t}
const sumU=u=>{let n=0;for(const k in u)if(KINDS.includes(k))n+=u[k]||0;return n};
function spawn(side,k,instant){const air=AIR.includes(k),sea=SEAK.includes(k),dir=sess.dir,perp=[-dir[1],dir[0]];
  const from=side==='a'?[CX+dir[0]*(edgeDist(dir)+5)+perp[0]*(rn(ents.length,3)-.5)*6,CY+dir[1]*(edgeDist(dir)+5)+perp[1]*(rn(ents.length,3)-.5)*6]:[CX,CY];
  const e={side,kind:k,line:(side==='a'?sess.dep:sess.ddep)?.[k]??LINE[k]??1,x:from[0],y:from[1],home:[CX,CY],ph:Math.random()*TAU,cool:Math.random()*1.5,flash:0,air,sea,age:0,face:rn(ents.length)>.5?1:-1,dying:0};
  if(instant)e.x=e.y=NaN;ents.push(e);return e}
const BDESC={fac:'Makes money and metal for this country. If the enemy captures it you lose the output, so hide it behind mountains, water and forts.',infra:'Roads and power. Troops arrive faster and income goes up a little. Cheap and safe to put near the middle.',fort:'Defenders inside get a big defense bonus against attacks coming from the side it faces. Best on hills, facing the enemy. Artillery and bombers hurt it most.',trench:'A cheap line of dug-in troops. Slows the enemy and cuts their losses on your side. Works best facing the enemy.',demolish:'Removes a building and gives back half the cost.'};
const C_X=()=>typeof COSTX==='number'?COSTX:1;
const SQC={A:'#ffd23f',B:'#4ad8ff',C:'#ff6bd6'};
function mySide(){const S=S_();if(!sess||sess.done)return null;const x=S.c[idx];if(sess.b&&sess.b.id===uid_())return'a';if(x.o===uid_())return'd';return null}
const mine=()=>{const s=mySide();return s?ents.filter(e=>e.side===s&&!e.dying&&!e.gone):[]};
function squadAct(a,v){const m=mine();
  if(sess.b&&sess.b.tb){tacAct(a,v,m);return}
  if(a==='all')sel=new Set(m);
  else if(a==='clear')sel=new Set();
  else if(a==='kind')sel=new Set(m.filter(e=>e.kind===v));
  else if(a==='line')sel=new Set(m.filter(e=>e.line===+v&&!e.air&&!e.sea));
  else if(a==='frac'){const arr=[...sel];const n=Math.max(1,Math.round(arr.length*+v));arr.sort((p,q)=>p.ph-q.ph);sel=new Set(arr.slice(0,n))}
  else if(a==='assign'){for(const e of sel)e.sq=v}
  else if(a==='pick'){sel=new Set(m.filter(e=>e.sq===v))}
  else if(a==='free'){for(const e of sel){delete e.pin;delete e.sq}relayoutNow()}
  else if(a==='reset'){for(const e of m){delete e.pin;delete e.sq}sel=new Set();relayoutNow()}
  sqv++}
const tk=()=>sess.b&&sess.b.key;
function tacAct(a,v,m){const ids=[...sel].map(e=>e.tid);
  if(a==='all')sel=new Set(m);else if(a==='clear')sel=new Set();else if(a==='kind')sel=new Set(m.filter(e=>e.kind===v));
  else if(a==='frac'){const arr=[...sel];const n=Math.max(1,Math.round(arr.length*+v));arr.sort((p,q)=>p.ph-q.ph);sel=new Set(arr.slice(0,n))}
  else if(a==='pick')sel=new Set(m.filter(e=>e.sq===v));
  else if(a==='assign'&&ids.length){C.order({k:'tsq',key:tk(),ids,sq2:v})}
  else if(a==='stance'&&ids.length){C.order({k:'tsq',key:tk(),ids,stance:v})}
  else if(a==='stop'&&ids.length){C.order({k:'tsq',key:tk(),ids,clear:true})}
  sqv++}
function tacClick(gp,m){let best=null,bd=.9;for(const e of m){const d=Math.hypot(e.x-gp[0],e.y-gp[1]);if(d<bd){bd=d;best=e}}
  if(best){if(sel.has(best))sel.delete(best);else sel.add(best);sqv++;return true}
  if(!sel.size)return false;const ids=[...sel].map(e=>e.tid);C.order({k:'tsq',key:tk(),ids,x:gp[0],y:gp[1]});banner={text:'MOVE ORDER',color:'#7dd3ff',at:performance.now()/1000,until:performance.now()/1000+.8};return true}
function relayoutNow(){if(sess)sess.relayout=true;try{layout()}catch(x){}}
function squadClick(gp){const m=mine();if(!m.length)return false;let best=null,bd=.9;
  if(sess.b&&sess.b.tb)return tacClick(gp,m);
  for(const e of m){if(Number.isNaN(e.x))continue;const d=Math.hypot(e.x-gp[0],e.y-gp[1]);if(d<bd){bd=d;best=e}}
  if(best){if(sel.has(best))sel.delete(best);else sel.add(best);sqv++;return true}
  if(!sel.size)return false;
  const tx=clamp(gp[0],.5,BW-.5),ty=clamp(gp[1],.5,BH-.5),arr=[...sel],side=mySide();
  arr.forEach((e,n)=>{const r=Math.sqrt(n)*.62,a=n*2.4;e.pin=[clamp(tx+Math.cos(a)*r,.5,BW-.5),clamp(ty+Math.sin(a)*r,.5,BH-.5)];e.home=e.pin});
  if(side==='d'){const dir=sess.dir,d=(tx-CX)*dir[0]+(ty-CY)*dir[1],line=d>2.4?0:d>0?1:2;
    for(const k of KINDS){const all=m.filter(e=>e.kind===k&&!e.air&&!e.sea);if(all.length&&all.every(e=>sel.has(e)))C.order({k:'deploy',c:idx,u:k,line})}}
  sqv++;return true}
function layout(){const dir=sess.dir,perp=[-dir[1],dir[0]],b=sess.b,ra=sess.mom;
  for(const side of ['d','a']){const grp=[[],[],[]];ents.filter(e=>e.side===side&&!e.dying&&!e.air&&!e.sea).forEach(e=>grp[e.line].push(e));
    const dist=side==='d'?[3.6,1.4,-1.5]:[lerp(7.4,3.8,ra),lerp(8.7,5.2,ra),lerp(10.6,7.2,ra)];
    grp.forEach((arr,L)=>arr.forEach((e,n)=>{let lat=(n-(arr.length-1)/2)*Math.min(1.05,9/Math.max(1,arr.length-1)),d=dist[L];
      if(side==='a'&&b){if(b.tac==='flank'){lat+=(n%2?1:-1)*3.4;d-=.5}else if(b.tac==='blitz'&&e.kind==='tank')d-=2.4}
      if(side==='a'&&!b)d=dist[L]+4;
      const p=[CX+dir[0]*d+perp[0]*lat,CY+dir[1]*d+perp[1]*lat];e.home=side==='d'?snap(p[0],p[1]):snap(p[0],p[1],true)}))}
  const water=[];const t=bm().t;for(let y=0;y<BH;y++)for(let x=0;x<BW;x++)if(t[y][x]==='w'&&Math.hypot(x-CX,y-CY)>6)water.push([x+.5,y+.5]);
  ents.filter(e=>e.sea&&!e.dying).forEach((e,n)=>{const q=water.length?water.slice().sort((a,c)=>Math.hypot(a[0]-CX-dir[0]*8,a[1]-CY-dir[1]*8)-Math.hypot(c[0]-CX-dir[0]*8,c[1]-CY-dir[1]*8))[n%Math.min(4,water.length)]:null;e.home=q||[NaN,NaN]});
  ents.filter(e=>e.air&&!e.dying).forEach(e=>e.home=[CX+dir[0]*2,CY+dir[1]*2]);
  for(const e of ents)if(e.pin&&!e.dying)e.home=e.pin}
function syncEnts(battle){const S=S_(),x=S.c[idx];
  const dU=x.u,aU=battle?battle.atk:{};const dups=sess.ups,aups=sess.ups;
  const want={d:wanted(dU,dups),a:wanted(aU,aups)};let changed=false;
  for(const side of ['d','a'])for(const k of KINDS){const cur=ents.filter(e=>e.side===side&&e.kind===k&&!e.dying),n=want[side][k]||0;
    if(cur.length>n){for(let i=0;i<cur.length-n;i++){const e=cur[Math.floor(rn(i,ents.length,cur.length)*cur.length)];if(e.dying||e.dyingSoon)continue;kill(e)}changed=true}
    else if(cur.length<n){for(let i=cur.length;i<n;i++)spawn(side,k,sess.fresh);changed=true}}
  const dep=(battle?S.c[battle.from].dep:null)||{};
  for(const e of ents){const L=(e.side==='a'?dep:x.dep)?.[e.kind]??LINE[e.kind]??1;if(L!==e.line){e.line=L;changed=true}}
  if(changed||sess.relayout){layout();sess.relayout=false}
  if(sess.fresh){for(const e of ents)if(Number.isNaN(e.x)){e.x=Number.isNaN(e.home[0])?CX:e.home[0];e.y=Number.isNaN(e.home[1])?CY:e.home[1]}sess.fresh=false}}
function kill(e){if(e.dyingSoon)return;e.dyingSoon=true;const foes=ents.filter(v=>v.side!==e.side&&!v.dying);
  if(sess.live&&foes.length){const sh=foes[Math.floor(Math.random()*foes.length)];fire(sh,e,Math.random()*.4)}
  setTimeout(()=>{e.dying=.001;e.dyingSoon=false},sess.live&&foes.length?500+Math.random()*500:0)}

/* ---------- weapons ---------- */
function fire(e,t,delay=0){const air=e.air,k=e.kind,a=[e.x,e.y],b=[t.x,t.y],alt0=air?46:7,alt1=t.air?46:4;if(Number.isNaN(a[0])||Number.isNaN(b[0]))return;
  const col=e.side==='a'?'#ffd27a':'#9fe3ff',add=o=>shots.push({x0:a[0],y0:a[1],x1:b[0]+(Math.random()-.5)*.5,y1:b[1]+(Math.random()-.5)*.5,h0:alt0,h1:alt1,t:-delay,color:col,side:e.side,...o});
  e.flash=.12;
  if(k==='inf'||k==='sf'||k==='aa')add({kind:'bullet',dur:.22+Math.hypot(a[0]-b[0],a[1]-b[1])*.02,big:.4});
  else if(k==='tank')add({kind:'shell',dur:.55,arc:14,big:.8});
  else if(k==='art'||k==='navy'||k==='sub')add({kind:'lob',dur:1.5,arc:150,big:1.3});
  else if(k==='bmb'){add({kind:'bomb',x0:a[0],y0:a[1],x1:b[0],y1:b[1],h0:60,dur:.8,arc:0,big:1.6})}
  else if(k==='jet'||k==='drone')add({kind:'rocket',dur:.7,arc:10,big:1})}
function boom(x,y,big=1,alt=0){const[sx,sy]=[x,y];const spawnP=(n,color,o)=>{for(let i=0;i<n;i++){const d=Math.random()*TAU,v=(.2+Math.random())*o.speed;parts.push({x:sx+(Math.random()-.5)*.25,y:sy+(Math.random()-.5)*.25,z:alt+(o.z||0),vx:Math.cos(d)*v,vy:Math.sin(d)*v,vz:o.up*(.4+Math.random()),life:o.life*(.6+Math.random()*.7),age:0,size:o.size*(.6+Math.random()*.8),grow:o.grow,color,a:o.a||.9})}};
  spawnP(Math.round(5*big),FLASH,{speed:2.6*big,size:9*big,life:.4,grow:14*big,up:30});spawnP(Math.round(8*big),FIRE,{speed:1.8*big,size:7*big,life:.8,grow:9,up:50});
  spawnP(Math.round(7*big),SMOKE,{speed:.8*big,size:9*big,life:2.2,grow:22*big,up:34,a:.65});spawnP(Math.round(5*big),DUST,{speed:2.4*big,size:5,life:.9,grow:6,up:12,a:.6});
  if(!alt&&big>.7)decals.push({x,y,r:.25*big,t:0});if(big>1&&Math.random()<.6&&C.sound)C.sound('boom');else if(Math.random()<.12&&C.sound)C.sound('click')}

/* ---------- session: what we are looking at ---------- */
function startSession(){const S=S_(),b=S.battles.find(v=>v.to===idx);
  ents=[];sel=new Set();sqv++;shots=[];parts=[];decals=[];wrecks=[];buildStatics();
  const x=S.c[idx];sess={b:b||null,live:!!b,done:false,fresh:true,mom:.5,dir:mainThreat(),relayout:true,round:b?b.log.length:0,res:null,
    ups:Math.max(1,Math.ceil(Math.max(sumU(x.u),b?sumU(b.atk0):0)/(b?36:30))),dep:b?(S.c[b.from].dep||{}):{},ddep:x.dep||{},started:hNow()};
  mode=b?'battle':'base';if(b){sess.key=b.key;sess.snap=b}
  if(b&&b.tb){ents=[];sess.fresh=false;fit();sig='';return}
  syncEnts(b);ents.forEach(e=>{if(Number.isNaN(e.x)){e.x=e.home[0]||CX;e.y=e.home[1]||CY}});sess.fresh=false;
  if(b){for(const e of ents)if(e.side==='a'&&!e.air&&!e.sea){const d=sess.dir,p=[-d[1],d[0]];e.x+=d[0]*3;e.y+=d[1]*3}}
  fit();sig=''}
function fit(){const gw=(BW+BH)*TW/2+240,gh=(BW+BH)*TH/2+200;cam.z=goalZ=clamp(Math.min(W/gw,H/gh),.3,1.6);const[a,b]=iso(CX,CY);cam.x=a;cam.y=b+18}

/* ---------- drawing ---------- */
function drawGround(t){const b=bm(),S=S_(),winter=seasonAt(hNow())==='winter',sn=winter?.55:seasonAt(hNow())==='autumn'?.0:0,z=cam.z;
  /* slab under the island */
  const corner=(x,y,d=0)=>toScr(x,y,-d),A=corner(0,0),B=corner(BW,0),Cc=corner(BW,BH),D=corner(0,BH),dp=16*z;
  g.fillStyle='#4a382a';g.beginPath();g.moveTo(D[0],D[1]);g.lineTo(Cc[0],Cc[1]);g.lineTo(Cc[0],Cc[1]+dp);g.lineTo(D[0],D[1]+dp);g.fill();
  g.fillStyle='#3a2b20';g.beginPath();g.moveTo(B[0],B[1]);g.lineTo(Cc[0],Cc[1]);g.lineTo(Cc[0],Cc[1]+dp);g.lineTo(B[0],B[1]+dp);g.fill();
  for(let y=0;y<BH;y++)for(let x=0;x<BW;x++){const q=b.t[y][x],v=Math.floor(rn(x,y)*3),p=toScr(x,y),r=toScr(x+1,y),s=toScr(x+1,y+1),l=toScr(x,y+1);
    let c=GROUND[q][v];
    if(q==='w'){const k=.92+.12*Math.sin(t*1.3+x*.7+y*.5);g.fillStyle=col(c,k)}else g.fillStyle=col(c,.95+rn(x,y,5)*.1,q==='p'||q==='f'||q==='h'?sn:sn*.5);
    g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(r[0],r[1]);g.lineTo(s[0],s[1]);g.lineTo(l[0],l[1]);g.closePath();g.fill();
    if(q==='w'&&rn(x,y,3)>.35){const k=(t*.35+rn(x,y,2)*4)%1;g.strokeStyle=`rgba(220,240,255,${.5*Math.sin(k*Math.PI)})`;g.lineWidth=1.3;const c0=toScr(x+.3+k*.2,y+.5);g.beginPath();g.moveTo(c0[0],c0[1]);g.lineTo(c0[0]+14*z,c0[1]+3*z);g.stroke()}
    else if(q==='m'||q==='h'){g.fillStyle='rgba(0,0,0,.06)';g.fill()}}
  /* scorches */
  decals=decals.filter(d=>(d.t+=.016)<40);for(const d of decals){const[x,y]=toScr(d.x,d.y);g.fillStyle=`rgba(10,8,6,${.5*(1-d.t/40)})`;g.beginPath();g.ellipse(x,y,d.r*TW*.5*z,d.r*TH*.5*z,0,0,TAU);g.fill()}
  /* trenches lie flat on the ground */
  const x_=S.c[idx];for(const bl of x_.blds)if(bl.b==='trench'){const p=toScr(bl.x+.5,bl.y+.5),s=z;g.strokeStyle='#3a2a1a';g.lineWidth=5*s;g.lineCap='round';g.lineJoin='round';g.beginPath();
    for(let k=-3;k<=3;k++){const ox=k*.13,oy=(k%2?.13:-.13);const q=toScr(bl.x+.5+ox+oy*.0,bl.y+.5+oy);k===-3?g.moveTo(q[0],q[1]):g.lineTo(q[0],q[1])}g.stroke();
    g.strokeStyle=`rgba(190,150,100,${.4+.6*bl.hp})`;g.lineWidth=2.4*s;g.stroke();g.fillStyle='#b7a27a';for(let k=-3;k<=3;k+=2){const q=toScr(bl.x+.5+k*.13,bl.y+.5+(k%2?.13:-.13)-.12);g.beginPath();g.arc(q[0],q[1],2.2*s,0,TAU);g.fill()}
    if(bl.hp<.99)bar(p[0],p[1]-6*s,bl.hp)}
}
function bar(x,y,v,w=30){const z=cam.z;w*=z;g.fillStyle='rgba(5,10,16,.8)';g.fillRect(x-w/2-1,y-3,w+2,5.5);g.fillStyle=v>.6?'#6fe89a':v>.3?'#ffd35c':'#ff6b6b';g.fillRect(x-w/2,y-2,w*Math.max(0,v),3.5)}
function iBox(p,w,d,h,c1,c2,c3){const z=cam.z,o=(a,b)=>[p[0]+(a-b)*TW/2*z,p[1]+(a+b)*TH/2*z],A=o(-w/2,-d/2),B=o(w/2,-d/2),Cc=o(w/2,d/2),D=o(-w/2,d/2),hh=h*z,up=q=>[q[0],q[1]-hh];
  g.fillStyle=c3;g.beginPath();g.moveTo(B[0],B[1]);g.lineTo(Cc[0],Cc[1]);g.lineTo(up(Cc)[0],up(Cc)[1]);g.lineTo(up(B)[0],up(B)[1]);g.fill();
  g.fillStyle=c2;g.beginPath();g.moveTo(D[0],D[1]);g.lineTo(Cc[0],Cc[1]);g.lineTo(up(Cc)[0],up(Cc)[1]);g.lineTo(up(D)[0],up(D)[1]);g.fill();
  g.fillStyle=c1;g.beginPath();g.moveTo(up(A)[0],up(A)[1]);g.lineTo(up(B)[0],up(B)[1]);g.lineTo(up(Cc)[0],up(Cc)[1]);g.lineTo(up(D)[0],up(D)[1]);g.fill();return up}
function drawTree(o){const[x,y]=toScr(o.x,o.y),s=o.s*cam.z*13;g.fillStyle='rgba(0,0,0,.22)';g.beginPath();g.ellipse(x+s*.3,y,s*.7,s*.28,0,0,TAU);g.fill();g.fillStyle='#4a3524';g.fillRect(x-s*.09,y-s*.5,s*.18,s*.5);
  for(let k=0;k<3;k++){g.fillStyle=o.w?(k?'#dfe9ef':'#cbd9e0'):['#2f5f33','#3b7340','#4a8a4c'][k];g.beginPath();g.moveTo(x,y-s*(1.7+k*.45)+k*s*.4);g.lineTo(x-s*(.75-k*.15),y-s*(.5+k*.55));g.lineTo(x+s*(.75-k*.15),y-s*(.5+k*.55));g.closePath();g.fill()}}
function drawMtn(o){const[x,y]=toScr(o.x,o.y),s=o.s*cam.z*34;g.fillStyle='rgba(0,0,0,.25)';g.beginPath();g.ellipse(x+s*.25,y+s*.05,s*.85,s*.3,0,0,TAU);g.fill();
  g.fillStyle='#8d8f95';g.beginPath();g.moveTo(x,y-s*1.2);g.lineTo(x-s*.85,y+s*.1);g.lineTo(x+s*.05,y+s*.3);g.closePath();g.fill();g.fillStyle='#5a5c63';g.beginPath();g.moveTo(x,y-s*1.2);g.lineTo(x+s*.85,y+s*.1);g.lineTo(x+s*.05,y+s*.3);g.closePath();g.fill();
  g.fillStyle='#fff';g.beginPath();g.moveTo(x,y-s*1.2);g.lineTo(x-s*.3,y-s*.78);g.lineTo(x-s*.1,y-s*.84);g.lineTo(x+s*.05,y-s*.68);g.lineTo(x+s*.3,y-s*.8);g.closePath();g.fill()}
function drawHill(o){const[x,y]=toScr(o.x,o.y),s=cam.z*30;const gr=g.createRadialGradient(x-s*.2,y-s*.3,2,x,y,s*.7);gr.addColorStop(0,o.w?'#eef3f6':'#aab665');gr.addColorStop(1,o.w?'#c7d6de':'#7c8a46');g.fillStyle=gr;g.beginPath();g.ellipse(x,y-s*.12,s*.62,s*.34,0,0,TAU);g.fill()}
function drawBush(o){const[x,y]=toScr(o.x,o.y),s=cam.z*6;g.fillStyle='#3f7a40';g.beginPath();g.arc(x,y-s*.4,s*.7,0,TAU);g.fill();g.fillStyle='#4f9150';g.beginPath();g.arc(x+s*.3,y-s*.6,s*.45,0,TAU);g.fill()}
function drawBld(bl,t,ghost){const p=toScr(bl.x+.5,bl.y+.5),z=cam.z,hp=bl.hp??1,dark=1-(1-hp)*.45,col_=(h)=>col(h,dark);
  if(ghost)g.globalAlpha=.55;
  g.fillStyle='rgba(0,0,0,.25)';g.beginPath();g.ellipse(p[0]+4*z,p[1]+2*z,26*z,11*z,0,0,TAU);g.fill();
  if(bl.b==='fac'){iBox(p,.74,.6,24,col_('#8a929c'),col_('#5d6570'),col_('#434a54'));
    const top=iBox([p[0]-8*z,p[1]+6*z],.34,.34,34,col_('#a2a9b2'),col_('#6c7580'),col_('#4d5560'));
    iBox([p[0]+10*z,p[1]-6*z],.14,.14,46,col_('#6a5a54'),col_('#4a3e3a'),col_('#352c29'));
    for(let k=0;k<5;k++){const m=(t*.4+k/5+bl.x*.13)%1;blob(SMOKE,p[0]+10*z+m*18*z,p[1]-6*z-46*z-m*46*z,(5+m*14)*z,.7*(1-m))}
    g.fillStyle='#ffc34d';g.fillRect(p[0]-14*z,p[1]-6*z,5*z,4*z);g.fillRect(p[0]-5*z,p[1]-2*z,5*z,4*z)}
  else if(bl.b==='infra'){iBox(p,.55,.55,12,col_('#c9b08a'),col_('#a28a64'),col_('#7f6c4e'));
    g.strokeStyle=col_('#d7dde4');g.lineWidth=2*z;g.beginPath();g.moveTo(p[0]-7*z,p[1]-10*z);g.lineTo(p[0],p[1]-48*z);g.lineTo(p[0]+7*z,p[1]-10*z);g.moveTo(p[0]-4*z,p[1]-26*z);g.lineTo(p[0]+4*z,p[1]-26*z);g.stroke();
    const on=Math.sin(t*4+bl.x)>0;blob(on?'255,70,70':'120,30,30',p[0],p[1]-50*z,6*z,on?1:.5);g.fillStyle=on?'#ff5a5a':'#6a2020';g.beginPath();g.arc(p[0],p[1]-49*z,2*z,0,TAU);g.fill()}
  else if(bl.b==='fort'){const st=col_('#b9b2a4'),sd=col_('#8f897c'),sr=col_('#6e695f');iBox(p,.92,.92,22,st,sd,sr);
    for(const[a,b]of[[-.4,-.4],[.4,-.4],[.4,.4],[-.4,.4]]){const q=[p[0]+(a-b)*TW/2*z*1,p[1]+(a+b)*TH/2*z*1];iBox(q,.26,.26,32,col_('#c9c2b4'),col_('#9a9486'),col_('#77726a'))}
    const[fx_,fy_]=[p[0],p[1]-36*z];g.strokeStyle='#e8edf3';g.lineWidth=1.6*z;g.beginPath();g.moveTo(fx_,fy_);g.lineTo(fx_,fy_-18*z);g.stroke();
    g.fillStyle=C.S().P[C.S().c[idx].o]?.color||'#ccc';g.beginPath();for(let k=0;k<=6;k++)g.lineTo(fx_+k/6*14*z,fy_-18*z+Math.sin(t*5-k)*1.6*z);for(let k=6;k>=0;k--)g.lineTo(fx_+k/6*14*z,fy_-8*z+Math.sin(t*5-k)*1.6*z);g.fill()}
  if(hp<.45){for(let k=0;k<4;k++){const m=(t*.8+k/4+bl.y*.3)%1;blob(FIRE,p[0]+(k-1.5)*7*z,p[1]-14*z-m*22*z,(4+m*6)*z,.9*(1-m));blob(SMOKE,p[0]+(k-1.5)*6*z,p[1]-26*z-m*40*z,(6+m*12)*z,.6*(1-m))}}
  g.globalAlpha=1;
  if(!ghost&&hp<.995)bar(p[0],p[1]-(bl.b==='fac'?54:bl.b==='fort'?46:28)*z,hp,30)}
function drawEnt(e,t){if(Number.isNaN(e.x)||e.hide)return;const air=e.air,k=e.kind,color=colorOf(e.side),z=cam.z;let alt=air?44+Math.sin(t*1.5+e.ph)*4:0;
  let[sx,sy]=toScr(e.x,e.y,alt);const size=({tank:34,art:34,navy:44,sub:36,bmb:40,jet:32,drone:28}[k]||26)*z*(1+(air?.1:0));
  let a=1;if(e.dying){a=1-e.dying/.6;if(a<=0)return}g.globalAlpha=a;
  const[gx,gy]=toScr(e.x,e.y);g.fillStyle='rgba(0,0,0,.3)';g.beginPath();g.ellipse(gx+(air?10*z:0),gy+size*.34+(air?8*z:0),size*.42,size*.14,0,0,TAU);g.fill();
  if(sel.has(e)||e.sq){g.save();g.lineWidth=2*z;g.strokeStyle=sel.has(e)?'#fff':SQC[e.sq]||'#fff';g.globalAlpha=a*(sel.has(e)?.95:.6);g.beginPath();g.ellipse(gx,gy+size*.34,size*.5,size*.19,0,0,TAU);g.stroke();if(e.sq){g.fillStyle=SQC[e.sq];g.globalAlpha=a;g.font=`bold ${Math.max(9,11*z)}px sans-serif`;g.textAlign='center';g.fillText(e.sq,gx,gy-size*.7)}g.restore()}
  if(e.u&&!e.dying){g.save();g.font=`bold ${Math.max(9,10*z)}px sans-serif`;g.textAlign='center';g.fillStyle='#fff';g.strokeStyle='#000';g.lineWidth=3;g.strokeText(e.n,gx,gy+size*.62);g.fillText(e.n,gx,gy+size*.62);g.restore();if(e.hpr<.995)bar(gx,gy-size*.8,Math.max(0,e.hpr),26)}
  else if(sess.b&&!e.dying){const bb=sess.b,r=e.side==='a'?(bb.atk[k]||0)/(bb.atk0[k]||1):(S_().c[idx].u[k]||0)/(bb.d0[k]||1);if(r<.995&&r>=0)bar(gx,gy-size*.8,Math.min(1,r),22)}
  let bob=0;if(k==='inf'||k==='sf'){const mv=Math.hypot(e.vx||0,e.vy||0);bob=Math.abs(Math.sin(t*(mv>.3?9:4)+e.ph))*size*(mv>.3?.14:.05)}else if(!air)bob=Math.sin(t*14+e.ph)*(e.vx||e.vy?.7:.2);
  let rot=0,flip=e.face;if(air){const o=e.orbit||0;rot=o+Math.PI/2;flip=1}
  g.save();g.translate(sx,sy-size*.42-bob);if(rot)g.rotate(rot);if(flip<0)g.scale(-1,1);if(e.dying){g.rotate(e.dying*3*(e.face))}g.drawImage(sprite(k,color),-size/2,-size/2,size,size);g.restore();
  if(e.flash>0){blob(FLASH,sx+e.face*size*.45,sy-size*.5,size*.5,e.flash/.12)}g.globalAlpha=1}

function drawThreats(t){const S=S_(),x=S.c[idx],z=cam.z;
  for(const j of C.MAP[idx].l){const d=dirTo(j),ed=edgeDist(d)+1.6,o=S.c[j].o,mine=!!x.o&&(o===x.o||S.friends(x.o,o||'')),foe=o&&!mine;
    const p1=toScr(CX+d[0]*(ed+1.6),CY+d[1]*(ed+1.6)),p2=toScr(CX+d[0]*ed,CY+d[1]*ed),ang=Math.atan2(p2[1]-p1[1],p2[0]-p1[0]),c=foe?'#ff6b6b':mine?'#6fe89a':'#aebccb',pulse=.5+.5*Math.sin(t*3+j);
    g.save();g.translate(p2[0],p2[1]);g.rotate(ang);g.globalAlpha=.55+.35*pulse;g.fillStyle=c;g.strokeStyle='#07101a';g.lineWidth=2;const L=34*z+8;g.beginPath();g.moveTo(8,0);g.lineTo(-10,-10*z-4);g.lineTo(-10,10*z+4);g.closePath();g.fill();g.stroke();g.restore();
    const lab=`${C.MAP[j].n}${o?' ('+(S.P[o]?.name||'?')+')':''}`,def=defMult(x,idx,j,C.MAP);
    g.font='700 13px "Barlow Condensed",sans-serif';g.textAlign='center';g.lineWidth=3;g.strokeStyle='rgba(4,10,18,.92)';g.strokeText(lab,p1[0],p1[1]-10);g.fillStyle=c;g.fillText(lab,p1[0],p1[1]-10);
    const t2=`defense x${def.toFixed(2)}`;g.strokeText(t2,p1[0],p1[1]+5);g.fillStyle='#fff';g.fillText(t2,p1[0],p1[1]+5)}}

function hud(t){if(mode!=='battle'||!sess.snap)return;const S=S_(),b=sess.b||sess.snap,x=S.c[idx],pa=S.P[b.id],pd=x.o?S.P[x.o]||S.P[b.def]:S.P[b.def];
  const aNow=sess.shown?.a??sumU(b.atk),dNow=sess.shown?.d??sumU(x.u),aMax=Math.max(1,sumU(b.atk0)),dMax=Math.max(1,sumU(b.d0)),mw=Math.min(W*.36,360),cx=W/2;
  g.save();g.textBaseline='middle';
  const side=(left,name,c,v,m,lbl)=>{const x0=left?cx-mw-60:cx+60;g.fillStyle='rgba(5,10,18,.8)';g.fillRect(x0,14,mw,34);g.strokeStyle=c;g.lineWidth=2;g.strokeRect(x0,14,mw,34);
    const bw=(mw-12)*clamp(v/m,0,1);g.fillStyle=c;g.globalAlpha=.85;g.fillRect(left?x0+mw-6-bw:x0+6,36,bw,6);g.globalAlpha=1;
    g.font='800 15px "Barlow Condensed",sans-serif';g.textAlign=left?'right':'left';g.fillStyle='#fff';g.fillText(name,left?x0+mw-8:x0+8,26);g.font='700 13px "Barlow Condensed",sans-serif';g.textAlign=left?'left':'right';g.fillStyle='#cfe0f0';g.fillText(`${lbl} ${fmt(v)}`,left?x0+8:x0+mw-8,26)};
  side(true,(pa?.name||'Attacker'),pa?.color||'#ff6b6b',aNow,aMax,'troops');side(false,(pd?.name||'Defenders'),pd?.color||'#9fb4c4',dNow,dMax,'troops');
  const r=sess.b?sess.b.log.length:RS(),frac=sess.b?clamp((hNow()-(sess.b.next-RD()))/RD(),0,1):1;
  g.fillStyle='rgba(5,10,18,.85)';g.beginPath();g.roundRect(cx-52,10,104,44,10);g.fill();g.strokeStyle='#e8b84a';g.lineWidth=1.6;g.stroke();
  g.fillStyle='#ffd978';g.font='800 14px Cinzel,serif';g.textAlign='center';g.fillText(sess.done?'FINISHED':(sess.b&&sess.b.tb?'LIVE '+Math.floor(sess.b.tb.t)+'s':`ROUND ${Math.min(RS(),r+1)}/${RS()}`),cx,24);
  for(let i=0;i<RS();i++){g.fillStyle=i<r?'#ffd978':'#2a3a4d';g.fillRect(cx-42+i*14.5,36,12,5)}if(!sess.done){g.fillStyle='#ffd97899';g.fillRect(cx-42+Math.min(RS()-1,r)*14.5,36,12*frac,5)}
  const lg=(sess.b||sess.snap).log.slice(-1)[0];if(lg){g.font='700 13px "Barlow Condensed",sans-serif';g.fillStyle='#fff';g.strokeStyle='rgba(4,10,18,.9)';g.lineWidth=3;const s=`last round: attack ${lg.A} vs defense ${lg.D}${lg.out>0?'  (tactic countered their stance +30%)':lg.out<0?'  (their stance stopped the tactic)':''}`;g.strokeText(s,cx,68);g.fillText(s,cx,68)}
  if(banner&&t<banner.until){const k=clamp((banner.until-t)/.5,0,1)*clamp((t-banner.at)*4,0,1);g.globalAlpha=k;g.font='800 56px Cinzel,serif';g.lineWidth=7;g.strokeStyle='rgba(4,10,18,.92)';g.strokeText(banner.text,cx,H*.3);g.fillStyle=banner.color;g.fillText(banner.text,cx,H*.3);g.globalAlpha=1}
  g.restore()}

/* ---------- the frame ---------- */
function frame(now){if(!isOpen)return;requestAnimationFrame(frame);const t=now/1000,dt=Math.min(.05,t-last||.016);last=t;
  const S=S_();if(!S||idx<0)return;
  cam.z+=(goalZ-cam.z)*(1-Math.pow(.002,dt));
  /* has a fight started or finished here? */
  const live=S.battles.find(v=>v.to===idx);
  if(live&&(!sess.b||sess.b.key!==live.key)&&!sess.done){startSession();banner={text:'BATTLE!',color:'#ff6b6b',at:t,until:t+2.2}}
  else if(live){sess.b=live;sess.snap=live;sess.live=true}
  else if(sess.b&&!sess.done){finishSession(t)}
  update(dt,t);render(t,dt);
  if(now-lastHud>250){lastHud=now;refreshPanel()}}
function finishSession(t){const S=S_(),b=sess.b;sess.done=true;sess.live=false;sess.b=null;const e=S.fx.find(v=>v.k==='battle'&&v.key===b.key);sess.res=e||null;
  const me=uid_(),mineIn=e&&(e.by===me||e.vs===me),good=e?(e.by===me?e.won:!e.won):false;
  banner={text:e?(mineIn?(good?(e.by===me?'VICTORY':'DEFENSE HELD'):(e.by===me?'REPELLED':'TERRITORY LOST')):(e.won?'CONQUERED':'REPELLED')):'BATTLE OVER',color:mineIn?(good?'#7dff9a':'#ff6b6b'):'#ffd35c',at:t,until:t+60};
  if(C.sound)C.sound(mineIn?(good?'win':'lose'):'click');
  if(!(b&&b.tb))for(const en of ents)if(en.side==='a'&&e&&!e.won&&!en.dying)kill(en);sig=''}
function tacUpdate(dt,t){const b=sess.b,tb=b.tb,side=mySide(),T=Tactics;
  const seen=side?T.visibleTo(tb,side):null,byId=new Map(ents.map(e=>[e.tid,e]));
  for(const u of tb.units){let e=byId.get(u.id);
    if(!e){e={tid:u.id,side:u.side,kind:u.kind,line:1,x:u.x,y:u.y,home:[u.x,u.y],ph:Math.random()*TAU,cool:0,flash:0,air:false,sea:false,age:0,face:u.side==='d'?1:-1,dying:0};ents.push(e)}
    e.u=u;e.n=u.n;e.sq=u.sq||undefined;e.hpr=u.hp/(u.n0*T.ST[u.kind].hp);e.hide=!!(side&&u.side!==side&&!seen.has(u.id));
    if(u.n<=0){if(!e.dying)e.dying=.001}
    const dx=u.x-e.x,dy=u.y-e.y,d=Math.hypot(dx,dy),k=1-Math.pow(.02,dt);e.vx=d>.03?dx/d*Math.min(d/dt,3):0;e.vy=d>.03?dy/d*Math.min(d/dt,3):0;e.x+=dx*k;e.y+=dy*k;
    const sdx=e.vx-e.vy;if(Math.abs(sdx)>.15)e.face=sdx>0?1:-1;
    e.age+=dt;e.flash=Math.max(0,e.flash-dt);
    /* tracers: fire at the target the engine picked */
    if(u.tgt&&u.n>0&&!e.hide){e.cool-=dt;if(e.cool<=0){const f=byId.get(u.tgt);if(f&&f.u){e.cool=({art:1.4,tank:.9}[u.kind]||.5)*(.7+Math.random()*.6);e.flash=.1;const lob=u.kind==='art';
      shots.push({x0:e.x,y0:e.y,x1:f.x,y1:f.y,h0:lob?10:14,h1:6,t:0,dur:lob?.9:.25,kind:lob?'lob':'bullet',color:u.side==='a'?'#ff9a8a':'#9ad4ff',arc:lob?40:0,big:lob?1.2:.5})}}}}
  for(const e of ents)if(e.dying){e.dying+=dt;if(e.dying>.8){e.gone=true;if(e.kind==='tank'||e.kind==='art')wrecks.push({x:e.x,y:e.y,k:e.kind,t:0})}}
  ents=ents.filter(e=>!e.gone)}
function update(dt,t){const S=S_(),x=S.c[idx],b=sess.b;
  if(b&&b.tb){tacUpdate(dt,t)}else{
  if(!sess.done){
    /* momentum from the last round decides how far the attackers push */
    const lg=(b||sess.snap)&&(b||sess.snap).log.slice(-1)[0];if(lg)sess.mom+=(clamp(lg.A/(lg.A+lg.D||1),0,1)-sess.mom)*dt*.8;
    if(b&&b.log.length!==sess.round){sess.round=b.log.length;banner={text:'ROUND '+b.log.length,color:'#ffd978',at:t,until:t+1.5};sess.relayout=true;if(C.sound)C.sound('alert')}
    if(b){const pv=b.prev,k=clamp((hNow()-pv.h)/RD(),0,1);sess.shown={a:lerp(sumU(pv.a),sumU(b.atk),k),d:lerp(sumU(pv.d),sumU(x.u),k)}}
    /* ents follow the interpolated numbers, not the sudden jump when a round resolves */
    if(b){const k=clamp((hNow()-b.prev.h)/RD(),0,1),mixU=(p,c)=>{const o={};for(const q of KINDS)o[q]=lerp(p[q]||0,c[q]||0,k);return o};const dU=mixU(b.prev.d,x.u),aU=mixU(b.prev.a,b.atk);syncEntsU(dU,aU,b)}
    else syncEnts(null)}
  /* movement */
  const dir=sess.dir;
  for(const e of ents){if(Number.isNaN(e.x))continue;e.age+=dt;if(e.dying){e.dying+=dt;if(e.dying>.6){e.gone=true;if(!e.air&&!e.sea&&(e.kind==='tank'||e.kind==='art'))wrecks.push({x:e.x,y:e.y,k:e.kind,t:0})}continue}
    const hx=Number.isNaN(e.home[0])?e.x:e.home[0],hy=Number.isNaN(e.home[1])?e.y:e.home[1];
    if(e.air){e.orbit=(e.orbit||0)+dt*(e.kind==='jet'?1.2:e.kind==='bmb'?.6:.8);const r=e.kind==='jet'?6:4;const tx=hx+Math.cos(e.orbit)*r*1.3,ty=hy+Math.sin(e.orbit)*r;e.vx=(tx-e.x);e.vy=(ty-e.y);e.x=tx;e.y=ty}
    else{const wob=sess.live&&!e.sea?Math.sin(t*1.7+e.ph)*.22:0,tx=hx+dir[0]*wob,ty=hy+dir[1]*wob,k=1-Math.pow(e.sea?.05:.12,dt),dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy),sp=(e.kind==='tank'?2.3:3.2)*2.6,step=Math.min(d,sp*dt*(1+Math.min(3,d)));
      e.vx=d>.02?dx/d*step/dt:0;e.vy=d>.02?dy/d*step/dt:0;if(d>.02){e.x+=dx/d*step;e.y+=dy/d*step}
      const sdx=(e.vx-e.vy);if(Math.abs(sdx)>.15)e.face=sdx>0?1:-1;else if(sess.live){const sgn=(dir[0]-dir[1])>0?1:-1;e.face=e.side==='d'?sgn:-sgn}}
    e.flash=Math.max(0,e.flash-dt);
    if(sess.live){e.cool-=dt;if(e.cool<=0){const foes=ents.filter(v=>v.side!==e.side&&!v.dying&&!Number.isNaN(v.x)&&!v.gone);
      const rate={inf:.9,sf:.7,tank:2.1,art:2.8,aa:1.2,jet:1.8,bmb:3,drone:2.4,navy:3,sub:3.4}[e.kind]||1.5;e.cool=rate*(.6+Math.random()*.8);
      if(foes.length){const nearest=foes.filter(v=>!v.air).sort((a,c)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(c.x-e.x,c.y-e.y));const tgt=(e.kind==='aa'?foes.filter(v=>v.air)[0]:null)||nearest[Math.floor(Math.random()*Math.min(4,nearest.length))]||foes[0];if(tgt)fire(e,tgt)}}}}
  ents=ents.filter(e=>!e.gone);
  for(const e of ents)e.flash=Math.max(0,e.flash||0);
  }
  /* projectiles */
  shots=shots.filter(s=>{s.t+=dt;if(s.t<0)return true;if(s.t>=s.dur){const big=s.big,air=s.kind==='lob'||s.kind==='bomb';boom(s.x1,s.y1,big*(air?1:.7),0);
    if(s.kind==='bullet'||s.kind==='shell'){if(Math.random()<.55)parts.push({x:s.x1,y:s.y1,z:3,vx:0,vy:0,vz:20,life:.5,age:0,size:3,grow:6,color:DUST,a:.7})}
    /* buildings in the way take a beating when this country is under attack */return false}return true});
  parts=parts.filter(p=>{p.age+=dt;if(p.age>p.life)return false;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vz*=.985;return true});
  wrecks.forEach(w=>w.t+=dt);if(wrecks.length>40)wrecks.shift()}
function syncEntsU(dU,aU,b){const S=S_(),x=S.c[idx];const real={d:x.u,a:b.atk};
  /* sprites for the interpolated counts, never fewer than the real ones */
  const want={d:wanted(dU,sess.ups),a:wanted(aU,sess.ups)};let changed=false;
  for(const side of ['d','a'])for(const k of KINDS){const cur=ents.filter(e=>e.side===side&&e.kind===k&&!e.dying&&!e.dyingSoon),n=want[side][k]||0;
    if(cur.length>n){const e=cur[Math.floor(Math.random()*cur.length)];kill(e);changed=true}
    else if(cur.length<n){spawn(side,k,false);changed=true}}
  const dep=S.c[b.from].dep||{};for(const e of ents){const L=(e.side==='a'?dep:x.dep)?.[e.kind]??LINE[e.kind]??1;if(L!==e.line){e.line=L;changed=true}}
  if(changed||sess.relayout){layout();sess.relayout=false}}

function render(t,dt){const S=S_(),x=S.c[idx];
  g.setTransform(dpr,0,0,dpr,0,0);
  const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0b2a44');bg.addColorStop(1,'#061524');g.fillStyle=bg;g.fillRect(0,0,W,H);
  g.strokeStyle='rgba(130,190,230,.07)';g.lineWidth=1;for(let i=0;i<14;i++){const y=((i/14+t*.01)%1)*H;g.beginPath();for(let q=0;q<=W;q+=24)g.lineTo(q,y+Math.sin(q*.02+t+i)*3);g.stroke()}
  drawGround(t);
  /* objects in depth order */
  const list=[];for(const o of statics)list.push({d:o.x+o.y,f:()=>({tree:drawTree,mtn:drawMtn,hill:drawHill,bush:drawBush}[o.o](o))});
  for(const bl of x.blds)list.push({d:bl.x+bl.y+1,f:()=>drawBld(bl,t)});
  for(const w of wrecks)list.push({d:w.x+w.y-.3,f:()=>{const[sx,sy]=toScr(w.x,w.y);g.fillStyle='rgba(20,18,16,.8)';g.beginPath();g.ellipse(sx,sy,14*cam.z,6*cam.z,0,0,TAU);g.fill();if(w.t<10)for(let k=0;k<2;k++){const m=(t*.5+k/2)%1;blob(SMOKE,sx,sy-8*cam.z-m*30*cam.z,(5+m*9)*cam.z,.6*(1-m)*(1-w.t/10))}}});
  for(const e of ents)list.push({d:e.x+e.y+(e.air?8:0),f:()=>drawEnt(e,t)});
  if(tool&&hoverT&&mode==='base'&&x.o===uid_()&&tool!=='demolish'){const v=tileCheck(hoverT[0],hoverT[1]);if(v.ok)list.push({d:hoverT[0]+hoverT[1]+1.01,f:()=>drawBld({b:tool,x:hoverT[0],y:hoverT[1],hp:1},t,true)})}
  list.sort((a,c)=>a.d-c.d);for(const o of list)o.f();
  if(hoverT&&mode==='base'){drawTile(hoverT[0],hoverT[1],tool&&tool!=='demolish'?(tileCheck(hoverT[0],hoverT[1]).ok?'rgba(111,232,154,.9)':'rgba(255,107,107,.9)'):tool==='demolish'?'rgba(255,170,80,.95)':'rgba(255,255,255,.6)')}
  /* shots and particles */
  for(const s of shots){if(s.t<0)continue;const k=clamp(s.t/s.dur,0,1),x_=lerp(s.x0,s.x1,k),y_=lerp(s.y0,s.y1,k),alt=lerp(s.h0,s.h1,k)+Math.sin(k*Math.PI)*(s.arc||0)*(s.kind==='bomb'?0:1),[sx,sy]=toScr(x_,y_,alt*1);
    if(s.kind==='bullet'){const k2=Math.max(0,k-.35),[ox,oy]=toScr(lerp(s.x0,s.x1,k2),lerp(s.y0,s.y1,k2),lerp(s.h0,s.h1,k2));g.strokeStyle=s.color;g.lineWidth=1.8*cam.z+.5;g.globalAlpha=.95;g.beginPath();g.moveTo(ox,oy);g.lineTo(sx,sy);g.stroke();g.globalAlpha=1}
    else{g.fillStyle=s.kind==='lob'?'#ffe08a':'#ffd35c';g.beginPath();g.arc(sx,sy,(s.kind==='lob'?3.2:s.kind==='bomb'?3.6:2.6)*cam.z+.8,0,TAU);g.fill();blob(s.kind==='bomb'?SMOKE:ASH,sx,sy,5*cam.z,.5);if(s.kind==='rocket')blob(FIRE,sx,sy,6*cam.z,.8)}}
  for(const p of parts){const[sx,sy]=toScr(p.x,p.y,p.z),k=p.age/p.life;blob(p.color,sx,sy,(p.size+p.grow*k)*cam.z,p.a*(1-k))}
  drawThreats(t);
  hud(t);
  /* hint text when nothing is selected */
}
function drawTile(x,y,c){const p=toScr(x,y),r=toScr(x+1,y),s=toScr(x+1,y+1),l=toScr(x,y+1);g.strokeStyle=c;g.lineWidth=2.5;g.fillStyle=c.replace(/[\d.]+\)$/,'.18)');g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(r[0],r[1]);g.lineTo(s[0],s[1]);g.lineTo(l[0],l[1]);g.closePath();g.fill();g.stroke()}

/* ---------- building rules shown to the player ---------- */
function tileCheck(tx,ty,type=tool){const S=S_(),x=S.c[idx],me=S.P[uid_()],d=BLD[type];if(!d)return{ok:false,why:''};
  if(tx<0||ty<0||tx>=BW||ty>=BH)return{ok:false,why:''};const q=tileAt(bm(),tx,ty);
  if(x.blds.some(b=>b.x===tx&&b.y===ty))return{ok:false,why:'Occupied.'};
  if(!d.ok.includes(q))return{ok:false,why:`${d.n} cannot go on ${TNAME[q].toLowerCase()}.`};
  if(x.blds.filter(b=>b.b===type).length>=d.max)return{ok:false,why:`You already have the maximum of ${d.max}.`};
  if(me.money<d.m||me.metal<d.me)return{ok:false,why:`Needs ${d.m} money and ${d.me} metal.`};
  return{ok:true,why:''}}
function tileInfo(tx,ty){const S=S_(),x=S.c[idx],b=bm();if(tx<0||ty<0||tx>=BW||ty>=BH)return'';const q=tileAt(b,tx,ty),own=x.o===uid_();
  const bl=x.blds.find(v=>v.x===tx&&v.y===ty);let h=`<b>${TNAME[q]}</b>`;
  if(bl){const dir=mainThreat();h+=` with a ${BLD[bl.b].n.toLowerCase()} (${Math.round(bl.hp*100)}% health)`;
    if(bl.b==='fac')h+=`<br>Cover from capture: <b>${Math.round(coverOf(x.blds,b,bl,dir)*100)}%</b>. Mountains, water and forts next to it protect it.`;
    else if(bl.b==='fort'||bl.b==='trench'){const e=exposure(tx,ty,dir);h+=`<br>Faces the enemy ${Math.round(e*100)}%. ${TMULT[bl.b][q]>1?'Terrain bonus x'+TMULT[bl.b][q]+'.':''}`}
    return h}
  if(own&&tool&&BLD[tool]){const v=tileCheck(tx,ty);const d=BLD[tool];
    if(!v.ok)return h+`<br><span class="bad">${v.why}</span>`;
    const dir=mainThreat(),ex=Math.round(exposure(tx,ty,dir)*100),nb=C.MAP[idx].l.slice(0,3);
    const tmp={...x,blds:[...x.blds,{b:tool,x:tx,y:ty,hp:1}]};
    if(tool==='fort'||tool==='trench')h+=`<br>Terrain bonus x${TMULT[tool][q]}. Faces the enemy ${ex}%, so ${ex>60?'it blocks them well':'it is too far back to matter much'}.`+nb.map(j=>`<br>vs ${C.MAP[j].n}: x${defMult(x,idx,j,C.MAP).toFixed(2)} to x${defMult(tmp,idx,j,C.MAP).toFixed(2)}`).join('');
    else if(tool==='fac'){const nb_=adjN(tx,ty);h+=`<br>Cover from capture: <b>${Math.round(coverOf(tmp.blds,b,tmp.blds[tmp.blds.length-1],dir)*100)}%</b> (${nb_} natural walls next to it). Build it behind mountains or water, away from the border.`}
    else h+=`<br>Faces the enemy ${ex}%. Keep infrastructure away from the front.`;
    h+=`<br><span class="dim">Cost ${d.m} money, ${d.me} metal</span>`}
  return h}
const adjN=(tx,ty)=>{let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&'mw'.includes(tileAt(bm(),tx+dx,ty+dy)))n++;return n};

/* ---------- panel ---------- */
const btn=(l,o,x='')=>`<button data-o="${esc_(JSON.stringify(o))}" ${x}>${esc_(l)}</button>`;
function panelHTML(){const S=S_(),x=S.c[idx],me=S.P[uid_()],own=x.o===uid_(),see=C.visible(idx),m=C.MAP[idx],b=sess.b||(sess.done?null:null),snapB=sess.snap;let h='';
  h+=`<div class="bh"><b>${esc_(m.n)}</b><span class="dim">${x.o?esc_(S.P[x.o]?.name||'?'):'Unclaimed'}${own?' (you)':''}</span><button data-c="close" class="x" aria-label="Close">✕</button></div>`;
  if(mode==='battle')return h+battlePanel(b,snapB);
  const spyB=x.o&&x.o!==uid_()?`<div class="row">${btn('Send spies ('+100*C_X()+' money)',{k:'spy',who:x.o,op:'scout'})}</div><p class="dim">Spies show their base and troops for 24 hours. Border countries are always visible.</p>`:'';
  if(!see)return h+'<p class="dim">Fog of war. Get a border next to it or send spies to see their base.</p>'+spyB;
  const need=own&&!!me;
  if(need){h+=`<p class="dim">Money ${Math.floor(me.money)}, metal ${Math.floor(me.metal)}. Where you build matters: forts and trenches work best on hills and facing the enemy. Factories survive best behind mountains and water.</p>`;
    h+='<div class="tools">'+Object.entries(BLD).map(([k,d])=>{const n=x.blds.filter(v=>v.b===k).length;return`<button data-tool="${k}" class="${tool===k?'main':''}" ${n>=d.max?'disabled':''}><b>${d.n}</b><small>${n}/${d.max} · ${d.m} money${d.me?', '+d.me+' metal':''}</small></button>`}).join('')+`<button data-tool="demolish" class="${tool==='demolish'?'main':''}"><b>Demolish</b><small>refunds half</small></button></div>`;
    h+='<p class="dim bdesc">'+(tool&&BDESC[tool]?'<b>'+BLD[tool].n+':</b> '+BDESC[tool]:'Pick a building to see what it does.')+'</p>';
    h+='<div id="binfo" class="binfo">'+(tool?'Move over the map to see what each tile is worth.':'Pick a building, then tap a tile.')+'</div>'}
  else h+=`<p class="dim">You are scouting. You can see ${x.blds.length} buildings.</p>`+spyB;
  if(own&&!sess.live)h+=squadsHTML();
  h+='<h4>Defense by direction</h4>'+m.l.map(j=>{const o=S.c[j].o;return`<div class="rowl"><span>${esc_(C.MAP[j].n)}${o?' ('+esc_(S.P[o]?.name||'?')+')':''}</span><b>x${defMult(x,idx,j,C.MAP).toFixed(2)}</b></div>`}).join('')||'<p class="dim">Island: only attackable by sea or air.</p>';
  if(own){h+='<h4>Unit lines</h4><p class="dim">Front line fights first and takes the most losses. Keep artillery, anti-air and planes in the rear.</p>';
    const kinds=KINDS.filter(k=>x.u[k]>0);h+=kinds.length?kinds.map(k=>{const L=x.dep?.[k]??LINE[k]??1;return`<div class="rowl"><span>${icon(k)} ${U[k].n} ${fmt(x.u[k])}</span><span class="seg">${LINENAME.map((n,i)=>btn(['Front','Mid','Rear'][i],{k:'deploy',c:idx,u:k,line:i},L===i?'class="main"':'')).join('')}</span></div>`}).join(''):'<p class="dim">No troops stationed here.</p>';
    h+='<h4>Stance</h4><div class="row">'+Object.entries(STANCE).map(([k,l])=>btn(l,{k:'stance',c:idx,what:k},x.st===k?'class="main"':'')).join('')+'</div>'}
  return h}
function reachFrom(){const S=S_(),me=uid_();return C.MAP.map((m,i)=>i).filter(j=>j!==idx&&S.c[j].o===me&&sumU(S.c[j].u)>0&&[...C.MAP[j].l,...C.MAP[j].s].includes(idx))}
function squadsHTML(){let h='';if(sess.b&&sess.b.tb)return tacHTML();{const m=mine(),kinds=KINDS.filter(k=>m.some(e=>e.kind===k)),cnt=s=>m.filter(e=>e.sq===s).length,sb=(l,a,v,c='')=>`<button data-sq="${a}"${v!==undefined?` data-v="${v}"`:''} ${c}>${l}</button>`;
    h+=`<h4>Squads</h4><p class="dim">Tap your troops on the map to select them (white rings), or use the buttons. Then tap a spot to send them there. Selected: <b>${sel.size}</b>. Squad positions are only on your screen. They don't change how the fight is calculated, except that moving a whole unit type forward or back changes its line.</p>`;
    h+='<div class="row">'+sb('All','all')+sb('Front line','line',0)+sb('Mid','line',1)+sb('Rear','line',2)+sb('None','clear')+'</div>';
    h+='<div class="row">'+kinds.map(k=>sb(U[k].n,'kind',k)).join('')+'</div>';
    h+='<div class="row">'+sb('Half','frac',.5)+sb('A quarter','frac',.25)+sb('Assign A','assign','A')+sb('Assign B','assign','B')+sb('Assign C','assign','C')+'</div>';
    h+='<div class="row">'+['A','B','C'].map(s=>sb(`Squad ${s} (${cnt(s)})`,'pick',s,`style="border-color:${SQC[s]}"`)).join('')+sb('Release selected','free')+sb('Reset all','reset')+'</div>'}
  return h}
function tacHTML(){const m=mine(),kinds=[...new Set(m.map(e=>e.kind))],cnt=s=>m.filter(e=>e.sq===s).length,sb=(l,a,v,c='')=>`<button data-sq="${a}"${v!==undefined?` data-v="${v}"`:''} ${c}>${l}</button>`;
  let h=`<h4>Your troops</h4><p class="dim">Tap a platoon to select it, then tap the map to send it there. Mountains block shots. Units in forest are hidden until an enemy gets within 2 tiles or they fire. Hills give range and cover. Selected: <b>${sel.size}</b>.</p>`;
  h+='<div class="row">'+sb('All','all')+sb('None','clear')+sb('Half','frac',.5)+kinds.map(k=>sb(U[k].n,'kind',k)).join('')+'</div>';
  h+='<div class="row">'+sb('Hold position','stance','hold')+sb('Advance','stance','advance')+sb('Hunt enemies','stance','hunt')+sb('Stop','stop')+'</div>';
  h+='<div class="row">'+['A','B','C'].map(s=>sb(`Assign ${s}`,'assign',s)).join('')+['A','B','C'].map(s=>sb(`Squad ${s} (${cnt(s)})`,'pick',s,`style="border-color:${SQC[s]}"`)).join('')+'</div>';
  return h}
function battlePanel(b,snapB){const S=S_(),me=uid_(),bb=b||snapB;if(!bb)return '';const x=S.c[idx],isA=bb.id===me,isD=x.o===me&&!sess.done,live=!!b;let h='';
  const pa=S.P[bb.id],pd=S.P[bb.def]||S.P[x.o];
  h+=`<p><b style="color:${pa?.color}">${esc_(pa?.name||'?')}</b> attacks <b style="color:${pd?.color||'#aaa'}">${esc_(pd?.name||'defenders')}</b>. ${bb.tb?'Live battle, '+Math.floor(bb.tb.t)+' seconds in.':'Round '+Math.min(RS(),bb.log.length+(live?1:0))+' of '+RS()+'.'}</p>`;
  if(sess.done){const e=sess.res;h+=`<div class="binfo big">${e?(e.won?`${esc_(pa?.name)} conquered ${esc_(C.MAP[idx].n)}.`:`The attack on ${esc_(C.MAP[idx].n)} was repelled.`):'The battle is over.'}</div>`;const r=S.reports.filter(v=>v.ids.includes(bb.id)&&v.lines&&v.t>=bb.start-.01).slice(-1)[0];if(r)h+=`<p class="dim">${r.lines.slice(-4).map(esc_).join('<br>')}</p>`;h+='<div class="row"><button data-c="base" class="main">Back to the base</button></div>';return h}
  if(isA&&live&&bb.tb)h+='<div class="row">'+btn('Retreat now',{k:'retreat',key:bb.key})+'</div>';
  if(isA&&live&&!bb.tb){const lg=bb.log;h+=`<h4>Your orders</h4><p class="dim">The enemy's stance decides what works: Flanking beats Dig in, Blitz beats Mobile reserve, Frontal push beats Counterattack. They can change it too.</p>`;
    h+='<div class="row">'+Object.entries(TACTIC).map(([k,l])=>btn(l,{k:'tactic',key:bb.key,tac:k},bb.tac===k?'class="main"':'')).join('')+'</div>';
    h+='<h4>Focus fire</h4><div class="row">'+[['units','Troops'],['fort','Forts and trenches'],['fac','Factories']].map(([k,l])=>btn(l,{k:'focus',key:bb.key,what:k},bb.focus===k?'class="main"':'')).join('')+'</div><p class="dim">Hitting buildings costs 15% attack power. Artillery and bombers do double damage to forts.</p>';
    h+='<div class="row">'+btn('Retreat now',{k:'retreat',key:bb.key})+'</div>'}
  if(isD&&live&&!bb.tb)h+=`<h4>Your defense</h4><div class="row">${Object.entries(STANCE).map(([k,l])=>btn(l,{k:'stance',c:idx,what:k},x.st===k?'class="main"':'')).join('')}</div><p class="dim">Their tactic is ${TACTIC[bb.tac]}. ${bb.tac==='flank'?'Mobile reserve stops it.':bb.tac==='blitz'?'Counterattack stops it.':'Dig in stops it.'}</p>`;
  if((isA||isD)&&live){const from=isA?C.MAP.map((m,i)=>i).filter(j=>j!==idx&&j!==bb.from&&S.c[j].o===me&&sumU(S.c[j].u)>0&&[...C.MAP[j].l,...C.MAP[j].s].includes(bb.to)):reachFrom();
    h+='<h4>Reinforce</h4>'+(from.length?from.map(j=>`<div class="rowl"><span>${esc_(C.MAP[j].n)}: ${fmt(sumU(S.c[j].u))} troops</span>${btn('Send 70%',{k:'go',from:j,to:idx,u:share(S.c[j].u,.7),tac:bb.tac,mode:isA?'assault':'move'})}</div>`).join(''):'<p class="dim">No other country of yours borders this one with troops to spare. Troops need about '+C.dur(2)+' to arrive.</p>')}
  if(isD&&live&&!bb.tb){h+='<h4>Unit lines</h4>'+KINDS.filter(k=>x.u[k]>0).map(k=>{const L=x.dep?.[k]??LINE[k]??1;return`<div class="rowl"><span>${icon(k)} ${U[k].n} ${fmt(x.u[k])}</span><span class="seg">${['Front','Mid','Rear'].map((n,i)=>btn(n,{k:'deploy',c:idx,u:k,line:i},L===i?'class="main"':'')).join('')}</span></div>`}).join('')}
  if((isA||isD)&&live)h+=squadsHTML();
  if(!isA&&!isD)h+='<p class="dim">You are watching. Allies can send reinforcements by moving troops here.</p>';
  h+=`<h4>Forces now</h4><p class="dim">Attackers: ${KINDS.filter(k=>bb.atk[k]>0).map(k=>U[k].n+' '+Math.floor(bb.atk[k])).join(', ')||'none'}<br>Defenders: ${KINDS.filter(k=>x.u[k]>0).map(k=>U[k].n+' '+Math.floor(x.u[k])).join(', ')||'none'}</p>`;
  return h}
const share=(u,f)=>{const o={};for(const k of MOBILE){const n=Math.floor((u[k]||0)*(k==='aa'?0:f));if(n>0)o[k]=n}return o};
function refreshPanel(){if(!panel)return;const S=S_();if(!S)return;const x=S.c[idx],me=S.P[uid_()],b=sess&&(sess.b||sess.snap);
  const s=JSON.stringify([sqv,sel.size,idx,mode,tool,sess&&sess.done,b&&[b.key,b.tac,b.focus,b.log.length],x.st,x.dep,x.blds.map(v=>[v.b,v.x,v.y,Math.round(v.hp*20)]),me&&[Math.floor(me.money/10),Math.floor(me.metal/10)],C.visible(idx),x.o,Object.entries(x.u).map(([k,v])=>k+Math.floor(v/(isOpen&&mode==='battle'?1:5)))]);
  if(s===sig)return;sig=s;const keep=panel.scrollTop;panel.innerHTML=panelHTML();panel.scrollTop=keep;info=panel.querySelector('#binfo');if(info&&hoverT)info.innerHTML=tileInfo(...hoverT)}
function topbar(){return ''}

/* ---------- input ---------- */
function bindInput(){
  cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top,before=toGrid(sx,sy);goalZ=clamp(goalZ*Math.exp(-e.deltaY*.0015),.3,3);cam.z=goalZ;const[a,b]=iso(...before);cam.x=a-(sx-W/2)/cam.z;cam.y=b-(sy-H/2)/cam.z},{passive:false});
  cv.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);moved=pts.size>1?99:0;try{cv.setPointerCapture(e.pointerId)}catch(x){}});
  cv.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId),r=cv.getBoundingClientRect();
    if(!p){if(e.pointerType==='mouse')setHover(toGrid(e.clientX-r.left,e.clientY-r.top));return}
    const dx=e.clientX-p[0],dy=e.clientY-p[1];
    if(pts.size===2){const o=[...pts].find(q=>q[0]!==e.pointerId)[1],was=Math.hypot(p[0]-o[0],p[1]-o[1]),is=Math.hypot(e.clientX-o[0],e.clientY-o[1]);if(was&&is){goalZ=clamp(goalZ*is/was,.3,3);cam.z=goalZ}}
    else{cam.x-=dx/cam.z;cam.y-=dy/cam.z;moved+=Math.abs(dx)+Math.abs(dy)}
    pts.set(e.pointerId,[e.clientX,e.clientY])});
  cv.addEventListener('pointerup',e=>{pts.delete(e.pointerId);if(moved<8&&!pts.size){const r=cv.getBoundingClientRect(),gp=toGrid(e.clientX-r.left,e.clientY-r.top),tx=Math.floor(gp[0]),ty=Math.floor(gp[1]);if(mode==='battle'){if(squadClick(gp))refreshPanel()}else{const inb=tx>=0&&ty>=0&&tx<BW&&ty<BH;if(!tool&&inb&&mySide()&&squadClick(gp))refreshPanel();else click(tx,ty,e.pointerType)}}});
  cv.addEventListener('pointercancel',e=>pts.delete(e.pointerId));
  cv.addEventListener('pointerleave',()=>{hoverT=null;if(info)info.innerHTML=tool?'Move over the map to see what each tile is worth.':''});
  panel.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
    if(b.dataset.sq){squadAct(b.dataset.sq,b.dataset.v);refreshPanel()}
    else if(b.dataset.tool){tool=tool===b.dataset.tool?null:b.dataset.tool;armed=null;sig='';refreshPanel()}
    else if(b.dataset.o){C.order(JSON.parse(b.dataset.o))}
    else if(b.dataset.c==='close')close();
    else if(b.dataset.c==='base'){startSession();mode='base';sess.live=false;sig='';refreshPanel()}});
  addEventListener('keydown',e=>{if(!isOpen)return;if(e.key==='Escape')close();const k={1:'fac',2:'infra',3:'fort',4:'trench',5:'demolish'}[e.key];if(k&&mode==='base'){tool=tool===k?null:k;sig='';refreshPanel()}});
  root.querySelector('#bzi').onclick=()=>goalZ=clamp(goalZ*1.3,.3,3);root.querySelector('#bzo').onclick=()=>goalZ=clamp(goalZ/1.3,.3,3);root.querySelector('#bfit').onclick=fit}
function setHover(gp){const tx=Math.floor(gp[0]),ty=Math.floor(gp[1]);const ok=tx>=0&&ty>=0&&tx<BW&&ty<BH;const n=ok?[tx,ty]:null;if(!n&&!hoverT)return;if(n&&hoverT&&n[0]===hoverT[0]&&n[1]===hoverT[1])return;hoverT=n;if(info)info.innerHTML=n?tileInfo(tx,ty):''}
function click(tx,ty,type){if(mode!=='base'||tx<0||ty<0||tx>=BW||ty>=BH)return;const S=S_(),x=S.c[idx];hoverT=[tx,ty];if(info)info.innerHTML=tileInfo(tx,ty);
  if(x.o!==uid_()||!tool)return;
  if(type!=='mouse'&&!(armed&&armed[0]===tx&&armed[1]===ty)){armed=[tx,ty];if(info)info.innerHTML+='<br><b>Tap again to confirm.</b>';return}
  armed=null;
  if(tool==='demolish'){if(x.blds.some(b=>b.x===tx&&b.y===ty))C.order({k:'demolish',c:idx,tx,ty});return}
  if(tileCheck(tx,ty).ok)C.order({k:'improve',c:idx,what:tool,tx,ty})}

/* ---------- open and close ---------- */
function resize(){const r=wrap.getBoundingClientRect();W=Math.max(2,r.width);H=Math.max(2,r.height);dpr=Math.min(devicePixelRatio||1,1.5);cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);if(isOpen&&!pts.size)fit()}
function init(ctx){C=ctx;root=document.createElement('div');root.id='base';root.hidden=true;
  root.innerHTML='<div id="bwrap"><canvas id="bcv"></canvas><div id="bctl"><button id="bzi" aria-label="Zoom in">+</button><button id="bzo" aria-label="Zoom out">−</button><button id="bfit" aria-label="Reset view">⌖</button></div></div><div id="bpanel"></div>';
  document.body.append(root);wrap=root.querySelector('#bwrap');cv=root.querySelector('#bcv');g=cv.getContext('2d');panel=root.querySelector('#bpanel');bindInput();new ResizeObserver(()=>{if(isOpen)resize()}).observe(wrap)}
function open(i){if(!C)return;idx=i;isOpen=true;root.hidden=false;tool=null;hoverT=null;armed=null;banner=null;Gfx.pause(true);resize();startSession();last=performance.now()/1000;requestAnimationFrame(frame);sig='';refreshPanel();document.body.classList.add('inbase')}
function close(){isOpen=false;root.hidden=true;Gfx.pause(false);document.body.classList.remove('inbase')}
return{init,open,close,get isOpen(){return isOpen},get idx(){return idx},get mode(){return mode}};
})();
