/* Long Conquest tactical battle engine. Pure and deterministic: the same start state and the same timestamped
   orders always give the same fight. Units are platoons (a block of n troops) on the base map grid. */
(function(root){
const ST={ /* range tiles, speed tiles/s, damage per troop per s, hp per troop, sight tiles */
  inf:{r:4,sp:.9,dps:1.0,hp:10,sight:6,ground:1},
  sf:{r:5,sp:1.25,dps:2.2,hp:9,sight:7,ground:1,stealth:1},
  tank:{r:5,sp:1.1,dps:9,hp:60,sight:6,ground:1,heavy:1},
  art:{r:11,sp:.5,dps:6,hp:25,sight:5,ground:1,heavy:1,indirect:1,minr:3},
  aa:{r:6,sp:.6,dps:2,hp:35,sight:7,ground:1,antiair:1},
  jet:{r:6,sp:2,dps:3,hp:20,sight:9,air:1,antiair:1,both:1},
  bmb:{r:2,sp:1.3,dps:14,hp:30,sight:6,air:1},
  drone:{r:5,sp:1.7,dps:2.5,hp:8,sight:7,air:1}};
const BEATS={inf:['sf'],tank:['inf','art'],art:['inf'],sf:['art','aa'],aa:['jet','bmb','drone'],jet:['bmb','drone'],bmb:['tank','art'],drone:['tank','sf']};
const KINDS=Object.keys(ST);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function create(map,atk,def,opt){ /* map: {t:[rows],BW,BH,blds:[{b,x,y,hp}]}, atk/def: {kind:count}, opt:{dir:[dx,dy],cap:[x,y]} */
  const W=map.t[0].length,H=map.t.length,dir=opt.dir||[1,0],cap=opt.cap||[W/2,H/2];
  const B={map,W,H,cap,dir,t:0,units:[],nid:1,over:null,log:[],opts:{dmg:opt.dmg||.3,limit:opt.limit||1200,per:opt.per||40},mul:{a:opt.mulA||1,d:opt.mulD||1},vis:{a:new Set(),d:new Set()},visT:-9};
  for(const side of['a','d']){const src=side==='a'?atk:def;
    for(const k of KINDS){const n=Math.floor(src[k]||0);if(n<=0)continue;
      const plats=Math.max(1,Math.min(6,Math.ceil(n/Math.max(1,(opt.per||40)))));
      for(let i=0;i<plats;i++){const cnt=Math.floor(n/plats)+(i<n%plats?1:0);if(!cnt)continue;
        B.units.push({id:B.nid++,side,kind:k,n:cnt,n0:cnt,hp:cnt*ST[k].hp,x:0,y:0,sq:'',tx:null,ty:null,stance:side==='a'?'advance':'hold',revealed:-99,cool:0})}}}
  /* place: defenders around the capture point, attackers on the edge the enemy comes from */
  const perp=[-dir[1],dir[0]];
  for(const side of['a','d']){const list=B.units.filter(u=>u.side===side);list.forEach((u,i)=>{const lat=(i-(list.length-1)/2)*1.1,line=ST[u.kind].r>=8?-2:u.kind==='tank'?1:0;
    const d=side==='a'?Math.min(W,H)*.5+3:(side==='d'?1.2+line:0);
    u.x=clamp(cap[0]+dir[0]*d+perp[0]*lat,.5,W-.5);u.y=clamp(cap[1]+dir[1]*d+perp[1]*lat,.5,H-.5);
    if(!walk(B,u.kind,u.x,u.y)){const s=free(B,u);u.x=s[0];u.y=s[1]}})}
  return B}
function tileAt(B,x,y){const tx=Math.floor(x),ty=Math.floor(y);if(tx<0||ty<0||tx>=B.W||ty>=B.H)return'm';return B.map.t[ty][tx]}
function walk(B,k,x,y){if(ST[k].air)return x>=0&&y>=0&&x<B.W&&y<B.H;const c=tileAt(B,x,y);return c!=='w'&&c!=='m'||false}
function free(B,u){for(let r=0;r<8;r++)for(let a=0;a<12;a++){const x=clamp(u.x+Math.cos(a*.5236)*r,.5,B.W-.5),y=clamp(u.y+Math.sin(a*.5236)*r,.5,B.H-.5);if(walk(B,u.kind,x,y))return[x,y]}return[B.cap[0],B.cap[1]]}
function bldAt(B,x,y){const tx=Math.floor(x),ty=Math.floor(y);return(B.map.blds||[]).find(b=>b.x===tx&&b.y===ty&&b.hp>0)}
/* line of sight: mountains always block. Hills block when neither end stands on hills. Forest does not block but hides. */
function los(B,x0,y0,x1,y1){const d=Math.hypot(x1-x0,y1-y0),n=Math.max(1,Math.ceil(d*2));const h0=tileAt(B,x0,y0)==='h',h1=tileAt(B,x1,y1)==='h';
  for(let i=1;i<n;i++){const f=i/n,x=x0+(x1-x0)*f,y=y0+(y1-y0)*f,c=tileAt(B,x,y);if(c==='m')return false;if(c==='h'&&!h0&&!h1&&Math.floor(x)!==Math.floor(x0)&&Math.floor(y)!==Math.floor(y0))return false}
  return true}
const concealed=(B,u)=>!ST[u.kind].air&&tileAt(B,u.x,u.y)==='f';
function visibleTo(B,side){const mine=B.units.filter(u=>u.side===side&&u.n>0),foes=B.units.filter(u=>u.side!==side&&u.n>0),vis=new Set();
  for(const e of foes){let seen=false;const hid=concealed(B,e)||ST[e.kind].stealth&&tileAt(B,e.x,e.y)==='h';
    if(B.t-e.revealed<3)seen=true;
    for(const u of mine){if(seen)break;const s=ST[u.kind],d=Math.hypot(u.x-e.x,u.y-e.y),sight=s.sight+(tileAt(B,u.x,u.y)==='h'?2:0);
      if(d>sight)continue;if(hid&&d>2)continue;if(los(B,u.x,u.y,e.x,e.y))seen=true}
    if(seen)vis.add(e.id)}
  return vis}
function coverMul(B,u){const c=tileAt(B,u.x,u.y);let m=1;if(c==='f')m*=.6;else if(c==='h')m*=.8;
  const b=bldAt(B,u.x,u.y);if(b&&b.b==='fort')m*=.5;else if(b&&b.b==='trench')m*=.6;return m}
function reinforce(B,side,counts){const dir=B.dir,perp=[-dir[1],dir[0]];let i=0;for(const k of KINDS){const n=Math.floor(counts[k]||0);if(n<=0)continue;
  const ex=B.units.find(u=>u.side===side&&u.kind===k&&u.n>0);if(ex&&B.units.filter(u=>u.side===side&&u.kind===k&&u.n>0).length>=6){ex.n+=n;ex.n0+=n;ex.hp+=n*ST[k].hp;continue}
  const d=side==='a'?Math.min(B.W,B.H)*.5+3:1.2,x=clamp(B.cap[0]+dir[0]*d+perp[0]*(i++*1.1-1),.5,B.W-.5),y=clamp(B.cap[1]+dir[1]*d+perp[1]*(i*1.1-1),.5,B.H-.5);
  const u={id:B.nid++,side,kind:k,n,n0:n,hp:n*ST[k].hp,x,y,sq:'',tx:null,ty:null,stance:side==='a'?'advance':'hold',revealed:-99,cool:0};if(!walk(B,k,u.x,u.y)){const s=free(B,u);u.x=s[0];u.y=s[1]}B.units.push(u)}}
function order(B,o){ /* {ids|sq, x,y, stance} */
  for(const u of B.units){if(u.n<=0)continue;if(o.side&&u.side!==o.side)continue;if(o.sq?u.sq===o.sq:(o.ids||[]).includes(u.id)){
    if(o.sq2!==undefined)u.sq=o.sq2;if(o.x!==undefined){u.tx=clamp(o.x,.5,B.W-.5);u.ty=clamp(o.y,.5,B.H-.5)}if(o.clear){u.tx=u.ty=null}if(o.stance)u.stance=o.stance}}}
function assign(B,ids,sq){/* unused */for(const u of B.units)if(ids.includes(u.id))u.sq=sq}
function field(B,gx,gy){const key=(gx|0)+','+(gy|0);B.fields=B.fields||{};if(B.fields[key])return B.fields[key];
  const W=B.W,H=B.H,d=new Int16Array(W*H).fill(-1),sx=clamp(gx|0,0,W-1),sy=clamp(gy|0,0,H-1),q=[sy*W+sx];d[q[0]]=0;
  for(let i=0;i<q.length;i++){const c=q[i],x=c%W,y=(c/W)|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const k=ny*W+nx;if(d[k]>=0)continue;const ch=B.map.t[ny][nx];if(ch==='m'||ch==='w')continue;if(dx&&dy){const a=B.map.t[y][nx],b=B.map.t[ny][x];if(a==='m'||a==='w'||b==='m'||b==='w')continue}d[k]=d[c]+1;q.push(k)}}
  return B.fields[key]=d}
function waypoint(B,u,gx,gy){const d=field(B,gx,gy),W=B.W,H=B.H,cx=Math.floor(u.x),cy=Math.floor(u.y);
  if(cx===(gx|0)&&cy===(gy|0))return[gx,gy];const here=d[cy*W+cx];if(here<0)return[gx,gy];
  let best=null,bv=here;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const v=d[ny*W+nx];if(v>=0&&v<bv){bv=v;best=[nx+.5,ny+.5]}}
  return best||[gx,gy]}
