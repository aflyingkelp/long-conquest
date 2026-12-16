/* Long Conquest map renderer: WebGL ocean, cached terrain, and a live layer for armies, weather and effects.
   It only draws. The rules live in engine.js. */
const Gfx=(()=>{
const DBG=window.DBG={};let lvl=2,paused=false,ema=16,slow=0;
const WS=()=>lvl>=2?.8:lvl===1?.6:.45;
const WW=1000,WH=560,TAU=Math.PI*2,SHORT={'United States of America':'United States'};
const box=document.getElementById('mapbox');
const cv=id=>document.getElementById(id);
const water=cv('water'),land=cv('land'),live=cv('live'),lx=land.getContext('2d'),fx=live.getContext('2d');
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,smooth=t=>t*t*(3-2*t);
const rnd2=(a,b=0)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s)};
const store={get(k){try{return localStorage.getItem('lc-'+k)}catch(e){return null}},set(k,v){try{localStorage.setItem('lc-'+k,v)}catch(e){}}};
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const opts={weather:true,night:true,clouds:!calm,names:true,sound:store.get('sound')!=='off',quality:store.get('quality')||(calm?'low':'high')};
for(const k of ['weather','night','clouds','names']){const v=store.get(k);if(v!==null)opts[k]=v==='1'}

/* geometry */
const paths=GEO.detail.map(d=>new Path2D(d));
const allLand=new Path2D();paths.forEach(p=>allLand.addPath(p));allLand.addPath(new Path2D(GEO.extra));
const icePath=new Path2D(GEO.ice),lakePath=new Path2D(GEO.lakes),riverPath=new Path2D(GEO.rivers),spherePath=new Path2D(GEO.sphere),gratPath=new Path2D(GEO.grat);
const borderPaths=Object.entries(GEO.borders).map(([k,d])=>{const[i,j]=k.split('-').map(Number);return{i,j,p:new Path2D(d),d}});
const iconPaths={};for(const k in ICONS)iconPaths[k]=new Path2D(ICONS[k]);
/* every country as parsed rings: used for fast hit tests and for cheap simplified outlines */
const parseRings=d=>{const out=[];for(const part of d.split('M')){if(!part)continue;const n=part.match(/-?\d+(\.\d+)?/g);if(!n||n.length<4)continue;const a=new Float32Array(n.length);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(let k=0;k<n.length;k+=2){const x=a[k]=+n[k],y=a[k+1]=+n[k+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}out.push({a,b:[x0,y0,x1,y1],area:(x1-x0)*(y1-y0)})}return out};
const rings=GEO.detail.map(parseRings);
/* bounding box of each country's largest piece (used for labels and fly-to) and of the whole country (used for culling) */
const bbox=rings.map((rs,i)=>{let best=null;for(const r of rs)if(!best||r.area>best[4])best=[...r.b,r.area];return best||[MAP[i].c[0]-1,MAP[i].c[1]-1,MAP[i].c[0]+1,MAP[i].c[1]+1,4]});
const wbox=rings.map((rs,i)=>{if(!rs.length)return bbox[i];const b=[1e9,1e9,-1e9,-1e9];for(const r of rs){b[0]=Math.min(b[0],r.b[0]);b[1]=Math.min(b[1],r.b[1]);b[2]=Math.max(b[2],r.b[2]);b[3]=Math.max(b[3],r.b[3])}return b});
function dp(a,tol){const n=a.length/2;if(n<8)return a;const keep=new Uint8Array(n);keep[0]=keep[n-1]=1;const st=[[0,n-1]],t2=tol*tol;
  while(st.length){const[s,e]=st.pop();let md=0,mi=-1;const ax=a[s*2],ay=a[s*2+1],bx=a[e*2],by=a[e*2+1],dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;
    for(let k=s+1;k<e;k++){const px=a[k*2]-ax,py=a[k*2+1]-ay;let d;if(!l2)d=px*px+py*py;else{const u=Math.max(0,Math.min(1,(px*dx+py*dy)/l2)),qx=px-u*dx,qy=py-u*dy;d=qx*qx+qy*qy}if(d>md){md=d;mi=k}}
    if(md>t2&&mi>0){keep[mi]=1;st.push([s,mi],[mi,e])}}
  const o=[];for(let k=0;k<n;k++)if(keep[k])o.push(a[k*2],a[k*2+1]);return o}
const toPath=(rs,tol,close)=>{const p=new Path2D;for(const r of rs){const o=dp(r.a,tol);p.moveTo(o[0],o[1]);for(let k=2;k<o.length;k+=2)p.lineTo(o[k],o[k+1]);if(close)p.closePath()}return p};
const TOLS=[.5,.2,.08,.03],lodOf=z=>z<2?0:z<5?1:z<12?2:3,simpCache=new Map;
const simp=(i,z)=>{const L=lodOf(z),key=i*4+L;let p=simpCache.get(key);if(!p){p=toPath(rings[i],TOLS[L],true);simpCache.set(key,p)}return p};
const borderRings=borderPaths.map(b=>parseRings(b.d));
const simpBorder=(n,z)=>{const L=lodOf(z),key=-1-(n*4+L);let p=simpCache.get(key);if(!p){p=toPath(borderRings[n],TOLS[L],false);simpCache.set(key,p)}return p};
const borderPts=borderRings.map(rs=>{const o=[];for(const r of rs)for(let k=0;k<r.a.length;k+=2)o.push(r.a[k],r.a[k+1]);return o});
const inRing=(a,x,y)=>{let c=false;for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){const yi=a[i+1],yj=a[j+1];if((yi>y)!==(yj>y)&&x<(a[j]-a[i])*(y-yi)/(yj-yi)+a[i])c=!c}return c};
function hitCountry(x,y){for(let i=0;i<rings.length;i++){const w=wbox[i];if(x<w[0]||x>w[2]||y<w[1]||y>w[3])continue;let c=false;for(const r of rings[i]){const b=r.b;if(x<b[0]||x>b[2]||y<b[1]||y>b[3])continue;if(inRing(r.a,x,y))c=!c}if(c)return i}return -1}
const bySize=MAP.map((m,i)=>i).sort((a,b)=>bbox[b][4]-bbox[a][4]);
/* projection, the same Natural Earth maths the art was built with */
function project(lon,lat){const l=lon*Math.PI/180,p=lat*Math.PI/180,p2=p*p,p4=p2*p2;
  return[GEO.proj.x+GEO.proj.k*l*(0.8707-0.131979*p2+p4*(-0.013791+p4*(0.003971*p2-0.001529*p4))),
         GEO.proj.y-GEO.proj.k*p*(1.007226+p2*(0.015085+p4*(-0.044475+0.028874*p2-0.005916*p4)))]}
function unproject(X,Y){const x=(X-GEO.proj.x)/GEO.proj.k,y=(GEO.proj.y-Y)/GEO.proj.k;let p=y;
  for(let n=0;n<8;n++){const p2=p*p,p4=p2*p2;p-=(p*(1.007226+p2*(0.015085+p4*(-0.044475+0.028874*p2-0.005916*p4)))-y)/(1.007226+p2*(0.045255+p4*(-0.311325+0.259866*p2-0.06508*p4)));p=clamp(p,-1.6,1.6)}
  const p2=p*p,p4=p2*p2,l=x/(0.8707-0.131979*p2+p4*(-0.013791+p4*(0.003971*p2-0.001529*p4)));
  return[l*180/Math.PI,p*180/Math.PI,Math.abs(l)<=Math.PI&&Math.abs(y)<=1.4224]}

/* art */
const img=src=>{const i=new Image;i.onload=()=>{i.ready=true;dirty=true;if(src.includes('water'))initWater(i)};i.src=src;return i};
let dirty=true,waterData=null;
const terrain=img('art/terrain.jpg'),night=img('art/night.jpg');

/* camera: centre in map units and screen pixels per unit */
let W=1,Hh=1,dpr=1,cam={x:500,y:285,z:1},goal={x:500,y:285,z:1},vel={x:0,y:0},first=true;
const minZ=()=>Math.min(W/1006,Hh/528),maxZ=()=>Math.max(W,Hh)/55;
function limit(c){c.z=clamp(c.z,minZ(),maxZ());const hw=W/c.z/2,hh=Hh/c.z/2;
  c.x=hw*2>=1004?500:clamp(c.x,hw-2,1002-hw);c.y=hh*2>=524?287:clamp(c.y,hh+24,550-hh);return c}
const toScreen=(x,y)=>[(x-cam.x)*cam.z+W/2,(y-cam.y)*cam.z+Hh/2];
const toWorld=(sx,sy)=>[(sx-W/2)/cam.z+cam.x,(sy-Hh/2)/cam.z+cam.y];
function resize(){const r=box.getBoundingClientRect();if(!r.width)return false;
  W=r.width;Hh=r.height;dpr=Math.min(devicePixelRatio||1,opts.quality==='high'?1.5:1);
  for(const c of [live]){c.width=Math.round(W*dpr);c.height=Math.round(Hh*dpr)}
  water.width=Math.round(W*WS());water.height=Math.round(Hh*WS());
  if(first){goal.z=W<700?Math.max(minZ(),Hh/520):minZ();goal.x=W<700?520:500;limit(goal);cam={...goal};first=false}
  limit(goal);dirty=true;return true}
new ResizeObserver(resize).observe(box);
function fly(i,z){const b=bbox[i],fit=Math.min(W/Math.max(40,(b[2]-b[0])*3),Hh/Math.max(30,(b[3]-b[1])*3));
  goal.x=MAP[i].c[0];goal.y=MAP[i].c[1];goal.z=z||clamp(fit,minZ()*2.2,maxZ()*.7);vel.x=vel.y=0;limit(goal)}
function look(x,y){goal.x=x;goal.y=y;goal.z=Math.max(goal.z,minZ()*5);vel.x=vel.y=0;limit(goal)}
function zoomAt(k,sx=W/2,sy=Hh/2){const before=[(sx-W/2)/goal.z+goal.x,(sy-Hh/2)/goal.z+goal.y];goal.z=clamp(goal.z*k,minZ(),maxZ());
  goal.x=before[0]-(sx-W/2)/goal.z;goal.y=before[1]-(sy-Hh/2)/goal.z;limit(goal)}

/* input */
let pendHover=null;const pts=new Map;let moved=0,lastMove=0,hover=-1,onTap=()=>{},dragging=false;
function countryAt(sx,sy){const[x,y]=toWorld(sx,sy);
  {const h=hitCountry(x,y);if(h>=0)return h}
  let best=-1,d=14/cam.z;MAP.forEach((m,i)=>{const v=Math.hypot(m.c[0]-x,m.c[1]-y);if(v<d){d=v;best=i}});return best}