function step(B,dt){if(B.over)return;B.t+=dt;
  if(B.t-B.visT>=1){B.vis={a:visibleTo(B,'a'),d:visibleTo(B,'d')};B.visT=B.t}
  const vis=B.vis,byId=new Map(B.units.map(u=>[u.id,u]));
  for(const u of B.units){if(u.n<=0)continue;const s=ST[u.kind];u.cool=Math.max(0,u.cool-dt);
    /* pick target: nearest visible enemy in range with a clear shot (artillery only needs the side to see it) */
    let tgt=null,bd=1e9;for(const id of vis[u.side]){const e=byId.get(id);if(!e||e.n<=0)continue;const d=Math.hypot(e.x-u.x,e.y-u.y),r=s.r+(tileAt(B,u.x,u.y)==='h'?1.5:0);
      if(d>r||(s.minr&&d<s.minr))continue;const ea=!!ST[e.kind].air;if(ea&&!(s.antiair||u.kind==='inf'||u.kind==='sf'))continue;if(!ea&&s.air&&u.kind==='jet'&&false)continue;if(!ea||!s.air){}if(!ea&&!s.indirect&&!s.air&&!los(B,u.x,u.y,e.x,e.y))continue;if(d<bd){bd=d;tgt=e}}
    u.tgt=tgt?tgt.id:0;
    if(tgt){let dmg=u.n*s.dps*dt*B.opts.dmg*B.mul[u.side];if(BEATS[u.kind].includes(tgt.kind))dmg*=1.5;
      if(u.kind==='inf'&&tgt.kind==='tank')dmg*=.25;if(u.kind==='tank'&&tgt.heavy)dmg*=.9;
      if(ST[tgt.kind].air)dmg*=u.kind==='inf'||u.kind==='sf'?.15:1;else dmg*=coverMul(B,tgt);const bd_=!ST[tgt.kind].air&&bldAt(B,tgt.x,tgt.y);if(bd_&&(bd_.b==='fort'||bd_.b==='trench'))bd_.hp=Math.max(0,bd_.hp-dmg*(ST[u.kind].heavy||u.kind==='bmb'?2:1)/(tgt.n0*ST[tgt.kind].hp)*.12);if(!ST[u.kind].indirect||true)u.revealed=B.t;
      tgt.hp-=dmg;tgt.n=Math.max(0,Math.ceil(tgt.hp/ST[tgt.kind].hp));if(tgt.hp<=0){tgt.hp=0;tgt.n=0}tgt.revealed=Math.max(tgt.revealed,B.t)}
    /* movement */
    let gx=u.tx,gy=u.ty;
    if(gx===null||gx===undefined){ if(u.stance==='advance'||u.stance==='hunt'){gx=B.cap[0];gy=B.cap[1];if(u.stance==='hunt'&&tgt){gx=tgt.x;gy=tgt.y}} }
    if(gx!==null&&gx!==undefined&&!(tgt&&u.stance==='hold'&&u.tx==null)){
      const stopAt=(u.tx==null&&tgt)?1:.3;const wp=waypoint(B,u,gx,gy),dx0=gx-u.x,dy0=gy-u.y,d=Math.hypot(dx0,dy0),dx=wp[0]-u.x,dy=wp[1]-u.y,dl=Math.hypot(dx,dy)||1;
      if(d>stopAt&&!(tgt&&u.tx==null&&bd<s.r*.7)){const c=tileAt(B,u.x,u.y);let sp=s.sp*(c==='f'||c==='h'?.7:1)*dt;sp=Math.min(sp,d);
        let nx=u.x+dx/dl*sp,ny=u.y+dy/dl*sp;
        if(walk(B,u.kind,nx,ny)&&!(s.heavy&&tileAt(B,nx,ny)==='h'&&false)){u.x=nx;u.y=ny}
        else{ /* slide around obstacles */ let ok=false;for(const a of[.6,-.6,1.2,-1.2,1.9,-1.9]){const ca=Math.cos(a),sa=Math.sin(a),vx=dx/d*ca-dy/d*sa,vy=dx/d*sa+dy/d*ca,px=u.x+vx*sp,py=u.y+vy*sp;if(walk(B,u.kind,px,py)){u.x=px;u.y=py;ok=true;break}}
          if(!ok&&d<1)u.tx=u.ty=null}}
      else if(u.tx!=null&&d<=.3){u.tx=u.ty=null}}
  }
  B.units=B.units.filter(u=>u.n>0||B.t-(u.diedAt=u.diedAt||B.t)<2);
  const live=side=>B.units.filter(u=>u.side===side&&u.n>0);
  if(!live('a').length)B.over={won:false,t:B.t};else if(!live('d').length)B.over={won:true,t:B.t};
  else if(B.t>=(B.opts.limit||900)){const wa=live('a').reduce((s,u)=>s+u.hp,0),wd=live('d').reduce((s,u)=>s+u.hp,0);B.over={won:wa>wd,t:B.t,timeout:true}}}
function counts(B,side){const o={};for(const u of B.units)if(u.side===side&&u.n>0)o[u.kind]=(o[u.kind]||0)+u.n;return o}
const api={ST,KINDS,create,step,order,reinforce,assign,los,visibleTo,counts,tileAt};
if(typeof module!=='undefined')module.exports=api;else root.Tactics=api;
})(typeof window!=='undefined'?window:globalThis);