const local=e=>{const r=box.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
live.addEventListener('wheel',e=>{e.preventDefault();zoomAt(Math.exp(-e.deltaY*.0016),...local(e))},{passive:false});
live.onpointerdown=e=>{audio();pts.set(e.pointerId,local(e));moved=pts.size===1?0:99;vel.x=vel.y=0;dragging=true;goal={...cam};try{live.setPointerCapture(e.pointerId)}catch(x){}};
live.onpointermove=e=>{const p=pts.get(e.pointerId),n=local(e);
  if(!p){if(e.pointerType==='mouse')pendHover=n;return}
  const dx=n[0]-p[0],dy=n[1]-p[1];
  if(pts.size===2){const o=[...pts].find(q=>q[0]!==e.pointerId)[1],was=Math.hypot(p[0]-o[0],p[1]-o[1]),is=Math.hypot(n[0]-o[0],n[1]-o[1]);
    if(was&&is){zoomAt(is/was,(n[0]+o[0])/2,(n[1]+o[1])/2);cam={...goal}}}
  else{goal.x-=dx/cam.z;goal.y-=dy/cam.z;limit(goal);cam={...goal};const now=performance.now(),dt=Math.max(8,now-lastMove);lastMove=now;vel.x=-dx/cam.z/dt*16;vel.y=-dy/cam.z/dt*16;moved+=Math.abs(dx)+Math.abs(dy)}
  pts.set(e.pointerId,n)};
live.onpointerup=e=>{pts.delete(e.pointerId);if(!pts.size){dragging=false;if(moved<8){vel.x=vel.y=0;const i=countryAt(...local(e));if(i>=0)onTap(i)}else if(performance.now()-lastMove>80)vel.x=vel.y=0}};
live.onpointercancel=e=>{pts.delete(e.pointerId);dragging=pts.size>0};
live.onpointerleave=()=>{hover=-1;pendHover=null};
live.ondblclick=e=>zoomAt(2,...local(e));

/* ---------- ocean (WebGL) ---------- */
let gl=null,uni={},waterReady=false;
function initWater(image){
  const d=make(image.width,image.height),dx=d.getContext('2d',{willReadFrequently:true});dx.drawImage(image,0,0);
  try{waterData={d:dx.getImageData(0,0,d.width,d.height).data,w:d.width,h:d.height}}catch(e){}
  gl=water.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance'});if(!gl)return;
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o};
  const prog=gl.createProgram();
  gl.attachShader(prog,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,`precision highp float;
uniform vec2 res,cam;uniform float scale,time,detail;uniform vec3 proj;uniform sampler2D data;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float waves(vec2 p){float t=time;
 float h=noise(p*.11+vec2(t*.09,t*.05))*.5+noise(p*.23-vec2(t*.11,-t*.07))*.3;
 h+=(noise(p*.8+vec2(-t*.35,t*.22))*.13+noise(p*2.3+vec2(t*.5,t*.4))*.07)*detail;return h;}
void main(){
 vec2 frag=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
 vec2 w=cam+frag*scale;
 /* where is the edge of the globe on this row */
 float y=(proj.z-w.y)/proj.x,x=(w.x-proj.y)/proj.x,f=y;
 for(int i=0;i<5;i++){float a=f*f,b=a*a;f-=(f*(1.007226+a*(.015085+b*(-.044475+.028874*a-.005916*b)))-y)/(1.007226+a*(.045255+b*(-.311325+.259866*a-.06508*b)));f=clamp(f,-1.5708,1.5708);}
 float a=f*f,b=a*a,xm=3.14159265*(.8707-.131979*a+b*(-.013791+b*(.003971*a-.001529*b)));
 float out_=max(abs(x)-xm,abs(y)-1.4224)*proj.x;
 /* space around the globe */
 vec2 cell=floor(frag/3.);float s=step(.9965,hash(cell));
 vec3 space=vec3(.012,.022,.045)+vec3(.7,.8,1.)*s*(.35+.35*sin(time*2.+hash(cell+3.)*40.));
 space+=vec3(.12,.42,.75)*exp(-max(out_,0.)*.2)*.8;
 vec4 d=texture2D(data,w/vec2(1000.,560.));
 float dist=d.r*d.r*48.;
 vec3 c=mix(vec3(.075,.31,.45),vec3(.032,.17,.35),smoothstep(0.,5.,dist));
 c=mix(c,vec3(.012,.075,.19),smoothstep(5.,40.,dist));
 float e=max(scale*1.5,.25);
 float h=waves(w),hx=waves(w+vec2(e,0.)),hy=waves(w+vec2(0.,e));
 vec3 n=normalize(vec3((h-hx)/e,(h-hy)/e,.55));
 float light=dot(n,normalize(vec3(-.5,-.6,.62)));
 c*=.78+.34*light;
 c+=vec3(.55,.8,.95)*pow(max(light,0.),14.)*.22;
 c+=vec3(.05,.12,.16)*smoothstep(.5,.75,h);
 /* surf rolling toward the shore */
 float wob=noise(w*1.3+time*.25);
 float ring=smoothstep(.72,1.,sin(dist*4.2+time*2.1+wob*3.))*(1.-smoothstep(.4,3.2,dist));
 float shore=1.-smoothstep(.15,.75,dist+wob*.3);
 c=mix(c,vec3(.78,.92,.95),clamp(ring*.5+shore*.65,0.,1.)*(.55+.45*wob));
 float rim=smoothstep(-14.,0.,out_);c=mix(c,vec3(.08,.3,.55),rim*.6);
 gl_FragColor=vec4(mix(c,space,smoothstep(-scale,scale,out_)),1.);
}`));
  gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){console.warn(gl.getProgramInfoLog(prog));gl=null;return}
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image)}catch(e){gl=null;return}
  for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  for(const n of ['res','cam','scale','time','detail','proj'])uni[n]=gl.getUniformLocation(prog,n);
  gl.uniform3f(uni.proj,GEO.proj.k,GEO.proj.x,GEO.proj.y);waterReady=true;
}
const waterImg=img('art/water.png');
function drawWater(t){if(!waterReady)return;
  const s=water.width/W;gl.viewport(0,0,water.width,water.height);
  gl.uniform2f(uni.res,water.width,water.height);gl.uniform2f(uni.cam,cam.x-W/2/cam.z,cam.y-Hh/2/cam.z);
  gl.uniform1f(uni.scale,1/(cam.z*s));gl.uniform1f(uni.time,calm?0:t%10000);gl.uniform1f(uni.detail,clamp((cam.z-1)/4,0,1));
  gl.drawArrays(gl.TRIANGLES,0,3)}

/* ---------- terrain, borders, mountains, labels (cached) ---------- */
const MARGIN=.22;let shot=null,sig='',lastPaint=0;
function paintStatic(){
  const cw=Math.round(W*(1+MARGIN*2)*dpr),ch=Math.round(Hh*(1+MARGIN*2)*dpr);
  if(land.width!==cw||land.height!==ch){land.width=cw;land.height=ch;land.style.width=W*(1+MARGIN*2)+'px';land.style.height=Hh*(1+MARGIN*2)+'px'}
  shot={x:cam.x,y:cam.y,z:cam.z};
  const z=cam.z,k=z*dpr,ox=cw/2-cam.x*k,oy=ch/2-cam.y*k,px=n=>n/z,c=lx;
  const vx0=cam.x-cw/k/2,vx1=cam.x+cw/k/2,vy0=cam.y-ch/k/2,vy1=cam.y+ch/k/2;
  const seen=i=>{const b=bbox[i];return b[2]>vx0&&b[0]<vx1&&b[3]>vy0&&b[1]<vy1};
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cw,ch);c.setTransform(k,0,0,k,ox,oy);c.lineJoin='round';c.lineCap='round';c.imageSmoothingQuality='high';
  /* land: satellite terrain cut to the coastline */
  c.fillStyle='#4d6b45';c.fill(allLand);c.fillStyle='#dfe9ef';c.fill(icePath);
  if(terrain.ready){c.globalCompositeOperation='source-atop';c.drawImage(terrain,0,0,WW,WH);c.globalCompositeOperation='source-over'}
  c.globalCompositeOperation='destination-out';c.fillStyle='rgba(0,0,0,.92)';c.fill(lakePath);c.globalCompositeOperation='source-over';
  c.strokeStyle='rgba(176,222,245,.55)';c.lineWidth=px(.7);c.stroke(lakePath);
  c.strokeStyle='rgba(95,190,235,.75)';c.lineWidth=px(clamp(z*.28,.5,2.6));c.stroke(riverPath);
  if(opts.night&&grid){c.globalCompositeOperation='source-atop';c.drawImage(nightShade,0,0,WW,WH);if(lvl>=1){c.globalAlpha=.8;c.drawImage(lights,0,0,WW,WH);c.globalAlpha=1}c.globalCompositeOperation='source-over'}
  const S=st&&st.S,quiz=st&&st.quiz;
  /* empires */
  if(S&&!quiz){
    S.c.forEach((x,i)=>{if(!x.o||!seen(i))return;const col=S.P[x.o].color;
      c.save();c.clip(paths[i]);c.globalAlpha=.34;c.fillStyle=col;c.fill(paths[i]);
      c.globalAlpha=.5;c.strokeStyle=col;c.lineWidth=px(clamp(z*5,7,20));c.stroke(paths[i]);
      c.globalAlpha=1;c.lineWidth=px(clamp(z*1.6,3,7));c.stroke(paths[i]);c.restore()});
  }
  /* coasts and borders */
  c.strokeStyle='rgba(214,242,255,.5)';c.lineWidth=px(.8);paths.forEach((p,i)=>{if(seen(i))c.stroke(p)});
  for(const b of borderPaths){if(!seen(b.i)&&!seen(b.j))continue;
    const a=S&&!quiz?S.c[b.i].o:null,d=S&&!quiz?S.c[b.j].o:null,edge=a!==d;
    c.strokeStyle=edge?'rgba(5,10,16,.9)':'rgba(8,14,20,.7)';c.lineWidth=px(edge?clamp(z*1.3,2.6,5):clamp(z*.45,1,2.2));c.stroke(b.p);
    c.strokeStyle=edge?'rgba(255,255,255,.85)':'rgba(255,248,225,.45)';c.lineWidth=px(edge?1.1:.55);if(!edge)c.setLineDash([px(4),px(2.5)]);c.stroke(b.p);c.setLineDash([])}
  c.save();c.strokeStyle='rgba(190,225,255,.1)';c.lineWidth=px(.6);c.globalCompositeOperation='destination-over';c.stroke(gratPath);c.restore();
  c.strokeStyle='rgba(140,205,255,.55)';c.lineWidth=px(1.4);c.stroke(spherePath);
  if(opts.night&&grid){c.globalCompositeOperation='destination-over';c.drawImage(nightShade,0,0,WW,WH);c.globalCompositeOperation='source-over'}
  /* text and mountains are laid out in screen pixels */
  c.setTransform(dpr,0,0,dpr,0,0);const sx=x=>(x-cam.x)*z+cw/dpr/2,sy=y=>(y-cam.y)*z+ch/dpr/2,onScreen=(x,y,m=60)=>x>-m&&y>-m&&x<cw/dpr+m&&y<ch/dpr+m;
  drawRanges(c,sx,sy,onScreen,z);
  const taken=[];
  const text=(s,x,y,size,font,fill,{angle=0,space=0,halo='rgba(3,10,18,.8)',force=false}={})=>{
    c.save();c.font=font.replace('#',size.toFixed(1));c.letterSpacing=space+'px';
    const w=c.measureText(s).width,r=[x-w/2,y-size/2,x+w/2,y+size/2];
    if(!force&&taken.some(t=>r[0]<t[2]&&r[2]>t[0]&&r[1]<t[3]&&r[3]>t[1])){c.restore();return}
    taken.push(r);c.translate(x,y);c.rotate(angle*Math.PI/180);c.textAlign='center';c.textBaseline='middle';
    c.lineWidth=3;c.strokeStyle=halo;c.lineJoin='round';c.strokeText(s,0,0);c.fillStyle=fill;c.fillText(s,0,0);c.restore()};
  if(!quiz&&opts.names){
    for(const i of bySize){if(!seen(i))continue;const b=bbox[i],bw=(b[2]-b[0])*z;if(bw<38)continue;
      const size=clamp(bw*.11,9.5,19),x=sx(MAP[i].c[0]),y=sy(MAP[i].c[1])-clamp(z*3,9,26);if(onScreen(x,y))text((SHORT[MAP[i].n]||MAP[i].n).toUpperCase(),x,y,size,'700 #px "Barlow Condensed",sans-serif','#fff',{space:1})}
    for(const l of GEO.labels){const x=sx(l.p[0]),y=sy(l.p[1]);if(!onScreen(x,y,200))continue;const size=clamp(l.s*z*.95,8,l.s*2.6);
      if(l.s*z<4.4)continue;
      if(l.k==='ocean')text(l.n,x,y,size,'600 #px Cinzel,serif','rgba(160,205,240,.62)',{angle:l.a,space:size*.28,halo:'rgba(2,12,28,.35)'});
      else if(l.k==='sea')text(l.n,x,y,size,'italic 600 #px Cinzel,serif','rgba(170,215,240,.7)',{angle:l.a,halo:'rgba(2,12,28,.4)'});
      else if(z>1.3)text(l.n.toUpperCase(),x,y,size*.8,'italic 600 #px "Barlow Condensed",sans-serif',l.k==='desert'?'rgba(255,224,170,.85)':'rgba(186,240,170,.85)',{angle:l.a,space:size*.18})}
  }
  if(!quiz)for(const r of GEO.ranges){const p=r.p;let len=0;for(let i=1;i<p.length;i++)len+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
    const m=Math.max(1,Math.floor(p.length/2)),a=p[m-1],b=p[m],x=sx((a[0]+b[0])/2),y=sy((a[1]+b[1])/2),size=clamp(7+z*1.1,9,15);
    if(!opts.names||!onScreen(x,y)||len*z<r.n.length*size*.55)continue;
    let ang=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;if(ang>90)ang-=180;if(ang<-90)ang+=180;
    text(r.n,x,y+clamp(z*2.2,9,22),size,'italic 700 #px "Barlow Condensed",sans-serif','#ffe9c4',{angle:ang,space:1})}
}
function drawRanges(c,sx,sy,onScreen,z){
  const s=clamp(3+z*.65,4.2,12.5);
  GEO.ranges.forEach((r,n)=>{let carry=0,count=0;
    for(let i=1;i<r.p.length;i++){const ax=sx(r.p[i-1][0]),ay=sy(r.p[i-1][1]),bx=sx(r.p[i][0]),by=sy(r.p[i][1]),len=Math.hypot(bx-ax,by-ay),step=s*.95;
      let d=carry;for(;d<len;d+=step){count++;const t=d/len,j=rnd2(n,count),j2=rnd2(count,n);
        const x=lerp(ax,bx,t)+(j-.5)*s*.8,y=lerp(ay,by,t)+(j2-.5)*s*.8;if(!onScreen(x,y,30))continue;
        const h=s*(.75+j*.55),w=h*1.25;
        c.fillStyle='rgba(0,0,0,.28)';c.beginPath();c.moveTo(x,y-h*.55);c.lineTo(x+w*.95,y+h*.42);c.lineTo(x,y+h*.42);c.fill();
        c.fillStyle='rgba(205,186,152,.92)';c.beginPath();c.moveTo(x,y-h*.6);c.lineTo(x-w*.55,y+h*.4);c.lineTo(x+w*.05,y+h*.4);c.fill();
        c.fillStyle='rgba(82,68,58,.94)';c.beginPath();c.moveTo(x,y-h*.6);c.lineTo(x+w*.55,y+h*.4);c.lineTo(x+w*.05,y+h*.4);c.fill();
        c.fillStyle='rgba(255,255,255,.95)';c.beginPath();c.moveTo(x,y-h*.6);c.lineTo(x-w*.19,y-h*.24);c.lineTo(x-w*.04,y-h*.3);c.lineTo(x+w*.06,y-h*.18);c.lineTo(x+w*.19,y-h*.25);c.fill()}
      carry=d-len}})}
function syncStatic(now){
  let need=dirty||!shot;
  if(shot&&!need){const r=cam.z/shot.z,dx=Math.abs(cam.x-shot.x)*cam.z,dy=Math.abs(cam.y-shot.y)*cam.z,settled=Math.abs(goal.z-cam.z)<cam.z*.002&&Math.abs(goal.x-cam.x)*cam.z<.4&&Math.abs(goal.y-cam.y)*cam.z<.4&&!dragging;
    const off=dx>W*MARGIN*.9||dy>Hh*MARGIN*.9||r<.75||r>1.45;
    need=(off&&now-lastPaint>160)||(settled&&(r!==1||dx>.5||dy>.5))}
  if(need){const t0=performance.now();paintStatic();DBG.lastPaint=Math.round(performance.now()-t0);dirty=false;lastPaint=now}
  const r=cam.z/shot.z,w=W*(1+MARGIN*2),h=Hh*(1+MARGIN*2),x=W/2+(shot.x-cam.x)*cam.z-w*r/2,y=Hh/2+(shot.y-cam.y)*cam.z-h*r/2;
  land.style.transform=`translate(${x}px,${y}px) scale(${r})`}

/* ---------- sound (synthesised, no files) ---------- */
let ac=null,noiseBuf=null,master=null;
function audio(){if(ac||!opts.sound)return;try{ac=new(window.AudioContext||window.webkitAudioContext);master=ac.createGain();master.gain.value=.35;master.connect(ac.destination);
  noiseBuf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}catch(e){ac=null}}
function tone(type,f0,f1,dur,vol,delay=0){const t=ac.currentTime+delay,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g).connect(master);o.start(t);o.stop(t+dur)}
function hiss(f0,f1,dur,vol,delay=0,type='lowpass'){const t=ac.currentTime+delay,s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;b.type=type;
  b.frequency.setValueAtTime(f0,t);b.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(b).connect(g).connect(master);s.start(t);s.stop(t+dur)}
function sound(k){if(!opts.sound||!ac||ac.state==='closed')return;if(ac.state==='suspended')ac.resume();
  if(k==='boom'){hiss(900,60,.9,.9);tone('sine',110,28,.8,.9)}
  else if(k==='nuke'){hiss(2400,40,3.2,1);tone('sine',80,20,3,1);tone('sawtooth',50,22,2.4,.4,.15)}
  else if(k==='march'){for(let i=0;i<6;i++)hiss(500,200,.07,.45,i*.14)}
  else if(k==='jet'){hiss(300,3200,.9,.3,0,'bandpass');hiss(3200,300,.9,.25,.6,'bandpass')}
  else if(k==='ship'){tone('sawtooth',98,96,.8,.22);tone('sawtooth',147,145,.8,.15)}
  else if(k==='missile'){hiss(400,5000,1.4,.35,0,'bandpass')}
  else if(k==='win'){[523,659,784,1047].forEach((f,i)=>tone('triangle',f,f,.35,.35,i*.11))}
  else if(k==='lose'){[392,330,262].forEach((f,i)=>tone('triangle',f,f*.96,.45,.35,i*.18))}
  else if(k==='alert'){tone('square',880,880,.12,.14);tone('square',660,660,.16,.14,.16)}
  else tone('triangle',620,880,.08,.2)}

/* ---------- live layer ---------- */
let st=null;
const sprites=new Map;
function sprite(k,color){const key=k+color;let s=sprites.get(key);if(s)return s;
  s=make(96,96);const c=s.getContext('2d');c.translate(12,12);c.scale(3,3);c.lineJoin='round';
  c.shadowColor='rgba(0,0,0,.6)';c.shadowBlur=6;c.shadowOffsetY=3;c.strokeStyle='#07101a';c.lineWidth=2.6;c.stroke(iconPaths[k]);
  c.shadowColor='transparent';c.fillStyle=color;c.fill(iconPaths[k],'evenodd');
  c.globalCompositeOperation='source-atop';const g=c.createLinearGradient(0,0,0,24);g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(.55,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(0,0,0,.3)');c.fillStyle=g;c.fillRect(0,0,24,24);
  sprites.set(key,s);return s}
const put=(k,color,x,y,size,angle=0,flip=1,alpha=1)=>{fx.save();fx.globalAlpha*=alpha;fx.translate(x,y);if(angle)fx.rotate(angle);if(flip<0)fx.scale(-1,1);
  const d=size*96/72;fx.drawImage(sprite(k,color),-d/2,-d/2,d,d);fx.restore()};
const dot=(x,y,r,color)=>{fx.fillStyle=color;fx.beginPath();fx.arc(x,y,r,0,TAU);fx.fill()};
/* soft puff used for smoke, fire and clouds */
const puffs={};function puff(color){if(!puffs[color]){const s=make(64,64),c=s.getContext('2d'),g=c.createRadialGradient(32,32,2,32,32,32);g.addColorStop(0,`rgba(${color},1)`);g.addColorStop(.5,`rgba(${color},.55)`);g.addColorStop(1,`rgba(${color},0)`);c.fillStyle=g;c.fillRect(0,0,64,64);puffs[color]=s}return puffs[color]}
const blob=(color,x,y,r,a)=>{if(a<=0||r<=0)return;fx.globalAlpha=Math.min(1,a);fx.drawImage(puff(color),x-r,y-r,r*2,r*2);fx.globalAlpha=1};
const SMOKE='40,40,46',ASH='120,118,116',FIRE='255,140,40',FLASH='255,236,170',DUST='190,165,120',WHITE='240,246,255',TOXIC='120,255,90',PLAGUE='190,90,230';

/* particles live in map units so they stay put while the camera moves */
let parts=[];
function emit(o){if(parts.length<(opts.quality==='high'?900:250))parts.push({vx:0,vy:0,g:0,grow:0,a:1,age:0,...o})}
function burst(x,y,n,color,{speed=40,size=8,life=1,up=0,g=0,grow=12,a=.9}={}){const u=1/cam.z;
  for(let i=0;i<n;i++){const d=Math.random()*TAU,v=speed*(.2+Math.random())*u;emit({x:x+(Math.random()-.5)*size*u,y:y+(Math.random()-.5)*size*u,vx:Math.cos(d)*v,vy:Math.sin(d)*v*.6-up*u,g:g*u,size:size*(.6+Math.random()*.8),grow,life:life*(.6+Math.random()*.7),color,a})}}
function stepParts(dt){const z=cam.z;parts=parts.filter(p=>{p.age+=dt;if(p.age>p.life)return false;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.g*dt;p.vx*=.985;p.vy*=.985;
  if(p.age<0)return true;const t=p.age/p.life,[x,y]=toScreen(p.x,p.y);blob(p.color,x,y,(p.size+p.grow*t)*clamp(z/3,.7,1.5),p.a*(1-t));return true})}

/* one-off effects */
let acts=[],shake=0,flash=0;
const later=(delay,run)=>acts.push({t:-delay,dur:0,once:run});
const act=(dur,draw,delay=0)=>acts.push({t:-delay,dur,draw});
function explosion(x,y,big=1){burst(x,y,Math.round(10*big),FLASH,{speed:50*big,size:9*big,life:.45,grow:18*big});burst(x,y,Math.round(18*big),FIRE,{speed:42*big,size:7*big,life:.9,up:12,grow:10});
  burst(x,y,Math.round(16*big),SMOKE,{speed:20*big,size:10*big,life:2.4,up:26,grow:26*big,a:.7});burst(x,y,Math.round(12*big),'255,200,90',{speed:120*big,size:2.5,life:.9,g:140,grow:0})}
function ring(x,y,color,max,dur,width=3,delay=0){act(dur,t=>{const[sx,sy]=toScreen(x,y),k=t/dur;fx.strokeStyle=color;fx.globalAlpha=1-k;fx.lineWidth=width*(1-k)+1;fx.beginPath();fx.ellipse(sx,sy,max*k,max*k*.62,0,0,TAU);fx.stroke();fx.globalAlpha=1},delay)}
function banner(x,y,textv,color,delay=0){act(3,t=>{const[sx,sy]=toScreen(x,y),k=Math.min(1,t*4),a=t>2.3?1-(t-2.3)/.7:1;fx.save();fx.globalAlpha=a;fx.translate(sx,sy-28-t*9);fx.scale(k*(1+.25*Math.max(0,.25-t)*4),k);
  fx.font='700 22px "Barlow Condensed",sans-serif';fx.textAlign='center';fx.textBaseline='middle';fx.lineWidth=5;fx.lineJoin='round';fx.strokeStyle='rgba(4,10,18,.92)';fx.strokeText(textv,0,0);fx.fillStyle=color;fx.fillText(textv,0,0);fx.restore()},delay)}
/* point on the arc an army follows */
function arc(a,b,t,lift){const dx=b[0]-a[0],dy=b[1]-a[1],mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,len=Math.hypot(dx,dy)||1;let nx=-dy/len,ny=dx/len;if(ny>0){nx=-nx;ny=-ny}
  const cx=mx+nx*len*lift,cy=my+ny*len*lift,u=1-t;return[u*u*a[0]+2*u*t*cx+t*t*b[0],u*u*a[1]+2*u*t*cy+t*t*b[1]]}

function battle(e,replay){const[x,y]=MAP[e.to].c,a=MAP[e.from].c,me=st.uid;
  for(let i=0;i<7;i++)later(i*.33+Math.random()*.15,()=>{const r=14/cam.z;explosion(x+(Math.random()-.5)*r*2,y+(Math.random()-.5)*r,.55+Math.random()*.5);if(i%2===0)sound('boom')});
  act(2.6,t=>{ /* tracer fire */
    for(let i=0;i<10;i++){const k=(t*2.2+rnd2(i))%1,flip=i%2,from=arc(a,[x,y],.72,.18),p=flip?[x,y]:from,q=flip?from:[x,y];
      const[px,py]=toScreen(lerp(p[0],q[0],k),lerp(p[1],q[1],k)-Math.sin(k*3.14)*rnd2(i,3)*14/cam.z),[ox,oy]=toScreen(lerp(p[0],q[0],Math.max(0,k-.1)),lerp(p[1],q[1],Math.max(0,k-.1))-Math.sin(Math.max(0,k-.1)*3.14)*rnd2(i,3)*14/cam.z);
      fx.strokeStyle=flip?'#8fd8ff':'#ffd35c';fx.globalAlpha=1-t/2.6;fx.lineWidth=2;fx.beginPath();fx.moveTo(ox,oy);fx.lineTo(px,py);fx.stroke()}fx.globalAlpha=1});
  ring(x,y,'#ffd35c',70,1.2,5,.3);
  const mineIn=e.by===me||e.vs===me,good=e.by===me?e.won:!e.won;
  banner(x,y,mineIn?(good?(e.by===me?'VICTORY':'DEFENSE HELD'):(e.by===me?'REPELLED':'TERRITORY LOST')):(e.won?'CONQUERED':'REPELLED'),mineIn?(good?'#7dff9a':'#ff6b6b'):'#ffd35c',1.6);
  if(mineIn){later(2,()=>sound(good?'win':'lose'));shake=Math.max(shake,7)}}
function missile(e){const a=MAP[e.from].c,b=MAP[e.to].c,nuke=e.k==='nuke',dur=nuke?2.8:2,end=e.stopped?.68:1;sound('missile');
  act(dur*end,t=>{const k=smooth(t/dur),p=arc(a,b,k,.42),q=arc(a,b,Math.max(0,k-.02),.42),[x,y]=toScreen(...p),[ox,oy]=toScreen(...q);
    put('missile',nuke?'#ffe14d':'#f1f4f8',x,y,nuke?30:22,Math.atan2(y-oy,x-ox)+Math.PI/2);
    emit({x:q[0],y:q[1],size:4,grow:12,life:1.6,color:ASH,a:.65});emit({x:q[0],y:q[1],size:5,grow:0,life:.18,color:FIRE,a:1});
    if(e.stopped&&t>dur*.3){const j=(t-dur*.3)/(dur*(end-.3)),m=arc(a,b,smooth(end),.42),s=arc(b,m,Math.min(1,j),-.15),[ix,iy]=toScreen(...s);put('missile','#7fe7ff',ix,iy,16,Math.atan2(m[1]-b[1],m[0]-b[0])+Math.PI/2);emit({x:s[0],y:s[1],size:3,grow:8,life:.9,color:WHITE,a:.55})}});
  later(dur*end,()=>{if(e.stopped){const p=arc(a,b,smooth(end),.42);explosion(p[0],p[1],1);ring(p[0],p[1],'#7fe7ff',60,.8);banner(p[0],p[1],'INTERCEPTED','#7fe7ff');sound('boom');return}
    if(!nuke){explosion(b[0],b[1],1.5);ring(b[0],b[1],'#ffb13d',80,1,5);sound('boom');shake=Math.max(shake,8);return}
    flash=1;shake=26;sound('nuke');const u=1/cam.z;
    ring(b[0],b[1],'#fff6c2',260,1.8,14);ring(b[0],b[1],'#ff8a2a',190,2.4,9,.2);explosion(b[0],b[1],3);
    for(let i=0;i<90;i++){const stem=i<40,d=Math.random()*TAU,r=Math.random();emit({x:b[0]+Math.cos(d)*r*6*u,y:b[1],vx:stem?0:Math.cos(d)*r*26*u,vy:-(stem?20+i*1.6:80+Math.sin(d)*r*20)*u,g:(stem?6:22)*u,size:stem?9:16,grow:stem?14:34,life:3+Math.random()*2.5,color:i%3===0?FIRE:i%3===1?SMOKE:ASH,a:.9,age:-Math.random()*.5})}
    banner(b[0],b[1],'NUCLEAR STRIKE','#ffe14d',.4)})}
function play(e,replay){
  if(e.secret&&e.by!==st.uid&&e.vs!==st.uid)return;
  if(e.k==='clash'){const[x,y]=MAP[e.to].c;explosion(x,y,1);ring(x,y,'#ff6b6b',80,1.2,5);sound('boom');if(e.by===st.uid||e.vs===st.uid){banner(x,y,'BATTLE!','#ff6b6b');sound('alert')}return}
  if(e.k==='reinforce'||e.k==='retreat')return;
  if(e.k==='battle')battle(e,replay);else if(e.k==='missile'||e.k==='nuke')missile(e);
  else{const[x,y]=MAP[e.to].c;
    if(e.k==='join'){const col=st.S.P[e.by]?.color||'#fff';for(let i=0;i<4;i++)ring(x,y,col,110,1.8,6,i*.35);burst(x,y,40,FLASH,{speed:110,size:3,life:1.6,g:90,grow:0});banner(x,y,'A NEW POWER RISES',col,.3);sound(e.by===st.uid?'win':'alert')}
    else if(e.k==='revolt'){for(let i=0;i<5;i++)later(i*.4,()=>burst(x,y,8,FIRE,{speed:25,size:7,life:1.4,up:30}));banner(x,y,'REVOLT','#ff8a5c')}
    else if(e.k==='build'){burst(x,y,14,FLASH,{speed:55,size:2.5,life:.8,g:90,grow:0});ring(x,y,'#ffd35c',34,.7,2);if(e.by===st.uid)sound('click')}
    else if(e.k==='sabotage'){explosion(x,y,.8);banner(x,y,'SABOTAGE','#ff8a5c');sound('boom')}
    else if(e.k==='earthquake'){shake=Math.max(shake,6);for(let i=0;i<4;i++)ring(x,y,'#c9a373',80,1.4,4,i*.3);burst(x,y,30,DUST,{speed:40,size:8,life:2});banner(x,y,'EARTHQUAKE','#e8c48e')}
    else if(e.k==='flood'){for(let i=0;i<5;i++)ring(x,y,'#56b8ff',70,1.8,5,i*.3);banner(x,y,'FLOOD','#8fd0ff')}
    else if(e.k==='drought'){burst(x,y,40,DUST,{speed:25,size:10,life:3,grow:20});banner(x,y,'DROUGHT','#ffc36b')}
    else if(e.k==='hurricane'){act(3.5,t=>{const[sx,sy]=toScreen(x,y);fx.strokeStyle='rgba(235,245,255,.8)';for(let i=0;i<5;i++){fx.lineWidth=3;fx.globalAlpha=1-t/3.5;fx.beginPath();const a=t*5+i*1.256;for(let j=0;j<14;j++){const r=4+j*3.2,q=a+j*.28;fx.lineTo(sx+Math.cos(q)*r,sy+Math.sin(q)*r*.65)}fx.stroke()}fx.globalAlpha=1});banner(x,y,'HURRICANE','#cfe6ff')}
  }}

/* ---------- state from the game ---------- */
let seenFx=null,seenMoves=null,season=null,hidden=[],fogSig='',ownSig='';
function update(next){
  st=next;const S=st.S;if(!S)return;
  if(season!==st.world.start){season=st.world.start;seenFx=null;seenMoves=null;acts=[];parts=[]}
  const key=e=>`${e.k}:${e.t.toFixed(5)}:${e.to}:${e.key}`,hNow=gameHour();
  const fresh=S.fx.filter(e=>!seenFx||!seenFx.has(key(e)));
  const recent=fresh.filter(e=>(hNow-e.t)*3600/st.world.speed<(seenFx?90:8));
  if(!seenFx)seenFx=new Set;fresh.forEach(e=>seenFx.add(key(e)));
  recent.slice(-8).forEach(e=>play(e));
  const moveKeys=new Set(S.moves.map(m=>m.key+(m.ret?'r':'')));
  if(seenMoves)S.moves.forEach(m=>{if(!seenMoves.has(m.key+(m.ret?'r':''))&&m.id===st.uid){const a=MAP[m.from].c;ring(a[0],a[1],S.P[m.id].color,46,.9,3);burst(a[0],a[1],14,DUST,{speed:28,size:7,life:1.4});
    sound(Object.keys(m.u).every(k=>['jet','bmb','drone'].includes(k))||m.mode==='para'?'jet':m.sea?'ship':'march')}});
  seenMoves=moveKeys;
  const own=S.c.map((x,i)=>x.o?x.o+S.P[x.o].color:'').join()+!!st.quiz+opts.names;if(own!==ownSig){ownSig=own;dirty=true}
  hidden=st.quiz?[]:MAP.map((m,i)=>i).filter(i=>!st.visible(i));
  const f=hidden.join();if(f!==fogSig){fogSig=f;paintFogMask()}
}
const gameHour=()=>st?Math.min((st.now()-st.world.start)/36e5*st.world.speed,2160):0;

/* ---------- fog of war, clouds, night ---------- */
function makeNoise(n,octaves,seed,base=4){const c=make(n,n),x=c.getContext('2d'),im=x.createImageData(n,n);
  const val=(px,py,f)=>{const gx=px/n*f,gy=py/n*f,ix=Math.floor(gx),iy=Math.floor(gy),tx=smooth(gx-ix),ty=smooth(gy-iy),r=(a,b)=>rnd2((a%f)+seed*17.3,(b%f)+f*3.1);
    return lerp(lerp(r(ix,iy),r(ix+1,iy),tx),lerp(r(ix,iy+1),r(ix+1,iy+1),tx),ty)};
  for(let y=0;y<n;y++)for(let X=0;X<n;X++){let v=0,a=.5,f=base;for(let o=0;o<octaves;o++){v+=val(X,y,f)*a;a*=.5;f*=2}const i=(y*n+X)*4;im.data[i]=im.data[i+1]=im.data[i+2]=255;im.data[i+3]=v*255}
  x.putImageData(im,0,0);return c}
let cloudTile,fogTile,fogPat,fogOn=false,lastFog=0;
const fogMask=make(160,90),fogCv=make(750,420);
function buildTiles(){const fine=makeNoise(512,5,7,8),soft=makeNoise(256,5,1),shape=(raw,lo,hi,col)=>{const n=raw.width,c=make(n,n),x=c.getContext('2d');x.drawImage(raw,0,0);const im=x.getImageData(0,0,n,n);
    for(let i=3;i<im.data.length;i+=4){im.data[i]=clamp((im.data[i]/255-lo)/(hi-lo),0,1)*255;im.data[i-3]=col[0];im.data[i-2]=col[1];im.data[i-1]=col[2]}x.putImageData(im,0,0);return c};
  cloudTile=shape(fine,.52,.8,[255,255,255]);fogTile=shape(soft,.28,.75,[176,192,208])}
function paintFogMask(){const c=fogMask.getContext('2d'),small=make(160,90),s=small.getContext('2d');fogOn=hidden.length>0;
  s.setTransform(.16,0,0,.16,0,0);s.fillStyle='#000';for(const i of hidden){s.fill(paths[i])}
  c.clearRect(0,0,160,90);c.drawImage(small,0,0);c.globalAlpha=.55;for(const[dx,dy]of[[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]])c.drawImage(small,dx,dy);c.globalAlpha=1;lastFog=0}
function drawFog(t,now){if(!fogOn)return;
  if(now-lastFog>110){lastFog=now;const c=fogCv.getContext('2d');c.globalCompositeOperation='source-over';c.clearRect(0,0,750,420);
    c.fillStyle='rgba(12,20,34,.4)';c.fillRect(0,0,750,420);
    for(const[scale,sp,a]of[[1.1,7,.42],[.55,-11,.28]]){c.save();c.globalAlpha=a;c.scale(scale,scale);const off=(t*sp)%256;c.translate(off,off*.4);fogPat||=c.createPattern(fogTile,'repeat');c.fillStyle=fogPat;c.fillRect(-off-256,-off*.4-256,750/scale+512,420/scale+512);c.restore()}
    c.globalCompositeOperation='destination-in';c.drawImage(fogMask,0,0,750,420)}
  const[x,y]=toScreen(0,0);fx.globalAlpha=.9;fx.drawImage(fogCv,x,y,1000*cam.z,560*cam.z);fx.globalAlpha=1}
let cloudPat;
function drawClouds(t){if(!opts.clouds||opts.quality!=='high'||lvl<2)return;const a=clamp(.46-(cam.z/minZ()-1)*.12,0,.4);if(a<=.02)return;
  cloudPat||=fx.createPattern(cloudTile,'repeat');const k=cam.z*2.1,[ox,oy]=toScreen((t*2.2)%(512*2.1),0);
  fx.save();worldSpace();fx.clip(spherePath);screenSpace();fx.globalAlpha=a;fx.translate(ox,oy);fx.scale(k,k);fx.fillStyle=cloudPat;fx.fillRect(-ox/k,-oy/k,W/k,Hh/k);fx.restore()}
/* day and night follow the real sun (or the game clock at test speed) */
const NW=200,NH=112;const nightMask=make(NW,NH),nightShade=make(NW,NH),lights=make(1000,560);let grid=null,lastNight=-1e9;
function paintNight(){
  if(!grid){grid=[];for(let y=0;y<NH;y++)for(let x=0;x<NW;x++){const[lon,lat,inside]=unproject((x+.5)*5,(y+.5)*5);grid.push(inside?[lon*Math.PI/180,Math.sin(lat*Math.PI/180),Math.cos(lat*Math.PI/180)]:null)}}
  const real=new Date(st?st.now():Date.now()),fast=st&&st.world.speed>1,hour=fast?gameHour()%24:real.getUTCHours()+real.getUTCMinutes()/60;
  const doy=(real-Date.UTC(real.getUTCFullYear(),0,0))/864e5,dec=-23.44*Math.cos(2*Math.PI*(doy+10)/365)*Math.PI/180,sun=(12-hour)*15*Math.PI/180,sd=Math.sin(dec),cd=Math.cos(dec);
  const m=nightMask.getContext('2d'),s=nightShade.getContext('2d'),a=m.createImageData(NW,NH),b=s.createImageData(NW,NH);
  grid.forEach((g,i)=>{if(!g)return;const alt=g[1]*sd+g[2]*cd*Math.cos(g[0]-sun),n=clamp((.08-alt)/.26,0,1),dusk=clamp(1-Math.abs(alt)/.14,0,1),j=i*4;
    a.data[j+3]=n*255;b.data[j]=6+dusk*150;b.data[j+1]=12+dusk*55;b.data[j+2]=40+dusk*20;b.data[j+3]=n*58+dusk*18});
  m.putImageData(a,0,0);s.putImageData(b,0,0);
  const l=lights.getContext('2d');l.globalCompositeOperation='source-over';l.clearRect(0,0,1000,560);if(night.ready){l.drawImage(night,0,0,1000,560);l.globalCompositeOperation='destination-in';l.drawImage(nightMask,0,0,1000,560)}}
function drawNight(now){if(!opts.night)return;if(now-lastNight>(st&&st.world.speed>1?900:20000)||!grid){paintNight();if(night.ready)lastNight=now;dirty=true}return;
  const[x,y]=toScreen(0,0),w=1000*cam.z,h=560*cam.z;fx.drawImage(nightShade,x,y,w,h);if(lvl>=1){fx.globalCompositeOperation='lighter';fx.globalAlpha=.85;fx.drawImage(lights,x,y,w,h);fx.globalAlpha=1;fx.globalCompositeOperation='source-over'}}

/* ---------- ambient life ---------- */
const LANES=[[[-74,40],[-45,44],[-12,49]],[[-80,25],[-55,22],[-20,30],[-10,36]],[[-125,38],[-160,35],[180,33],[145,34]],[[104,1],[88,6],[73,8],[60,14],[44,12]],[[18,-36],[50,-30],[80,-12],[96,4]],[[-38,-6],[-15,-20],[15,-35]],[[-79,8],[-100,0],[-130,-15],[-170,-25]],[[122,26],[140,10],[155,-10],[165,-30]],[[-45,-25],[-42,0],[-25,20],[-12,40]]]
  .map(l=>l.map(p=>project(...p)));
const HUBS=[[-74,40.7],[-.1,51.5],[139.7,35.7],[55.3,25.3],[-46.6,-23.5],[103.8,1.3],[151.2,-33.9],[37.6,55.7],[-118,34],[77.2,28.6],[28,-26],[116,40],[-99,19],[31,30]].map(p=>project(...p));
const along=(l,t)=>{const n=l.length-1,i=Math.min(n-1,Math.floor(t*n)),k=t*n-i;return[lerp(l[i][0],l[i+1][0],k),lerp(l[i][1],l[i+1][1],k)]};
function ambient(t){if(calm)return;const s=clamp(5+cam.z*1.4,7,17);
  LANES.forEach((l,n)=>{for(let j=0;j<2;j++){let k=(t*.004+n*.137+j*.5)%1;const back=(n+j)%2;if(back)k=1-k;const p=along(l,k),q=along(l,clamp(k+(back?-.012:.012),0,1)),[x,y]=toScreen(...p),[qx,qy]=toScreen(...q);if(x<-20||y<-20||x>W+20||y>Hh+20)continue;
    const d=Math.hypot(qx-x,qy-y)||1,ux=(qx-x)/d,uy=(qy-y)/d;for(let w=1;w<7;w++)blob(WHITE,x-ux*w*s*.55,y-uy*w*s*.55+s*.3,s*(.16+w*.055),.45*(1-w/7));
    put('navy','#c9d6e2',x,y,s,0,ux<0?-1:1,.85)}});
  for(let n=0;n<5;n++){const k=(t*.014+n*.21)%1,cycle=Math.floor(t*.014+n*.21),a=HUBS[(n*3+cycle)%HUBS.length],b=HUBS[(n*5+cycle*3+4)%HUBS.length];if(a===b)continue;
    const p=arc(a,b,k,.12),q=arc(a,b,Math.min(1,k+.005),.12),[x,y]=toScreen(...p),[qx,qy]=toScreen(...q),ang=Math.atan2(qy-y,qx-x),lift=Math.sin(k*Math.PI)*s*1.3;
    for(let w=1;w<14;w++){const o=arc(a,b,Math.max(0,k-w*.006),.12),[ox,oy]=toScreen(...o);dot(ox,oy-lift,1,`rgba(255,255,255,${.32*(1-w/14)})`)}
    put('jet','#05090f',x+lift*.5,y,s*.8,ang+Math.PI/2,1,.28);put('jet','#eef3fa',x,y-lift,s*.85,ang+Math.PI/2,1,.9)}}

/* ---------- weather and lasting damage ---------- */
function effectsOnLand(t,dt){const S=st.S,z=cam.z,h=gameHour();
  const scars=new Map;for(const e of S.fx)if((e.k==='battle'||e.k==='missile'||e.k==='nuke')&&h-e.t<6)scars.set(e.to,h-e.t);
  for(let i=0;i<MAP.length;i++){const[x,y]=toScreen(...MAP[i].c);if(x<-60||y<-60||x>W+60||y>Hh+60)continue;const x_=S.c[i],u=clamp(z*3.2,9,34),see=st.visible(i);
    if(scars.has(i)){const old=scars.get(i)/6;for(let p=0;p<3;p++){const ox=(rnd2(i,p)-.5)*u*1.6,oy=(rnd2(p,i)-.5)*u*.7;
      for(let k=0;k<6;k++){const q=(t*.22+k/6+rnd2(i,p+9))%1;blob(SMOKE,x+ox+q*u*.7,y+oy-q*u*2.2,u*(.16+q*.55),.55*(1-q)*(1-old*.7))}
      blob(FIRE,x+ox,y+oy,u*(.22+.07*Math.sin(t*13+p*5+i)),.85*(1-old))}}
    if(x_.fallout>h){const pulse=.5+.5*Math.sin(t*2+i);blob(TOXIC,x,y,u*(2+pulse*.3),.35+pulse*.15);for(let k=0;k<7;k++){const q=(t*.16+k/7)%1;blob(TOXIC,x+Math.sin(k*9+t*.7)*u,y+u*.6-q*u*2,u*.14,(1-q)*.8)}put('nuke','#d9ff4a',x,y,u*.9,t*.6)}
    if(x_.sick>h){for(let k=0;k<12;k++){const a=k*2.4+t*(.3+rnd2(k)*.5),r=u*(.4+rnd2(k,i)*1.1);blob(PLAGUE,x+Math.cos(a)*r,y+Math.sin(a*1.3)*r*.6,u*(.12+rnd2(i,k)*.14),.75)}}
    if(!opts.weather||lvl<1||!see||z<minZ()*1.15&&i%2)continue;
    const w=weatherAt(i,Math.max(0,Math.floor(h)));
    if(w==='storm'){const drift=Math.sin(t*.25+i)*u*.5,cx=x+drift,cy=y-u*1.15;
      for(let k=0;k<7;k++)blob('52,62,80',cx+(k-3)*u*.36,cy+Math.sin(k*2+i+t*.6)*u*.13,u*(.5+rnd2(i,k)*.25),.7);
      fx.strokeStyle='rgba(170,210,255,.65)';fx.lineWidth=1;fx.beginPath();for(let k=0;k<12;k++){const q=(t*1.9+rnd2(i,k))%1,rx=cx+(rnd2(k,i)-.5)*u*2.2-q*u*.3,ry=cy+u*.2+q*u*1.5;fx.moveTo(rx,ry);fx.lineTo(rx-u*.07,ry+u*.24)}fx.stroke();
      const beat=Math.floor(t*3+i*7.3);if(rnd2(beat,i)>.94){fx.strokeStyle='#fff7b0';fx.lineWidth=1.8;fx.beginPath();let lx_=cx+(rnd2(beat)-.5)*u,ly=cy+u*.2;fx.moveTo(lx_,ly);for(let k=1;k<5;k++){lx_+=(rnd2(beat,k)-.5)*u*.6;ly+=u*.3;fx.lineTo(lx_,ly)}fx.stroke();blob(FLASH,cx,cy,u*1.3,.35)}}
    else if(w==='snow'){for(let k=0;k<22;k++){const q=(t*.18+rnd2(i,k))%1;dot(x+(rnd2(k,i)-.5)*u*2.8+Math.sin(t+k)*u*.12,y-u*1.3+q*u*2.2,1+rnd2(k)*1.1,`rgba(255,255,255,${.9*Math.sin(q*Math.PI)})`)}}
    else if(w==='fog'){for(let k=0;k<4;k++)blob('205,214,224',x+Math.sin(t*.14+k*1.7+i)*u*1.3,y+(k-1.5)*u*.22,u*(.9+k*.12),.24)}}
}

/* ---------- garrisons, buildings, flags ---------- */
let seaCache={};
function seaPoint(i){if(i in seaCache)return seaCache[i];if(!waterData||!MAP[i].s.length)return null;const{d,w,h}=waterData,[cx,cy]=MAP[i].c;
  for(let r=2;r<45;r+=1)for(let a=0;a<24;a++){const q=a/24*TAU+i,x=cx+Math.cos(q)*r,y=cy+Math.sin(q)*r,px=Math.round(x*w/WW),py=Math.round(y*h/WH);if(px<0||py<0||px>=w||py>=h)continue;const j=(py*w+px)*4;
    if(d[j+2]<20&&d[j]>50)return seaCache[i]=[x,y]}
  return seaCache[i]=null}
const fmt=n=>n>=10000?Math.round(n/1000)+'k':n>=1000?(n/1000).toFixed(1)+'k':String(Math.floor(n));
function badge(x,y,textv,color,capital,hot){fx.font='700 13px "Barlow Condensed",sans-serif';const w=Math.max(24,fx.measureText(textv).width+(capital?26:14));
  fx.fillStyle='rgba(6,12,22,.86)';fx.strokeStyle=color;fx.lineWidth=hot?2.5:1.6;fx.beginPath();fx.roundRect(x-w/2,y-9,w,18,9);fx.fill();fx.stroke();
  if(capital){fx.fillStyle='#ffd35c';star(x-w/2+10,y,5.5)}fx.fillStyle='#fff';fx.textAlign='center';fx.textBaseline='middle';fx.fillText(textv,x+(capital?7:0),y+.5)}
function star(x,y,r){fx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,q=i%2?r*.45:r;fx.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}fx.closePath();fx.fill()}
function flag(x,y,color,s,t){fx.strokeStyle='#e8edf3';fx.lineWidth=1.6;fx.beginPath();fx.moveTo(x,y);fx.lineTo(x,y-s*1.7);fx.stroke();
  fx.fillStyle=color;fx.strokeStyle='rgba(5,10,18,.8)';fx.lineWidth=1;fx.beginPath();const wave=k=>Math.sin(t*5-k*4)*s*.14*k;
  for(let k=0;k<=8;k++)fx.lineTo(x+k/8*s*1.3,y-s*1.7+wave(k/8));for(let k=8;k>=0;k--)fx.lineTo(x+k/8*s*1.3,y-s*.95+wave(k/8));fx.closePath();fx.fill();fx.stroke();dot(x,y-s*1.75,2,'#ffd35c')}
function garrisons(t){const S=st.S,z=cam.z,rel=z/minZ(),taken=[];
  const order=MAP.map((m,i)=>i).filter(i=>S.c[i].o||i===st.sel||rel>4.5).sort((a,b)=>(b===st.sel)-(a===st.sel)||(S.c[b].o===st.uid)-(S.c[a].o===st.uid)||(!!S.c[b].o)-(!!S.c[a].o));
  for(const i of order){const x_=S.c[i],[x,y]=toScreen(...MAP[i].c);if(x<-80||y<-80||x>W+80||y>Hh+80)continue;
    const color=x_.o?S.P[x_.o].color:'#9fb4c4',see=st.visible(i),capital=x_.o&&S.P[x_.o].capital===i,detail=(rel>2.3&&x_.o)||rel>5.5||i===st.sel,s=clamp(9+z*1.1,11,24);
    if(x_.o===st.uid){const p=(t*.9+i*.13)%1,rr=12+p*34;fx.strokeStyle=color;fx.globalAlpha=(1-p)*.9;fx.lineWidth=2.5;fx.beginPath();fx.ellipse(x,y,rr,rr*.6,0,0,TAU);fx.stroke();fx.globalAlpha=1;
      if(rel<2.6){const by=y-(capital?44:24)+Math.sin(t*4+i)*3;fx.fillStyle=color;fx.strokeStyle='#07101a';fx.lineWidth=2;fx.beginPath();fx.moveTo(x,by+9);fx.lineTo(x-8,by-4);fx.lineTo(x+8,by-4);fx.closePath();fx.stroke();fx.fill()}}
    if(capital)flag(x-2,y-14,color,clamp(7+z*.8,9,19),t+i);
    if(see&&detail){
      /* buildings */
      if(x_.o){const n=Math.min(x_.fac,3);for(let k=0;k<n;k++){const bx=x-s*1.7-k*s*.45,by=y+s*.2;fx.fillStyle='#39434f';fx.strokeStyle='#07101a';fx.lineWidth=1.2;fx.beginPath();fx.moveTo(bx-s*.35,by+s*.3);fx.lineTo(bx-s*.35,by-s*.1);fx.lineTo(bx-s*.1,by+.0);fx.lineTo(bx-s*.1,by-s*.15);fx.lineTo(bx+s*.15,by);fx.lineTo(bx+s*.15,by-s*.55);fx.lineTo(bx+s*.33,by-s*.55);fx.lineTo(bx+s*.33,by+s*.3);fx.closePath();fx.fill();fx.stroke();
          for(let q=0;q<4;q++){const m=(t*.35+q/4+k*.3)%1;blob(ASH,bx+s*.24+m*s*.5,by-s*.6-m*s*.9,s*(.1+m*.28),.7*(1-m))}fx.fillStyle='#ffc34d';fx.fillRect(bx-s*.2,by+s*.08,s*.1,s*.1)}}
      if(x_.fort){fx.fillStyle='#c4bcae';fx.strokeStyle='#07101a';fx.lineWidth=1;const bx=x+s*1.75,by=y+s*.1,w=s*(.5+x_.fort*.13);fx.beginPath();fx.moveTo(bx-w,by+s*.35);fx.lineTo(bx-w,by-s*.35);
        for(let k=0;k<5;k++){const a=bx-w+w*2*k/5,b=bx-w+w*2*(k+1)/5,up=k%2?-.2:-.45;fx.lineTo(a,by+s*up);fx.lineTo(b,by+s*up)}fx.lineTo(bx+w,by+s*.35);fx.closePath();fx.fill();fx.stroke();fx.fillStyle='#4a4238';fx.fillRect(bx-s*.1,by+s*.05,s*.2,s*.3)}
      if(x_.trench){fx.strokeStyle='#d8b47a';fx.lineWidth=2;for(let l=0;l<x_.trench;l++){fx.beginPath();for(let k=0;k<=10;k++)fx.lineTo(x-s*1.2+k*s*.24,y+s*1.75+l*5+(k%2?-2.5:2.5));fx.stroke()}}
      if(x_.ambush&&x_.o===st.uid){fx.setLineDash([3,3]);fx.strokeStyle='#ff7b54';fx.lineWidth=1.5;fx.beginPath();fx.arc(x,y,s*2,0,TAU);fx.stroke();fx.setLineDash([])}
      /* troops on the ground */
      const kinds=['tank','inf','art','aa','sf','shield','missile','nuke'].filter(k=>x_.u[k]>0).slice(0,rel>5?8:4);
      kinds.forEach((k,n)=>{const cols=Math.min(4,kinds.length),row_=Math.floor(n/cols),px=x+(n%cols-(Math.min(cols,kinds.length-row_*cols)-1)/2)*s*1.3,py=y+s*1.15+row_*s*1.35,bob=k==='inf'||k==='sf'?Math.abs(Math.sin(t*4+i+n))*s*.1:Math.sin(t*9+n)*s*.015;
        fx.fillStyle='rgba(0,0,0,.35)';fx.beginPath();fx.ellipse(px,py+s*.45,s*.5,s*.16,0,0,TAU);fx.fill();put(k,color,px,py-bob,s);
        if(rel>3.2){fx.font='700 11px "Barlow Condensed",sans-serif';fx.textAlign='center';fx.textBaseline='middle';fx.lineWidth=3;fx.strokeStyle='rgba(4,10,18,.9)';fx.strokeText(fmt(x_.u[k]),px+s*.45,py+s*.5);fx.fillStyle='#fff';fx.fillText(fmt(x_.u[k]),px+s*.45,py+s*.5)}});
      /* air patrols circle overhead */
      ['jet','bmb','drone'].filter(k=>x_.u[k]>0).forEach((k,n)=>{const planes=Math.min(3,Math.ceil(x_.u[k]/25));for(let p=0;p<planes;p++){const a=t*(k==='jet'?1.1:k==='bmb'?.55:.8)+p*TAU/planes+n*2+i,r=s*(2.3+n*.6),px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*.5,heading=Math.atan2(Math.cos(a)*.5,-Math.sin(a));
        put(k,'#05090f',px+s*.5,py+s*.9,s*.7,heading+Math.PI/2,1,.3);put(k,color,px,py,s*(k==='bmb'?1.1:.85),heading+Math.PI/2);
        if(k==='jet')for(let q=1;q<9;q++){const b=a-q*.09;dot(x+Math.cos(b)*r,y+Math.sin(b)*r*.5,1.1,`rgba(255,255,255,${.5*(1-q/9)})`)}}});
      /* fleets ride offshore */
      const fleet=['navy','sub'].filter(k=>x_.u[k]>0),sp=fleet.length&&seaPoint(i);if(sp){const[px,py]=toScreen(...sp);fleet.forEach((k,n)=>{const ox=px+n*s*1.3+Math.sin(t*.5+i+n)*s*.5,oy=py+Math.sin(t*1.4+i+n*2)*s*.08;
        for(let q=0;q<3;q++){const m=(t*.5+q/3)%1;fx.strokeStyle=`rgba(210,240,255,${.45*(1-m)})`;fx.lineWidth=1;fx.beginPath();fx.ellipse(ox,oy+s*.4,s*(.5+m*.8),s*(.14+m*.2),0,0,TAU);fx.stroke()}put(k,color,ox,oy,s*1.15)})}}
    /* headline strength */
    if(see?(x_.o||i===st.sel||rel>4.5):(x_.o||i===st.sel)){const r=[x-22,y-9,x+22,y+9];if(i!==st.sel&&x_.o!==st.uid&&!capital&&taken.some(q=>r[0]<q[2]&&r[2]>q[0]&&r[1]<q[3]&&r[3]>q[1]))continue;taken.push(r);
      badge(x,y,see?fmt(sum(x_.u)):'?',color,capital,i===st.sel)}
    if(x_.sick<=gameHour()&&x_.o===st.uid&&x_.happy<30){fx.font='700 14px sans-serif';badge(x+28,y-12,'!','#ff6b6b')}
  }}

/* ---------- armies on the march ---------- */
const AIRK=['jet','bmb','drone'];
function armies(t,dt){const S=st.S,h=gameHour();
  for(const m of S.moves){const a=MAP[m.from].c,b=MAP[m.to].c,P=S.P[m.id];if(!P)continue;
    const me=S.P[st.uid],known=m.id===st.uid||S.friends(st.uid,m.id)||(me&&me.decoded[m.id]>S.h),ghost=m.fake&&known;
    const air=Object.keys(m.u).every(k=>AIRK.includes(k)),para=m.mode==='para',sea=m.sea&&!air&&!para,lift=air||para?.3:sea?.24:.12;
    let k=clamp((h-m.start)/(m.eta-m.start||1),0,1);const siege=m.mode==='siege'&&m.eta-h<=12&&!m.ret;if(siege)k=.8;
    else if(m.mode==='siege'&&!m.ret)k=clamp((h-m.start)/Math.max(.1,m.eta-12-m.start),0,1)*.8;
    const at=q=>toScreen(...arc(a,b,q,lift));
    const alpha=ghost?.5:1,hot=m.id===st.uid||m.to>=0&&S.c[m.to].o===st.uid;
    /* the route, with light running along it toward the target */
    fx.globalAlpha=alpha;fx.lineCap='round';
    const route=(from,to)=>{fx.beginPath();for(let q=0;q<=28;q++){const[x,y]=at(lerp(from,to,q/28));q?fx.lineTo(x,y):fx.moveTo(x,y)}fx.stroke()};
    fx.strokeStyle='rgba(3,8,16,.6)';fx.lineWidth=5;route(0,1);
    fx.strokeStyle=P.color;fx.lineWidth=2.4;route(0,k);
    fx.setLineDash([7,9]);fx.lineDashOffset=-t*26;fx.lineWidth=2;route(k,1);fx.setLineDash([]);
    for(let q=0;q<3;q++){const v=(t*.3+q/3)%1,[x,y]=at(v);blob('255,255,255',x,y,5,.8)}
    const[tx,ty]=at(1),[px,py]=at(.97),ang=Math.atan2(ty-py,tx-px);
    fx.fillStyle=P.color;fx.strokeStyle='#07101a';fx.lineWidth=1.5;fx.beginPath();fx.moveTo(tx,ty);fx.lineTo(tx-Math.cos(ang-.45)*14,ty-Math.sin(ang-.45)*14);fx.lineTo(tx-Math.cos(ang+.45)*14,ty-Math.sin(ang+.45)*14);fx.closePath();fx.fill();fx.stroke();
    fx.globalAlpha=1;
    /* the units themselves */
    const[x,y]=at(k),[nx,ny]=at(Math.min(1,k+.015)),[ox,oy]=at(Math.max(0,k-.015)),dir=Math.atan2(ny-oy,nx-ox),ux=Math.cos(dir),uy=Math.sin(dir),vx=-uy,vy=ux,s=clamp(13+cam.z*.9,15,26),face=ux<0?-1:1;
    const has=key=>m.u[key]>0;
    if(air||para){const main=has('bmb')?'bmb':has('jet')?'jet':has('drone')?'drone':'jet',lift_=s*.9;
      [[0,0],[-1.2,1],[-1.2,-1]].forEach(([f,side],n)=>{const fx_=x+ux*f*s+vx*side*s*.9,fy=y+uy*f*s+vy*side*s*.9+Math.sin(t*3+n*2)*1.5;
        for(let q=1;q<11;q++)blob(WHITE,fx_-ux*q*s*.33,fy-uy*q*s*.33,1.5+q*.45,.5*(1-q/11)*alpha);
        put(main,'#05090f',fx_+lift_*.6,fy+lift_,s*.7,dir+Math.PI/2,1,.28*alpha);put(main,P.color,fx_,fy,s,dir+Math.PI/2,1,alpha)});
      if(para&&k>.72){for(let n=0;n<6;n++){const q=(t*.28+n/6)%1,dx=b[0],dy=b[1],[sx,sy]=toScreen(dx,dy),cx=sx+(rnd2(n,3)-.5)*s*3.5+Math.sin(t*2+n)*3,cy=sy-s*3*(1-q)+rnd2(n)*s;
        fx.globalAlpha=alpha*Math.min(1,(1-q)*4);fx.fillStyle=P.color;fx.beginPath();fx.arc(cx,cy-s*.55,s*.42,Math.PI,0);fx.closePath();fx.fill();fx.strokeStyle='rgba(255,255,255,.85)';fx.lineWidth=.8;fx.beginPath();fx.moveTo(cx-s*.42,cy-s*.55);fx.lineTo(cx,cy);fx.lineTo(cx+s*.42,cy-s*.55);fx.stroke();put('inf',P.color,cx,cy+s*.15,s*.5);fx.globalAlpha=1}}}
    else if(sea){[[0,0],[-1.5,.9],[-1.5,-.9],[-2.8,0]].forEach(([f,side],n)=>{const bx=x+ux*f*s+vx*side*s,by=y+uy*f*s+vy*side*s+Math.sin(t*2.2+n)*1.6,kind=n===2&&has('sub')?'sub':'navy';
        for(let q=1;q<9;q++){blob(WHITE,bx-ux*q*s*.3+vx*q*s*.11,by-uy*q*s*.3+vy*q*s*.11+s*.3,1.5+q*.5,.5*(1-q/9)*alpha);blob(WHITE,bx-ux*q*s*.3-vx*q*s*.11,by-uy*q*s*.3-vy*q*s*.11+s*.3,1.5+q*.5,.5*(1-q/9)*alpha)}
        put(kind,n?P.color:'#eef3f8',bx,by,n?s*.85:s*1.15,0,face,alpha)})}
    else{const kinds=Object.keys(m.u).filter(q=>m.u[q]>0&&!AIRK.includes(q)),lead=has('tank')?'tank':has('art')?'art':has('sf')?'sf':'inf';
      const column=[[lead,0],[has('art')?'art':lead,-1.15],[has('inf')?'inf':lead,-2.2],[has('inf')?'inf':has('sf')?'sf':lead,-3.1]];
      column.slice().reverse().forEach(([kind,f],n)=>{const bx=x+ux*f*s,by=y+uy*f*s-(kind==='inf'||kind==='sf'?Math.abs(Math.sin(t*7+n*1.3))*s*.18:Math.sin(t*16+n)*.7);
        blob(DUST,bx-ux*s*.6+Math.sin(t*5+n)*2,by+s*.35,s*(.3+((t*1.4+n*.3)%1)*.35),.65*(1-((t*1.4+n*.3)%1))*alpha);put(kind,P.color,bx,by,s,0,face,alpha)});
      if(AIRK.some(has)){const kind=has('bmb')?'bmb':has('jet')?'jet':'drone',a_=t*1.6,qx=x+Math.cos(a_)*s*1.8,qy=y-s*1.3+Math.sin(a_)*s*.6;put(kind,P.color,qx,qy,s*.8,Math.atan2(Math.cos(a_)*.6,-Math.sin(a_)*1.8)+Math.PI/2,1,alpha)}}
    if(siege){const[gx,gy]=at(.8),[sx,sy]=toScreen(...b);put('art',P.color,gx+s,gy+s*.5,s,0,sx<gx?-1:1);
      for(let n=0;n<3;n++){const q=(t*.75+n/3)%1,qx=lerp(gx,sx+(rnd2(n,Math.floor(t*.75+n/3))-.5)*s*3,q),qy=lerp(gy,sy,q)-Math.sin(q*Math.PI)*s*3;dot(qx,qy,2.4,'#ffe08a');blob(FIRE,qx,qy,6,.7);
        if(q>.93){blob(FLASH,qx,qy,s*.9,.9);burst(...toWorld(qx,qy),2,SMOKE,{speed:14,size:6,life:1.4,up:20,a:.6})}}}
    const label=(m.fake&&known?'FAKE ':'')+(known||st.visible(m.from)?fmt(sum(m.u)):'?')+(m.ret?'  retreating':'');
    badge(x,y+s*.95,label,P.color,false,hot);
    if(!known&&S.c[m.to].o===st.uid){const[sx,sy]=toScreen(...b),p=(t*1.5)%1;fx.strokeStyle=`rgba(255,80,80,${1-p})`;fx.lineWidth=3;fx.beginPath();fx.ellipse(sx,sy,14+p*40,(14+p*40)*.62,0,0,TAU);fx.stroke()}
  }
  /* blockading fleets */
  S.c.forEach((x_,i)=>{if(!x_.block)return;const sp=seaPoint(i),c=S.P[x_.block.id];if(!sp||!c)return;const[x,y]=toScreen(...sp),r=clamp(cam.z*5,20,55);
    fx.setLineDash([6,6]);fx.lineDashOffset=t*18;fx.strokeStyle='#ff5d5d';fx.lineWidth=2;fx.beginPath();fx.ellipse(x,y,r,r*.6,0,0,TAU);fx.stroke();fx.setLineDash([]);
    for(let n=0;n<3;n++){const q=t*.6+n*TAU/3;put('navy',c.color,x+Math.cos(q)*r,y+Math.sin(q)*r*.6,16,0,Math.sin(q)>0?-1:1)}});
}

function clashes(t){for(const b of st.S.battles){const[x,y]=toScreen(...MAP[b.to].c),p=(t*1.4)%1;if(x<-60||y<-60||x>W+60||y>Hh+60)continue;
  fx.strokeStyle=`rgba(255,80,50,${1-p})`;fx.lineWidth=3;fx.beginPath();fx.ellipse(x,y,14+p*34,(14+p*34)*.6,0,0,TAU);fx.stroke();
  for(let k=0;k<4;k++){const q=(t*.8+k/4)%1;blob(SMOKE,x+Math.sin(k*3+t)*8,y-q*34,6+q*12,.6*(1-q));blob(FIRE,x+(k-1.5)*5,y-4-q*10,5,.8*(1-q))}
  if(Math.random()<.05)blob(FLASH,x+(Math.random()-.5)*20,y+(Math.random()-.5)*10,12,.9);
  badge(x,y-30,`BATTLE ${b.log.length+1}/${st.S.rounds}`,'#ff6b6b',false,true)}}
/* tutorial pointer: a bouncing arrow and ring on a country */
let hintI=-1;
function drawHint(t){if(hintI<0)return;const[x,y]=toScreen(...MAP[hintI].c),p=(t*1.2)%1,bob=Math.abs(Math.sin(t*4))*10;
  fx.strokeStyle='#ffd35c';fx.globalAlpha=1-p;fx.lineWidth=3;fx.beginPath();fx.ellipse(x,y,16+p*40,(16+p*40)*.6,0,0,TAU);fx.stroke();fx.globalAlpha=1;
  fx.fillStyle='#ffd35c';fx.strokeStyle='#07101a';fx.lineWidth=2.5;fx.beginPath();fx.moveTo(x,y-14-bob);fx.lineTo(x-13,y-38-bob);fx.lineTo(x+13,y-38-bob);fx.closePath();fx.stroke();fx.fill()}
/* an arrow at the screen edge points home when your capital is off screen */
function homing(t){const S=st.S,me=S.P[st.uid];if(!me||me.capital===null||S.c[me.capital].o!==st.uid)return;const[x,y]=toScreen(...MAP[me.capital].c);if(x>24&&y>24&&x<W-24&&y<Hh-24)return;
  const cx=W/2,cy=Hh/2,a=Math.atan2(y-cy,x-cx),k=Math.min((W/2-30)/Math.abs(Math.cos(a)||1e-6),(Hh/2-30)/Math.abs(Math.sin(a)||1e-6)),px=cx+Math.cos(a)*k,py=cy+Math.sin(a)*k,bob=Math.sin(t*5)*3;
  fx.save();fx.translate(px+Math.cos(a)*bob,py+Math.sin(a)*bob);fx.fillStyle='rgba(6,12,22,.9)';fx.strokeStyle=me.color;fx.lineWidth=2.5;fx.beginPath();fx.arc(0,0,17,0,TAU);fx.fill();fx.stroke();
  fx.fillStyle='#ffd35c';star(0,0,8);fx.rotate(a);fx.fillStyle=me.color;fx.beginPath();fx.moveTo(26,0);fx.lineTo(18,-7);fx.lineTo(18,7);fx.closePath();fx.fill();fx.restore()}
/* ---------- borders that are alive: selection, reach, war fronts, trade ---------- */
function worldSpace(){const k=cam.z*dpr;fx.setTransform(k,0,0,k,live.width/2-cam.x*k+jx*dpr,live.height/2-cam.y*k+jy*dpr)}
const screenSpace=()=>fx.setTransform(dpr,0,0,dpr,jx*dpr,jy*dpr);
let jx=0,jy=0;
function outlines(t){const S=st.S,z=cam.z;worldSpace();fx.lineJoin='round';fx.lineCap='round';
  const vx0=cam.x-W/z/2-4,vx1=cam.x+W/z/2+4,vy0=cam.y-Hh/z/2-4,vy1=cam.y+Hh/z/2+4,vis=i=>{const b=wbox[i];return b[2]>vx0&&b[0]<vx1&&b[3]>vy0&&b[1]<vy1};
  if(hover>=0&&hover!==st.sel&&!st.quiz&&vis(hover)){const hp=simp(hover,z);fx.fillStyle='rgba(255,255,255,.13)';fx.fill(hp);fx.strokeStyle='rgba(255,255,255,.8)';fx.lineWidth=1.5/z;fx.stroke(hp)}
  if(st.sel!==null&&!st.quiz){
    fx.setLineDash([6/z,5/z]);fx.lineDashOffset=-t*18/z;fx.strokeStyle='rgba(255,211,92,.95)';fx.lineWidth=1.8/z;for(const i of st.near)if(vis(i))fx.stroke(simp(i,z));fx.setLineDash([]);
    const p=simp(st.sel,z),pulse=.5+.5*Math.sin(t*4);
    fx.strokeStyle=`rgba(255,240,190,${.16+pulse*.14})`;fx.lineWidth=(11+pulse*6)/z;fx.stroke(p);fx.strokeStyle='rgba(255,226,130,.55)';fx.lineWidth=5/z;fx.stroke(p);fx.strokeStyle='#fff';fx.lineWidth=2/z;fx.stroke(p);
    fx.fillStyle=`rgba(255,235,170,${.08+pulse*.07})`;fx.fill(p)}
  if(!st.quiz){
    /* war fronts burn along the shared border */
    const fronts=borderPaths.map((b,n)=>(b.n=n,b)).filter(b=>{const a=S.c[b.i].o,c=S.c[b.j].o;return a&&c&&a!==c&&S.wars[S.pair(a,c)]!==undefined&&(vis(b.i)||vis(b.j))});
    for(const b of fronts){const sp=simpBorder(b.n,z);const pulse=.5+.5*Math.sin(t*6+b.i);fx.strokeStyle=`rgba(255,70,30,${.25+pulse*.25})`;fx.lineWidth=(10+pulse*5)/z;fx.stroke(sp);fx.strokeStyle='#ff5a2c';fx.lineWidth=3.5/z;fx.stroke(sp);
      fx.setLineDash([5/z,9/z]);fx.lineDashOffset=t*34/z;fx.strokeStyle='#ffe58a';fx.lineWidth=2/z;fx.stroke(sp);fx.setLineDash([])}
    screenSpace();
    for(const b of fronts){const n=borderPts[b.n];if(!n.length)continue;for(let k=0;k<3;k++){const j=Math.floor(rnd2(Math.floor(t*2.5)+k*7,b.i+b.j)*(n.length/2))*2,[x,y]=toScreen(n[j],n[j+1]),q=(t*2.5)%1;if(x<-20||y<-20||x>W+20||y>Hh+20)continue;
      blob(FIRE,x,y-q*8,4+q*9,1-q);blob(SMOKE,x+q*6,y-q*20,3+q*10,.6*(1-q))}}
    /* trade routes and alliances between capitals */
    for(const[key,tr]of Object.entries(S.treaty)){const[p,q]=key.split('+'),A=S.P[p],B=S.P[q];if(!A||!B||A.capital===null||B.capital===null||!(tr.trade||tr.ally||tr.vassal))continue;
      const a=MAP[A.capital].c,b=MAP[B.capital].c,col=tr.ally?'#63d8ff':tr.vassal?'#d59bff':'#ffd35c';fx.strokeStyle=col;fx.lineWidth=1.4;fx.globalAlpha=.75;fx.setLineDash([2,7]);fx.beginPath();
      for(let k=0;k<=30;k++){const[x,y]=toScreen(...arc(a,b,k/30,.2));k?fx.lineTo(x,y):fx.moveTo(x,y)}fx.stroke();fx.setLineDash([]);fx.globalAlpha=1;
      if(tr.trade)for(let k=0;k<3;k++){let v=(t*.09+k/3)%1;if(k%2)v=1-v;const[x,y]=toScreen(...arc(a,b,v,.2));put('money','#ffd35c',x,y,12)}}
  }
  screenSpace()}

/* ---------- main loop ---------- */
let prev=performance.now(),lastWater=0;
function frame(now){requestAnimationFrame(frame);
  if(paused){prev=now;return}
  if(!box.offsetWidth||W<2){resize();return}
  const dt=Math.min(.05,(now-prev)/1000);
  if(dt>0&&now-prev<250){ema+=((now-prev)-ema)*.05;if(ema>26&&lvl>0&&++slow>120){lvl--;slow=0;ema=16;resize();lastWater=0;dirty=true;DBG.lvl=lvl}else if(ema<=26)slow=0}
  prev=now;const t=now/1000;
  if(pendHover){const n=pendHover;pendHover=null;if(!dragging){hover=countryAt(...n);live.style.cursor=hover<0?'grab':'pointer'}}
  if(!dragging&&(Math.abs(vel.x)>.02||Math.abs(vel.y)>.02)){goal.x+=vel.x*dt*60;goal.y+=vel.y*dt*60;vel.x*=Math.pow(.9,dt*60);vel.y*=Math.pow(.9,dt*60);limit(goal);cam.x=goal.x;cam.y=goal.y}
  const e=1-Math.pow(.001,dt*1.6);cam.z=Math.exp(lerp(Math.log(cam.z),Math.log(goal.z),e));cam.x=lerp(cam.x,goal.x,e);cam.y=lerp(cam.y,goal.y,e);
  if(Math.abs(cam.z-goal.z)<goal.z*.001)cam.z=goal.z;if(Math.abs(cam.x-goal.x)*cam.z<.2)cam.x=goal.x;if(Math.abs(cam.y-goal.y)*cam.z<.2)cam.y=goal.y;
  shake*=Math.pow(.02,dt);jx=calm||shake<.3?0:(Math.random()-.5)*shake;jy=calm||shake<.3?0:(Math.random()-.5)*shake;
  const moving=cam.z!==goal.z||cam.x!==goal.x||cam.y!==goal.y||dragging;
  if(!DBG.water&&(moving||now-lastWater>(lvl>=2&&opts.quality==='high'?33:lvl===1?66:200))){drawWater(t);lastWater=now}
  syncStatic(now);if(jx||jy)land.style.transform=`translate(${jx}px,${jy}px) `+land.style.transform;
  water.style.transform=jx||jy?`translate(${jx}px,${jy}px) scale(1.04)`:'';
  fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,live.width,live.height);screenSpace();
  if(!DBG.night)drawNight(now);
  if(st&&st.S){
    if(!st.quiz&&!DBG.ambient&&lvl>=2)ambient(t);
    if(!DBG.outlines)outlines(t);if(!DBG.fog)drawFog(t,now);
    if(!st.quiz){if(!DBG.eff)effectsOnLand(t,dt);if(!DBG.garr)garrisons(t);if(!DBG.arm)armies(t,dt);clashes(t);homing(t);drawHint(t)}
  }
  stepParts(dt);
  {const cur=acts;acts=[];for(const a of cur){a.t+=dt;if(a.t<0){acts.push(a);continue}if(a.once){a.once();continue}if(a.t>a.dur)continue;a.draw(a.t);acts.push(a)}}
  if(!DBG.clouds)drawClouds(t);
  if(flash>0){fx.setTransform(1,0,0,1,0,0);fx.fillStyle=`rgba(255,250,225,${flash*.92})`;fx.fillRect(0,0,live.width,live.height);flash-=dt*1.3}
}
buildTiles();resize();requestAnimationFrame(frame);
if(document.fonts)document.fonts.ready.then(()=>dirty=true);

return{update,fly,look,hint(i){hintI=i},zoomAt,sound,opts,pause(b){paused=!!b;if(!b){prev=performance.now();dirty=true}},toScreen,toWorld,get cam(){return cam},get level(){return lvl},
  set(k,v){opts[k]=v;store.set(k,typeof v==='boolean'?(k==='sound'?(v?'on':'off'):(v?'1':'0')):v);if(k==='sound'&&v)audio();if(k==='quality'){resize();lastWater=0}if(k==='night')lastNight=-1e9;dirty=true},
  onTap(fn){onTap=fn},
  world(){goal.z=minZ();goal.x=500;goal.y=287;limit(goal)},
  watch(r){fly(r.to);later(.9,()=>play(r,true))},
  redraw(){dirty=true}};
})();
