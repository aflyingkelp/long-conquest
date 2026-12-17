/* Long Conquest rules engine. Pure: the world is rebuilt from everyone's orders. */
const H=36e5,SEASON=2160;
const COLORS=['#e6194b','#3cb44b','#ffe119','#4363d8','#f58231','#911eb4','#42d4f4','#f032e6','#bfef45','#fabed4','#469990','#dcbeff','#9a6324','#fffac8','#800000','#aaffc3'];
const TAC=typeof module!=='undefined'?require('./tactics.js'):Tactics;
const RULES=2,COSTX=30;
const U={ /* attack, defense, money, metal, oil per move; beats = bonus against */
  inf:{n:'Infantry',a:1,d:1.6,m:10,me:0,o:0,beats:['sf'],role:'Cheap defenders. Only infantry, tanks and special forces can capture land. +30% defending mountains and jungle.'},
  tank:{n:'Tanks',a:9,d:6,m:40,me:10,o:.3,beats:['inf','art'],role:'Breakthrough. +30% on plains and desert, weak in mountains and jungle.'},
  art:{n:'Artillery',a:8,d:4,m:30,me:8,o:.1,beats:['inf','aa'],role:'Kills massed infantry. +50% against forts and wears them down in sieges.'},
  sf:{n:'Special forces',a:6,d:5,m:40,me:2,o:0,beats:['art','aa','shield'],role:'Raiders. +40% in mountains and jungle. Can drop as paratroopers.'},
  jet:{n:'Fighter jets',a:12,d:10,m:80,me:15,o:.6,beats:['bmb','drone'],role:'Owns the sky. Carries paratroopers.'},
  bmb:{n:'Bombers',a:24,d:4,m:100,me:20,o:1,beats:['tank','art','navy'],role:'Smashes armor and fleets. Helpless against anti-air and jets.'},
  drone:{n:'Drones',a:7,d:3,m:30,me:5,o:.1,beats:['tank','sf','sub'],role:'Cheap hunter of tanks, special forces and submarines.'},
  aa:{n:'Anti-air',a:1,d:10,m:40,me:10,o:0,beats:['jet','bmb','drone'],role:'Shoots down all aircraft. Weak against artillery and special forces.'},
  navy:{n:'Navy and carriers',a:16,d:16,m:90,me:20,o:.8,beats:['inf','art','sub'],role:'Carries landings, shells coasts and blockades.'},
  sub:{n:'Submarines',a:16,d:8,m:70,me:15,o:.5,beats:['navy'],role:'Sinks fleets and runs blockades. Useless on land.'},
  missile:{n:'Missiles',a:0,d:0,m:150,me:30,o:0,beats:[],role:'Long strike: damages a neighbor, its forts and factories.'},
  shield:{n:'Missile defense',a:0,d:0,m:120,me:25,o:0,beats:[],role:'Each one adds a chance to stop a missile or nuke.'},
  nuke:{n:'Nukes',a:0,d:0,m:1000,me:150,o:0,beats:[],role:'Wipes out 90% of a country. Needs nuclear tech 2.'}};
const TACTIC={frontal:'Frontal push',flank:'Flanking (slower)',blitz:'Blitz (faster)'};
const STANCE={dig:'Dig in',reserve:'Mobile reserve',counter:'Counterattack'};
const counterOf=tac=>Object.keys(STOPS).find(s=>STOPS[s]===tac);
const BEATS={frontal:'counter',flank:'dig',blitz:'reserve'},STOPS={dig:'frontal',reserve:'flank',counter:'blitz'};
const WIDTH={plains:5000,desert:5000,tundra:4000,island:3000,jungle:2200,mountain:2000};
for(const k in U){U[k].m*=COSTX;U[k].me*=COSTX}
const value=(k,n)=>n*(U[k].m+2*U[k].me);
const worth=u=>Object.keys(u).reduce((a,k)=>a+value(k,u[k]),0);
/* every country starts differently: [wealth 1-5, people 1-5, oil 0-3, metal 0-3] */
const STATS={'United States of America':[5,5,3,3],China:[5,5,2,3],India:[3,5,1,2],Russia:[3,4,3,3],Germany:[5,4,0,1],Japan:[5,4,0,1],'United Kingdom':[5,3,1,1],France:[5,3,0,1],Italy:[4,3,0,1],Canada:[4,2,3,3],Australia:[4,2,1,3],Brazil:[3,5,2,3],'South Korea':[4,3,0,1],Spain:[4,3,0,1],Mexico:[3,4,2,2],Indonesia:[3,5,1,2],Turkey:[3,4,0,2],'Saudi Arabia':[4,2,3,0],Iran:[2,4,3,2],Iraq:[2,3,3,0],Kuwait:[4,1,3,0],Qatar:[5,1,3,0],'United Arab Emirates':[4,1,3,0],Norway:[5,1,3,1],Netherlands:[5,2,1,0],Switzerland:[5,1,0,0],Sweden:[4,1,0,3],Poland:[3,3,0,2],Ukraine:[2,3,0,3],Kazakhstan:[2,2,2,3],Nigeria:[2,5,3,0],Egypt:[2,5,1,0],Ethiopia:[1,5,0,0],'DR Congo':[1,5,0,3],Pakistan:[2,5,0,1],Bangladesh:[1,5,0,0],Philippines:[2,5,0,1],Vietnam:[2,5,1,1],Thailand:[3,4,0,1],Argentina:[3,3,1,2],Chile:[3,2,0,3],Peru:[2,3,0,3],Colombia:[2,3,1,1],Venezuela:[1,3,3,1],Algeria:[2,3,3,1],Libya:[2,1,3,0],Angola:[2,2,3,1],'South Africa':[3,3,0,3],Israel:[4,2,0,0],Belgium:[4,2,0,0],Austria:[4,2,0,1],Greenland:[2,1,1,2],Mongolia:[1,1,0,3],Zambia:[1,2,0,3],Guinea:[1,2,0,3],Bolivia:[1,2,2,2]};
const stats=name=>STATS[name]||[1+hash('w'+name)%2,1+hash('m'+name)%3,0,hash('o'+name)%2];
const underdog=name=>{const t=stats(name);return t[0]<=2&&t[0]+t[1]+t[2]+t[3]<=8};
const MOBILE=['inf','tank','art','sf','jet','bmb','drone','aa','navy','sub'],AIR=['jet','bmb','drone'],SEA=['navy','sub'];
const AUTO={guard:'Border guards: free militia keep growing in countries that touch enemies',stance:'Auto stance: when attacked, picks the defense that counters their tactic',reinforce:'Auto reinforce: neighbors send 40% of their troops to a country under attack',repair:'Auto repair: forts, trenches and factories heal over time',ambush:'Auto ambush: sets an ambush on border countries (60 money each)',recruit:'Auto recruit: spends spare money on infantry at the border',tech:'Auto research: buys the cheapest tech when you can afford it twice over'};
const TECH={weapons:'Weapons (+10% attack)',armor:'Armor (+10% defense)',logistics:'Logistics (faster armies)',industry:'Industry (+20% income)',medicine:'Medicine (weaker pandemics)',intel:'Intelligence (better spies)',nuclear:'Nuclear (level 2 unlocks nukes)'};
const GOV={democracy:'Democracy: +income, happier, weaker surprise attacks',monarchy:'Monarchy: steady morale',dictatorship:'Dictatorship: +attack, unhappier, coup risk',communism:'Communism: cheaper units, less money'};
const POL={hightax:'High taxes: more money, unhappier',conscription:'Conscription: cheaper infantry, unhappier',freetrade:'Free trade: richer trade routes',wareconomy:'War economy: more metal, less money',rationing:'Rationing: half food use, unhappier',welfare:'Welfare: happier, costs money',censorship:'Press censorship: fewer revolts, weaker spying defense'};
const GEN={attacker:'Attacker (+attack)',defender:'Defender (+defense)',logistician:'Logistician (ignores supply penalty)'};
const GNAMES=['Okafor','Silva','Novak','Haruki','Vidal','Brandt','Amari','Castellan','Ivers','Qureshi','Lund','Moreau'];
const TERRAIN={mountain:['Afghanistan','Nepal','Bhutan','Switzerland','Austria','Tajikistan','Kyrgyzstan','Peru','Bolivia','Chile','Georgia','Armenia','Ethiopia','Lesotho','Iran','Andorra','Albania','Montenegro','North Korea'],
 desert:['Saudi Arabia','Egypt','Libya','Algeria','Mauritania','Mali','Niger','Chad','Sudan','Western Sahara','Namibia','Oman','Yemen','Iraq','Jordan','Turkmenistan','Uzbekistan','Mongolia','Australia','United Arab Emirates'],
 jungle:['Brazil','Colombia','DR Congo','Congo','Gabon','Cameroon','Indonesia','Malaysia','Papua New Guinea','Myanmar','Laos','Vietnam','Cambodia','Guyana','Suriname','Panama','Costa Rica'],
 tundra:['Russia','Canada','Greenland','Iceland','Finland','Norway','Sweden'],
 island:['Fiji','Bahamas','Falkland Islands','Cyprus','Northern Cyprus','Japan','Taiwan','Philippines','New Zealand','Madagascar','Cuba','Jamaica','Puerto Rico','Sri Lanka','Vanuatu','Solomon Islands','New Caledonia','Trinidad and Tobago','French Southern Lands','United Kingdom','Ireland']};
const DEFB={mountain:1.4,jungle:1.3,tundra:1.2,desert:1.1,island:1.2,plains:1};
const OIL=['Saudi Arabia','Russia','United States of America','Iran','Iraq','Kuwait','Venezuela','Canada','Nigeria','Libya','United Arab Emirates','Qatar','Norway','Kazakhstan','Algeria','Angola','Brazil','Mexico'];
const WEATHER=['clear','clear','clear','clear','storm','snow','fog','heat'],SEASONS=['spring','summer','autumn','winter'];
const ACH=[['First blood','Win a battle',p=>p.wins>=1],['Warlord','Win 10 battles',p=>p.wins>=10],['Empire','Hold 10 countries',p=>p.peak>=10],['Superpower','Hold 30 countries',p=>p.peak>=30],['Iron wall','Defend successfully 3 times',p=>p.holds>=3],['Snake','Break a treaty or attack without warning',p=>p.betrayals>=1],['Doomsday','Use a nuke',p=>p.nukes>=1]];
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,0x5bd1e995);return(h^h>>>15)>>>0};
const rnd=(...k)=>hash(k.join('|'))/4294967296;
const sum=u=>Object.values(u).reduce((a,b)=>a+b,0);
const terrain=name=>Object.keys(TERRAIN).find(k=>TERRAIN[k].includes(name))||'plains';
const seasonAt=h=>SEASONS[Math.floor(h/168)%4];
const weatherAt=(i,h)=>WEATHER[Math.floor(rnd('wx',i,Math.floor(h/12))*WEATHER.length)];
const pair=(a,b)=>a<b?a+'+'+b:b+'+'+a;

/* base maps: every country has a small local map where buildings go. Where you build decides how hard you are to crack. */
const BW=24,BH=16,BLD={fac:{n:'Factory',m:200*COSTX,me:40*COSTX,max:5,ok:'pfh'},infra:{n:'Infrastructure',m:150*COSTX,me:20*COSTX,max:5,ok:'pfh'},fort:{n:'Fort',m:120*COSTX,me:30*COSTX,max:4,ok:'pfhm'},trench:{n:'Trench',m:40*COSTX,me:0,max:6,ok:'pfh'}};
const TMULT={fort:{p:1,f:1.1,h:1.3,m:1.5},trench:{p:1,f:1.25,h:1.15,m:1}};
const LINE={inf:0,sf:0,tank:1,drone:1,navy:1,art:2,aa:2,jet:2,bmb:2,sub:2},LINEW=[3,1.5,.4];
const baseCache={};
function vnoise(x,y,s){const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),r=(a,b)=>rnd('bn',s,a,b);
  return(r(ix,iy)*(1-u)+r(ix+1,iy)*u)*(1-v)+(r(ix,iy+1)*(1-u)+r(ix+1,iy+1)*u)*v}
function baseMap(i,MAP){if(baseCache[i])return baseCache[i];
  const name=MAP[i].n,ter=terrain(name),coast=MAP[i].s.length>0,mt={mountain:.5,tundra:.72,desert:.74,jungle:.74,island:.8,plains:.72}[ter],ht=mt-.13,ft={jungle:.38,tundra:.7,plains:.62,island:.6,mountain:.66,desert:2}[ter];
  const side=hash('side'+name)%4,vert=hash('rv'+name)%2,ph=rnd('ph',name)*6.28,rx=BW*(.3+.4*rnd('rx',name)),ry=BH*(.3+.4*rnd('ry',name)),river=ter!=='desert'&&hash('riv'+name)%3!==0;
  const t=[];
  for(let y=0;y<BH;y++){let row='';for(let x=0;x<BW;x++){
    const h=vnoise(x/5,y/5,name+'h')*.65+vnoise(x/2.3,y/2.3,name+'g')*.35,m=vnoise(x/4+9,y/4,name+'m');
    let c=h>mt?'m':h>ht?'h':m>ft?'f':'p';
    if(river&&(vert?Math.abs(x-(rx+3*Math.sin(y*.55+ph)))<.75:Math.abs(y-(ry+2.2*Math.sin(x*.5+ph)))<.75))c='w';
    const ds=[y,BW-1-x,BH-1-y,x][side];
    if(coast&&ds<1.4+2.6*vnoise((side%2?y:x)/3,5,name+'c'))c='w';
    if(ter==='island'&&Math.min(x,y,BW-1-x,BH-1-y)<1+1.6*vnoise(x/3,y/3,name+'i'))c='w';
    if(c==='w'&&x>=8&&x<=15&&y>=5&&y<=10)c='p';
    row+=c}t.push(row)}
  const bm={t,ter,coast,side};return baseCache[i]=bm}
const tileAt=(bm,x,y)=>bm.t[y]?.[x]||'w';
function approachDir(i,from,MAP){const a=MAP[i].c,b=MAP[from].c,sx=b[0]-a[0],sy=b[1]-a[1],gx=sx/64+sy/32,gy=sy/32-sx/64,l=Math.hypot(gx,gy)||1;return[gx/l,gy/l]}
function exposure(tx,ty,dir){const px=(tx+.5-BW/2)/(BW/2),py=(ty+.5-BH/2)/(BH/2);return Math.max(0,Math.min(1,.5+.5*(px*dir[0]+py*dir[1])))}
function adj(bm,x,y,pred){let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&pred(tileAt(bm,x+dx,y+dy)))n++;return n}
/* how well a building is shielded: natural walls around it, forts nearby, and distance from the enemy */
function coverOf(blds,bm,b,dir){const nat=adj(bm,b.x,b.y,t=>t==='m'||t==='w'),forts=blds.filter(f=>f.b==='fort'&&Math.hypot(f.x-b.x,f.y-b.y)<=3.2).length;
  return Math.min(.85,.1*nat+.12*forts+.3*(1-exposure(b.x,b.y,dir)))}
function chokeOf(bm,dir){let wall=0,n=0;for(let y=0;y<BH;y++)for(let x=0;x<BW;x++)if(exposure(x,y,dir)>.62){n++;const q=bm.t[y][x];if(q==='m'||q==='w')wall++}return Math.min(.25,wall/(n||1)*.6)}
function defMult(x,i,from,MAP){const bm=baseMap(i,MAP),dir=approachDir(i,from,MAP);let f=0,t=0;
  for(const b of x.blds){if(b.hp<=0)continue;const w=.35+.65*exposure(b.x,b.y,dir),tm=TMULT[b.b]?.[tileAt(bm,b.x,b.y)]||1;if(b.b==='fort')f+=.25*tm*w*b.hp;else if(b.b==='trench')t+=.12*tm*w*b.hp}
  return(1+f+t)*(1+chokeOf(bm,dir))}
const recount=x=>{for(const k in BLD)x[k]=x.blds.filter(b=>b.b===k).length};
function autoPlace(x,i,type,MAP){const bm=baseMap(i,MAP),d=BLD[type];if(x.blds.filter(b=>b.b===type).length>=d.max)return false;
  const dirs=MAP[i].l.map(j=>approachDir(i,j,MAP)),occ=new Set(x.blds.map(b=>b.x+','+b.y));let best=null,bs=-1e9;
  for(let y=0;y<BH;y++)for(let X=0;X<BW;X++){const t=bm.t[y][X];if(!d.ok.includes(t)||occ.has(X+','+y))continue;
    const e=dirs.length?dirs.reduce((a,v)=>a+exposure(X,y,v),0)/dirs.length:.5,dc=Math.hypot(X-BW/2,y-BH/2)/10;let sc=rnd('ap',i,type,X,y)*.25;
    if(type==='fac')sc+=.12*adj(bm,X,y,q=>q==='m'||q==='w')-.5*e-.1*dc;else if(type==='fort')sc+=e*.8+(TMULT.fort[t]||1)-.1*dc;else if(type==='trench')sc+=e*.8+(TMULT.trench[t]||1)-.1*dc;else sc-=dc;
    if(sc>bs){bs=sc;best={b:type,x:X,y,hp:1}}}
  if(!best)return false;x.blds.push(best);recount(x);return true}
function knock(x,i,type,n,seed,MAP){for(let k=0;k<n;k++){const list=x.blds.filter(b=>b.b===type);if(!list.length)break;
  const bm=baseMap(i,MAP),dir=MAP[i].l.length?approachDir(i,MAP[i].l[0],MAP):[0,0];
  const pick=type==='fac'?list.sort((a,b)=>coverOf(x.blds,bm,a,dir)-coverOf(x.blds,bm,b,dir))[0]:list[Math.floor(rnd('kn',seed,k)*list.length)];
  x.blds.splice(x.blds.indexOf(pick),1)}recount(x)}
function shrink(u,L,dep,seed){const tot=worth(u);if(!tot||L<=0)return{...u};let W=0;for(const k in u)W+=value(k,u[k])*LINEW[(dep&&dep[k])??LINE[k]??1];W/=tot;
  const r={};for(const k in u){const w=LINEW[(dep&&dep[k])??LINE[k]??1],f=Math.min(.95,L*w/(W||1)),v=u[k]*(1-f),n=Math.floor(v)+(rnd(seed,k)<v%1?1:0);if(n>0)r[k]=n}return r}

function sim(world,players,now,MAP,ck){
  const gh=t=>(t-world.start)/H*world.speed,end=Math.min(gh(now),SEASON),ROUND=2*world.speed/3600,ROUNDS=6,TSTEPS=4;
  const c=MAP.map((m,i)=>({o:null,u:{inf:20+12*stats(m.n)[1]+hash('n'+i)%25,aa:stats(m.n)[0],tank:2*Math.max(0,stats(m.n)[0]-2),art:stats(m.n)[1]},st:['dig','reserve','counter'][hash('st'+i)%3],occupied:0,hit:null,fac:0,infra:0,fort:0,trench:0,happy:70,pop:5+hash('p'+i)%20,vet:0,fallout:0,sick:0,ambush:0,block:null,ter:terrain(m.n),blds:[],dep:{}}));
  const P={},moves=[],battles=[],listings=[],news=[],chat=[],reports=[],treaty={},offers=[],wars={},council=[],events=[],fx=[];
  const banned=new Set(world.banned||[]);
  let nukeBan=false,ceasefire=0;const worldSanction={};
  if(ck&&ck.c&&ck.c.length===c.length){c.splice(0,c.length,...ck.c);Object.assign(P,ck.P);moves.push(...ck.moves);battles.push(...ck.battles);listings.push(...ck.listings);news.push(...ck.news);chat.push(...ck.chat);reports.push(...ck.reports);Object.assign(treaty,ck.treaty);offers.push(...ck.offers);Object.assign(wars,ck.wars);council.push(...ck.council);events.push(...ck.events);fx.push(...ck.fx);nukeBan=ck.nukeBan;ceasefire=ck.ceasefire;Object.assign(worldSanction,ck.worldSanction);
    for(const b of battles)if(b.tb){b.tb.vis={a:new Set(),d:new Set()};b.tb.visT=-9}}
  else ck=null;
  const say=(t,s,to)=>news.push({t,s,to});
  const has=(a,b,k)=>!!treaty[pair(a,b)]?.[k];
  const friends=(a,b)=>a===b||has(a,b,'ally')||has(a,b,'vassal');
  const owned=id=>c.map((x,i)=>i).filter(i=>c[i].o===id);
  const alive=id=>c.some(x=>x.o===id)||moves.some(m=>m.id===id&&!m.fake)||battles.some(b=>b.id===id);
  const tech=(id,k)=>P[id]?.tech[k]||0;

  const orders=[];
  Object.keys(players).sort().forEach(id=>{const p=players[id];if(banned.has(id)||p.season!==world.start||!Array.isArray(p.orders))return;
    if(P[id]){P[id].name=String(p.name||P[id].name).slice(0,18)}else P[id]={id,name:String(p.name||'Unnamed').slice(0,18),joined:null,money:0,food:300,oil:0,metal:0,inc:null,tech:{},gov:'democracy',pol:{},auto:{guard:1,stance:1,reinforce:1,repair:1,ambush:1,recruit:0,tech:0},morale:70,weary:0,gens:[],pows:{},debt:0,capital:null,
      wins:0,losses:0,holds:0,kills:0,betrayals:0,nukes:0,peak:0,intel:{},decoded:{},spyAt:-9,propAt:-9,govAt:-99,market:0};
    p.orders.forEach((o,n)=>{if(o&&typeof o.t==='number'&&o.t>=world.start&&o.t<=now+12e4)orders.push({...o,id,n,h:gh(Math.min(o.t,now))})})});
  orders.sort((a,b)=>a.h-b.h||(a.id<b.id?-1:a.id>b.id?1:a.n-b.n));

  const addUnits=(x,u)=>{for(const k in u)if(u[k]>0)x.u[k]=(x.u[k]||0)+u[k]};
  const scale=(u,f,seed)=>{const r={};for(const k in u){const v=u[k]*f,w=Math.floor(v)+(rnd(seed,k)<v%1?1:0);if(w>0)r[k]=w}return r};
  const linked=(id,i)=>{const cap=P[id].capital;if(cap===null||c[cap].o!==id)return false;const seen=new Set([cap]),q=[cap];while(q.length){const a=q.pop();if(a===i)return true;for(const b of [...MAP[a].l,...MAP[a].s])if(!seen.has(b)&&c[b].o===id){seen.add(b);q.push(b)}}return false};

  function power(u,id,x,i,h,attacking,foe){
    const total=worth(foe)||1,w=weatherAt(i,h),rough=x.ter==='mountain'||x.ter==='jungle',p=P[id];let v=0,air=0;
    for(const k in u){if(!(u[k]>0))continue;
      const share=U[k].beats.reduce((a,t)=>a+value(t,foe[t]||0),0)/total;
      let q=u[k]*(attacking?U[k].a:U[k].d)*(1+share);
      if(k==='tank')q*=rough?.6:(x.ter==='plains'||x.ter==='desert'?1.3:1);
      if(k==='sf'&&rough)q*=1.4;
      if(k==='inf'&&rough&&!attacking)q*=1.3;
      if(k==='art'&&x.fort&&attacking)q*=1.5;
      if(AIR.includes(k))air+=q;else v+=q}
    air*=1/(1+2*value('aa',foe.aa||0)/total);
    if(w==='storm')air*=.6;if(w==='fog')air*=.7;v+=air;
    const size=worth(u),width=WIDTH[x.ter];if(size>width)v*=(width+(size-width)*.35)/size;
    if(attacking&&(w==='snow'||(seasonAt(h)==='winter'&&x.ter==='tundra')))v*=.75;
    if(attacking&&w==='heat'&&x.ter==='desert')v*=.8;
    if(p){v*=1+.1*tech(id,attacking?'weapons':'armor');v*=.7+p.morale/230;v*=1-p.weary/250;
      if(p.gov==='dictatorship'&&attacking)v*=1.1}
    return v;
  }
  const lose=(id,x)=>{const p=P[id];if(p){p.morale=Math.max(0,p.morale-5);p.losses++}};

  function capture(x,i,id,h){
    const old=x.o;x.o=id;x.blds=x.blds.filter(b=>b.b!=='trench'&&!(b.b==='fort'&&b.hp<.5));x.blds.forEach(b=>b.hp=1);recount(x);x.ambush=0;x.block=null;x.happy=35;x.vet=0;
    if(old){const q=P[old];if(q.capital===i){q.morale=Math.max(0,q.morale-25);q.capital=owned(old)[0]??null;say(h,q.name+' lost their capital, '+MAP[i].n)}
      if(!owned(old).length)say(h,q.name+' was knocked out')}
    const p=P[id];if(p){if(p.capital===null||c[p.capital].o!==id)p.capital=i;p.peak=Math.max(p.peak,owned(id).length)}
  }

  function arrive(m,h){
    const x=c[m.to],p=P[m.id],name=MAP[m.to].n;
    if(m.fake)return;
    if(m.mode==='blockade'){x.block={id:m.id,u:m.u,from:m.from};say(h,p.name+' blockaded '+name);return}
    if(x.o&&friends(m.id,x.o)){addUnits(x,m.u);const ab=battles.find(b=>b.to===m.to);if(ab&&ab.tb)TAC.reinforce(ab.tb,'d',m.u);return}
    if(!x.o&&m.ret){capture(x,m.to,m.id,h);addUnits(x,m.u);return}
    if(x.o&&(has(m.id,x.o,'nap')||ceasefire>h)){const back=c[m.from];if(back.o===m.id)addUnits(back,m.u);return}
    const active=battles.find(b=>b.to===m.to);
    if(active){
      if(active.id===m.id){addUnits({u:active.atk},m.u);if(active.tb)TAC.reinforce(active.tb,'a',m.u);active.aw0+=worth(m.u);if(!active.pincer&&m.from!==active.from){active.pincer=true;active.modA*=1.2}say(h,p.name+' sent reinforcements to '+name);fx.push({t:h,k:'reinforce',to:m.to,by:m.id,key:m.key});return}
      moves.push({...m,eta:active.next+ROUND*ROUNDS+.001});return}
    const def=x.o,q=P[def];
    let atk={...m.u},ambushed=0;
    if(x.ambush){atk=scale(atk,.75,'amb'+m.key);ambushed=1;x.ambush=0}
    let modA=1;const gen=p.gens.find(g=>g.id===m.gen);
    if(gen&&gen.trait==='attacker')modA*=1.15+.05*gen.lvl;
    if(!(gen&&gen.trait==='logistician')&&!linked(m.id,m.from))modA*=.75;
    modA*=1+.07*Math.min(3,m.vet);
    if(m.mode==='amphib')modA*=atk.navy?1:.6;else if(m.sea)modA*=.8;
    if(m.mode==='para')modA*=.85;
    if(q&&m.surprise&&p.gov==='democracy')modA*=.85;
    const pincer=moves.some(n=>n.id===m.id&&!n.fake&&n.to===m.to&&n.from!==m.from&&n.eta-h<=1)||(x.hit&&x.hit.id===m.id&&x.hit.from!==m.from&&h-x.hit.t<=1);
    if(pincer)modA*=1.2;
    x.hit={id:m.id,from:m.from,t:h};
    battles.push({key:m.key,id:m.id,def,from:m.from,to:m.to,atk,atk0:{...atk},d0:{...x.u},aw0:worth(atk),dw0:worth(x.u),mode:m.mode,tac:m.tac,gen:m.gen,vet:m.vet,sea:m.sea,
      start:h,next:h+ROUND,r:0,focus:'units',modA,pincer,ambushed,log:[],dep:{...(c[m.from].dep||{})},prev:{a:{...atk},d:{...x.u},h}});
    {const nb=battles[battles.length-1],bm_=baseMap(m.to,MAP),gd=q&&q.gens.find(g=>g.trait==='defender');
    const mulD=(1+.07*x.vet)*(gd?1.1+.05*gd.lvl:1)*(q&&q.capital===m.to&&underdog(MAP[m.to].n)?1.3:1)*DEFB[x.ter];
    nb.tb=TAC.create({t:bm_.t,blds:x.blds.map(v=>({b:v.b,x:v.x,y:v.y,hp:v.hp}))},atk,x.u,{dir:approachDir(m.to,m.from,MAP),cap:[BW/2,BH/2],mulA:modA,mulD,per:Math.max(40,Math.ceil(Math.max(sum(atk),sum(x.u))/30))})}
    fx.push({t:h,k:'clash',from:m.from,to:m.to,by:m.id,vs:def,key:m.key,mode:m.mode});
    say(h,`${p.name} attacked ${name}${q?' ('+q.name+')':''}: the battle has begun`,q?def:undefined);
    if(q&&q.auto.stance&&!(x.manual>=h))x.st=counterOf(m.tac)||x.st;
    if(q&&q.auto.reinforce){let sent=0;for(const j of MAP[m.to].l){if(c[j].o!==def||j===m.from||battles.some(v=>v.to===j))continue;const u={};for(const k of MOBILE){if(k==='aa'||SEA.includes(k))continue;const n=Math.floor((c[j].u[k]||0)*.4);if(n>0){u[k]=n;c[j].u[k]-=n}}
      if(sum(u)){moves.push({id:def,from:j,to:m.to,u,mode:'move',tac:'frontal',sea:false,start:h,eta:h+.5,key:def+':auto'+h+':'+j,vet:c[j].vet});sent++}}
      if(sent)say(h,`${q.name}'s border guards rushed help to ${name}`,def)}
  }

  /* a battle runs in rounds. Between rounds both sides can change tactics, focus fire or send reinforcements. */
  function round(b){
    const h=b.next,x=c[b.to],p=P[b.id],q=P[x.o];b.next=h+ROUND;b.r++;
    if(x.o===b.id){const back=c[b.from];addUnits(x,b.atk);battles.splice(battles.indexOf(b),1);return}
    const prev={a:{...b.atk},d:{...x.u},h};
    const tb=b.tb;for(let s=0;s<TSTEPS&&!tb.over;s++)TAC.step(tb,.5);
    const ca=TAC.counts(tb,'a'),cd=TAC.counts(tb,'d');
    for(const k of TAC.KINDS){if(b.atk[k]||ca[k])b.atk[k]=ca[k]||0;if(x.u[k]||cd[k])x.u[k]=cd[k]||0}
    for(const bl of tb.map.blds){const o=x.blds.find(v=>v.x===bl.x&&v.y===bl.y&&v.b===bl.b);if(o)o.hp=Math.min(o.hp,bl.hp)}
    b.prev=prev;
    if(tb.over)finish(b,tb.over.won,h);
  }
  function finish(b,won,h){
    battles.splice(battles.indexOf(b),1);
    const x=c[b.to],p=P[b.id],def=b.def,q=P[def],name=MAP[b.to].n,bm=baseMap(b.to,MAP),dir=approachDir(b.to,b.from,MAP);
    const before=sum(b.atk0),dbefore=sum(b.d0),dead=before-sum(b.atk),dkilled=Math.max(0,dbefore-sum(x.u));
    p.kills+=dkilled;if(q)q.kills+=dead;p.weary=Math.min(100,p.weary+2);if(q)q.weary=Math.min(100,q.weary+1);
    let taken=0;const gen=p.gens.find(g=>g.id===b.gen);
    if(won){
      taken=Math.round(dbefore*.3);if(taken&&def)p.pows[def]=(p.pows[def]||0)+taken;
      x.blds=x.blds.filter((bl,n)=>!(bl.b==='fac'&&(bl.hp<.35||rnd('f',b.key,n)<.6*(1-coverOf(x.blds,bm,bl,dir)))));
      x.u={};x.st='dig';x.occupied=h+12;capture(x,b.to,b.id,h);addUnits(x,b.atk);x.vet=Math.min(3,b.vet+1);
      p.wins++;p.morale=Math.min(100,p.morale+4);if(q)lose(def,x);
      if(gen){gen.xp++;gen.lvl=Math.min(3,Math.floor(gen.xp/3))}
    }else{
      x.vet=Math.min(3,x.vet+1);x.blds.forEach(bl=>bl.hp=1);if(q){q.holds++;q.morale=Math.min(100,q.morale+2)}
      const back=c[b.from];if(back.o===b.id)addUnits(back,b.atk);lose(b.id,x);
    }
    const last=b.log[b.log.length-1]||{A:0,D:0,tac:b.tac,st:x.st,out:0};
    fx.push({t:h,k:'battle',from:b.from,to:b.to,won,by:b.id,vs:def,mode:b.mode,key:b.key,u:b.atk0,gone:dead,rounds:b.r});
    const title=p.name+(won?' took ':' was repelled from ')+name+(q?' ('+q.name+')':'');
    say(h,title);
    reports.push({t:h,ids:[b.id,def],title,lines:[`Terrain ${x.ter}, weather ${weatherAt(b.to,h)}, ${seasonAt(h)}`,
      ...b.log.map(l=>`Round ${l.r}: attack ${l.A} against defense ${l.D}, ${TACTIC[l.tac]} against ${STANCE[l.st]}${l.out>0?' (attacker read them)':l.out<0?' (defender read it)':''}, ${l.a} attackers and ${l.d} defenders left`),
      ...(b.pincer?['Pincer attack from two directions, +20%']:[]),`Attackers lost ${dead} of ${before}${b.ambushed?' (ambushed on the way in)':''}`,
      won?`Defenders lost ${dkilled} of ${dbefore}, ${taken} captured`:`Defenders lost ${dkilled} of ${dbefore}`]});
  }

  function strike(o,h){
    const p=P[o.id],from=c[o.from],x=c[o.to],w=o.w==='nuke'?'nuke':'missile';
    if(!from||!x||from.o!==o.id||!(from.u[w]>0)||o.from===o.to)return;
    if(x.o&&(friends(o.id,x.o)||has(o.id,x.o,'nap'))||ceasefire>h)return;
    if(w==='nuke'&&nukeBan){say(h,p.name+' defied the nuclear ban');p.money=Math.floor(p.money/2)}
    from.u[w]--;const q=P[x.o],boom={t:h,k:w,from:o.from,to:o.to,by:o.id,vs:x.o,key:o.id+':'+o.n};fx.push(boom);
    if((x.u.shield||0)>0&&rnd('int',o.id,o.n)<Math.min(.85,.35*x.u.shield)){x.u.shield--;boom.stopped=true;say(h,`Missile defense in ${MAP[o.to].n} stopped a ${w} from ${p.name}`);return}
    if(w==='nuke'){p.nukes++;x.u=scale(x.u,.1,'n'+o.n);x.blds=[];recount(x);x.pop=Math.ceil(x.pop*.3);x.fallout=h+72;x.happy=5;
      for(const i of MAP[o.to].l){c[i].fallout=Math.max(c[i].fallout,h+24)}
      for(const k in P)P[k].morale=Math.max(0,P[k].morale-5);p.weary=Math.min(100,p.weary+30)}
    else{x.u=scale(x.u,.75,'m'+o.n);if(x.fac&&rnd('mf',o.id,o.n)<.5)knock(x,o.to,'fac',1,'m'+o.n,MAP);if(x.fort)knock(x,o.to,'fort',1,'mm'+o.n,MAP)}
    if(q&&!wars[pair(o.id,x.o)]){p.betrayals++;wars[pair(o.id,x.o)]=h}
    say(h,`${p.name} hit ${MAP[o.to].n} with a ${w==='nuke'?'NUKE':'missile'}`);
  }

  function launch(o,h){
    const p=P[o.id],a=c[o.from],m=MAP[o.from],t=c[o.to];if(!a||!t||a.o!==o.id||o.from===o.to)return;
    const mode=['assault','siege','amphib','para','blockade','move','feint'].includes(o.mode)?o.mode:'assault';
    const byLand=m.l.includes(o.to),bySea=m.s.includes(o.to),two=byLand||bySea||[...m.l,...m.s].some(j=>MAP[j].l.includes(o.to));
    if(mode==='para'?!two:!byLand&&!bySea)return;
    if(mode!=='move'&&mode!=='feint'&&moves.filter(v=>v.id===o.id&&!v.ret&&!v.fake).length>=3+tech(o.id,'logistics'))return say(h,'Too many armies in the field at once',o.id);
    const tac=TACTIC[o.tac]?o.tac:'frontal';
    const u={};for(const k of MOBILE){const n=Math.min(Math.floor(o.u?.[k]||0),a.u[k]||0);if(n>0)u[k]=n}
    if(mode==='para'){for(const k in u)if(!['inf','sf','jet'].includes(k))delete u[k];if(!u.jet)return}
    if(mode==='blockade'){for(const k in u)if(!SEA.includes(k))delete u[k]}
    if(!sum(u))return;
    if(byLand&&mode!=='para')for(const k of SEA)delete u[k];
    if(!sum(u))return;
    const fuel=Math.ceil(Object.keys(u).reduce((s,k)=>s+u[k]*U[k].o,0));
    const hostile=t.o&&!friends(o.id,t.o);
    if(mode==='move'&&!(t.o&&friends(o.id,t.o)))return;
    if(hostile&&mode!=='move'&&(has(o.id,t.o,'nap')||ceasefire>h))return;
    const onlyAir=Object.keys(u).every(k=>AIR.includes(k));
    let dur=onlyAir||mode==='para'?.5:byLand?1:3;if(mode==='siege')dur+=12;
    dur*=tac==='blitz'?.7:tac==='flank'?1.3:1;dur*=1-.15*tech(o.id,'logistics');dur*=1-.03*Math.min(5,a.infra);
    if(!byLand&&weatherAt(o.to,h)==='storm')dur*=1.5;
    if(p.oil<fuel)dur*=2;
    const key=o.id+':'+o.n;
    if(mode==='feint'){moves.push({id:o.id,from:o.from,to:o.to,u,fake:true,mode:'assault',tac:'frontal',start:h,eta:h+dur,key});return}
    p.oil=Math.max(0,p.oil-fuel);
    let surprise=false;
    if(hostile&&mode!=='move'){const w=wars[pair(o.id,t.o)];if(w===undefined||h-w<1){surprise=true;p.betrayals++;p.weary=Math.min(100,p.weary+10);if(w===undefined)wars[pair(o.id,t.o)]=h}}
    for(const k in u)a.u[k]-=u[k];
    moves.push({id:o.id,from:o.from,to:o.to,u,mode,tac,sea:!byLand,start:h,eta:h+dur,key,gen:o.gen,vet:a.vet,surprise});
  }

  function pass(prop,h){
    const yes=Object.values(prop.votes).filter(v=>v).length,no=Object.values(prop.votes).length-yes,ok=yes>no;
    const label={nukes:'ban nukes',ceasefire:'a 24 hour ceasefire',sanction:'sanction '+(P[prop.who]?.name||'?')}[prop.type];
    say(h,`World council ${ok?'passed':'rejected'}: ${label} (${yes} to ${no})`);
    if(!ok)return;if(prop.type==='nukes')nukeBan=true;else if(prop.type==='ceasefire')ceasefire=h+24;else worldSanction[prop.who]=h+72;
  }

  function apply(o){
    const h=o.h,p=P[o.id],x=c[o.c],q=P[o.who],other=q&&o.who!==o.id&&q.joined!==null;
    if(o.k==='chat'){const text=String(o.text||'').slice(0,200);if(text)chat.push({t:h,id:o.id,to:other?o.who:null,text});return}
    if(o.k==='report'){events.push({t:h,by:o.id,who:o.who,why:String(o.text||'').slice(0,200)});return}
    if(o.k==='join'){
      if(alive(o.id))return;
      const free=c.map((v,i)=>i).filter(i=>!c[i].o);
      let pool=free.filter(i=>MAP[i].l.length>1&&MAP[i].l.every(j=>!c[j].o));if(!pool.length)pool=free;if(!pool.length)return;
      const k=pool[hash(o.id+o.t)%pool.length],y=c[k];y.o=o.id;const[wealth,people,oil,metal]=stats(MAP[k].n),small=underdog(MAP[k].n);
      y.u={inf:50+20*people,tank:2*wealth,aa:wealth,art:2*people,sf:small?15:0};y.blds=[];for(let n=0;n<(wealth>=4?2:1);n++)autoPlace(y,k,'fac',MAP);autoPlace(y,k,'infra',MAP);recount(y);y.happy=70;y.st='dig';
      if(p.joined===null){p.money=300+180*wealth+(small?250:0);p.oil=60+70*oil;p.metal=60+50*metal}
      p.capital=k;fx.push({t:h,k:'join',to:k,by:o.id,key:o.id});if(p.joined===null)p.joined=h;else{p.money=Math.max(p.money,300);p.morale=60;p.weary=0}p.peak=Math.max(p.peak,1);say(h,p.name+' rose to power in '+MAP[k].n);return}
    if(p.joined===null)return;
        if(!alive(o.id))return;
    switch(o.k){
    case'go':launch(o,h);break;
    case'retreat':{const bi=battles.findIndex(b=>b.id===o.id&&b.key===o.key);
      if(bi>=0){const b=battles[bi];battles.splice(bi,1);moves.push({id:b.id,from:b.to,to:b.from,u:b.atk,mode:'move',tac:'frontal',start:h,eta:h+1,key:b.key+'r',ret:true,vet:b.vet,sea:b.sea});c[b.to].blds.forEach(bl=>bl.hp=1);say(h,p.name+' pulled back from '+MAP[b.to].n);fx.push({t:h,k:'retreat',to:b.to,by:b.id,key:b.key});break}
      const i=moves.findIndex(m=>m.id===o.id&&m.key===o.key);if(i<0)break;const m=moves[i];if(m.ret)break;
      if(m.fake){moves.splice(i,1);break}const gone=h-m.start;[m.from,m.to]=[m.to,m.from];m.ret=true;m.mode='move';m.start=h-Math.max(0,m.eta-m.start-gone);m.eta=h+gone;
      if(c[m.to].o!==o.id)moves.splice(i,1);break}
    case'build':{if(!x||x.o!==o.id||!U[o.u])break;const d=U[o.u];let n=Math.floor(o.amt);if(!(n>0))break;
      if(o.u==='nuke'&&tech(o.id,'nuclear')<2)break;if(!['inf','sf'].includes(o.u)&&!x.fac)break;
      if(SEA.includes(o.u)&&!MAP[o.c].s.length)break;
      let price=d.m*(p.gov==='communism'?.85:1);if(o.u==='inf'&&p.pol.conscription)price*=.6;
      n=Math.min(n,Math.floor(p.money/price),d.me?Math.floor(p.metal/d.me):n,500);if(n<1)break;
      p.money-=price*n;p.metal-=d.me*n;addUnits(x,{[o.u]:n});fx.push({t:h,k:'build',to:o.c,by:o.id,unit:o.u,secret:true,key:o.id+':'+o.n});break}
    case'improve':{if(!x||x.o!==o.id)break;const d=BLD[o.what];if(!d||x.blds.filter(b=>b.b===o.what).length>=d.max||p.money<d.m||p.metal<d.me)break;
      if(Number.isInteger(o.tx)&&Number.isInteger(o.ty)){const bm=baseMap(o.c,MAP);if(o.tx<0||o.ty<0||o.tx>=BW||o.ty>=BH||!d.ok.includes(bm.t[o.ty][o.tx])||x.blds.some(b=>b.x===o.tx&&b.y===o.ty))break;x.blds.push({b:o.what,x:o.tx,y:o.ty,hp:1});recount(x)}
      else if(!autoPlace(x,o.c,o.what,MAP))break;
      p.money-=d.m;p.metal-=d.me;break}
    case'demolish':{if(!x||x.o!==o.id)break;const n=x.blds.findIndex(b=>b.x===o.tx&&b.y===o.ty);if(n<0)break;const d=BLD[x.blds[n].b];x.blds.splice(n,1);recount(x);p.money+=Math.floor(d.m/2);break}
    case'deploy':if(x&&x.o===o.id&&MOBILE.includes(o.u)&&[0,1,2].includes(o.line))x.dep={...x.dep,[o.u]:o.line};break;
    case'tsq':{const b=battles.find(v=>v.key===o.key&&v.tb);if(!b)break;const side=o.id===b.id?'a':(c[b.to].o===o.id||friends(o.id,c[b.to].o))?'d':null;if(!side)break;
      TAC.order(b.tb,{side,ids:Array.isArray(o.ids)?o.ids.slice(0,60):undefined,sq:o.sq,x:o.x===undefined?undefined:+o.x,y:o.y===undefined?undefined:+o.y,stance:['hold','advance','hunt'].includes(o.stance)?o.stance:undefined,sq2:typeof o.sq2==='string'?o.sq2.slice(0,1):undefined,clear:!!o.clear});break}
    case'tactic':{const b=battles.find(v=>v.id===o.id&&v.key===o.key);if(b&&TACTIC[o.tac])b.tac=o.tac;break}
    case'focus':{const b=battles.find(v=>v.id===o.id&&v.key===o.key);if(b&&['units','fort','fac'].includes(o.what))b.focus=o.what;break}
    case'stance':if(x&&x.o===o.id&&STANCE[o.what]){x.st=o.what;x.manual=h}break;
    case'auto':if(AUTO[o.what]&&p.joined!==null)p.auto[o.what]=o.on?1:0;break;
    case'ambush':if(x&&x.o===o.id&&p.money>=60*COSTX){p.money-=60*COSTX;x.ambush=1}break;
    case'strike':strike(o,h);break;
    case'capital':if(x&&x.o===o.id&&p.money>=200*COSTX){p.money-=200*COSTX;p.capital=o.c}break;
    case'tech':{if(!TECH[o.what])break;const l=tech(o.id,o.what),cost=300*COSTX*(l+1);if(l<3&&p.money>=cost){p.money-=cost;p.tech[o.what]=l+1}break}
    case'gov':if(GOV[o.what]&&o.what!==p.gov&&h-p.govAt>=24){p.gov=o.what;p.govAt=h;p.morale=Math.max(0,p.morale-10);say(h,`${p.name} is now a ${o.what==='communism'?'communist state':o.what}`)}break;
    case'policy':if(POL[o.what])p.pol[o.what]=!!o.on;break;
    case'propaganda':if(p.money>=100*COSTX&&h-p.propAt>=6){p.money-=100*COSTX;p.propAt=h;p.morale=Math.min(100,p.morale+6);p.weary=Math.max(0,p.weary-8);owned(o.id).forEach(i=>c[i].happy=Math.min(100,c[i].happy+8));
      if(other){owned(o.who).forEach(i=>c[i].happy=Math.max(0,c[i].happy-5));say(h,'Foreign propaganda is spreading in your nation',o.who)}}break;
    case'general':if(GEN[o.what]&&p.gens.length<3&&p.money>=250*COSTX){p.money-=250*COSTX;p.gens.push({id:o.n,name:'Gen. '+GNAMES[hash(o.id+o.n)%GNAMES.length],trait:o.what,xp:0,lvl:0})}break;
    case'loan':if(p.debt<1500*COSTX){p.debt+=550*COSTX;p.money+=500*COSTX}break;
    case'repay':{const n=Math.min(p.debt,p.money);p.debt-=n;p.money-=n;break}
    case'list':{const R=['money','food','oil','metal'],ga=Math.floor(+o.gamt),wa=Math.floor(+o.wamt);
      if(!R.includes(o.give)||!R.includes(o.want)||o.give===o.want||!(ga>=1)||!(wa>=1)||ga>1e9||wa>1e9||p[o.give]<ga||listings.filter(l=>l.id===o.id).length>=8)break;
      p[o.give]-=ga;listings.push({key:o.id+':'+o.n,id:o.id,give:o.give,gamt:ga,want:o.want,wamt:wa,h});break}
    case'cancel':{const i=listings.findIndex(l=>l.key===o.key&&l.id===o.id);if(i<0)break;const l=listings.splice(i,1)[0];p[l.give]+=l.gamt;break}
    case'accept':{const i=listings.findIndex(l=>l.key===o.key);if(i<0)break;const l=listings[i];if(l.id===o.id||p[l.want]<l.wamt)break;
      listings.splice(i,1);p[l.want]-=l.wamt;p[l.give]+=l.gamt;const s=P[l.id];if(s)s[l.want]+=l.wamt;
      say(h,`${p.name} traded ${l.gamt} ${l.give} for ${l.wamt} ${l.want} with ${s?s.name:'someone'}`,o.id);if(s)say(h,`${p.name} accepted your offer: you got ${l.wamt} ${l.want}`,l.id);break}
    case'market':{if(!['food','oil','metal'].includes(o.res)||p.money<150*COSTX)break;p.money-=150*COSTX;p.market++;
      if(rnd('bm',o.id,o.n)<.15)say(h,'The black market dealer took your money and vanished',o.id);else{p[o.res]+=60;say(h,`Black market delivered 60 ${o.res}`,o.id)}break}
    case'pows':{const n=p.pows[o.who]||0;if(!n||!q)break;delete p.pows[o.who];
      if(o.act==='return'){p.weary=Math.max(0,p.weary-10);const cap=q.capital;if(cap!==null&&c[cap].o===o.who)addUnits(c[cap],{inf:n});say(h,`${p.name} returned ${n} prisoners to ${q.name}`)}
      else{p.money+=n*5;say(h,`${p.name} put ${n} prisoners from ${q.name} to work`);p.betrayals++}break}
    case'war':if(other&&!has(o.id,o.who,'nap')&&!friends(o.id,o.who)&&wars[pair(o.id,o.who)]===undefined){wars[pair(o.id,o.who)]=h;say(h,`${p.name} declared war on ${q.name}`)}break;
    case'offer':if(other&&['peace','nap','ally','vassal','trade'].includes(o.type)&&!offers.some(f=>f.from===o.id&&f.to===o.who&&f.type===o.type)){offers.push({from:o.id,to:o.who,type:o.type,t:h});say(h,`${p.name} offered you: ${o.type}`,o.who)}break;
    case'accept':{const i=offers.findIndex(f=>f.from===o.who&&f.to===o.id&&f.type===o.type);if(i<0)break;offers.splice(i,1);const k=pair(o.id,o.who),t=treaty[k]??={};
      if(o.type==='peace'){delete wars[k];say(h,`${p.name} and ${q.name} made peace`)}
      else{t[o.type]=o.type==='vassal'?o.who:true;if(o.type!=='trade')delete wars[k];say(h,o.type==='vassal'?`${p.name} became a vassal of ${q.name}`:`${p.name} and ${q.name} signed: ${o.type}`)}break}
    case'break':{const t=treaty[pair(o.id,o.who)];if(t&&t[o.type]){delete t[o.type];if(o.type!=='trade'){p.betrayals++;p.morale-=5}say(h,`${p.name} broke a ${o.type} with ${q.name}`)}break}
    case'sanction':if(other){const t=treaty[pair(o.id,o.who)]??={};t['sanction:'+o.id]=!!o.on;if(o.on)delete t.trade;say(h,`${p.name} ${o.on?'sanctioned':'lifted sanctions on'} ${q.name}`)}break;
    case'give':if(other&&['money','food','oil','metal'].includes(o.res)){const n=Math.min(Math.floor(o.amt),Math.floor(p[o.res]));if(n>0){p[o.res]-=n;q[o.res]+=n;say(h,`${p.name} sent you ${n} ${o.res}`,o.who)}}break;
    case'propose':if(['nukes','ceasefire','sanction'].includes(o.type)&&(o.type!=='sanction'||other)&&!council.some(v=>!v.done&&v.by===o.id))council.push({id:o.id+':'+o.n,by:o.id,type:o.type,who:o.who,t:h,votes:{[o.id]:true}});break;
    case'vote':{const v=council.find(v=>v.id===o.prop&&!v.done);if(v)v.votes[o.id]=!!o.yes;break}
    case'spy':{if(!other||p.money<100*COSTX||h-p.spyAt<2)break;p.money-=100*COSTX;p.spyAt=h;
      const odds=.55+.12*(tech(o.id,'intel')-tech(o.who,'intel'))+(q.pol.censorship?.15:0);
      if(rnd('spy',o.id,o.n)>odds){say(h,`Your spies were caught`,o.id);say(h,`You caught a spy from ${p.name}`,o.who);break}
      const lands=owned(o.who);
      if(o.op==='scout'){p.intel[o.who]=h+24;say(h,`Spies mapped ${q.name}'s forces for 24 hours`,o.id)}
      else if(o.op==='decode'){p.decoded[o.who]=h+24;say(h,`Codes broken: you can read ${q.name}'s real orders and feints for 24 hours`,o.id)}
      else if(o.op==='sabotage'){const t=lands.sort((a,b)=>c[b].fac-c[a].fac)[0];if(t!==undefined){knock(c[t],t,'fac',1,'sab'+o.n,MAP);knock(c[t],t,'infra',1,'sab2'+o.n,MAP);fx.push({t:h,k:'sabotage',to:t,by:o.id,vs:o.who,secret:true,key:o.id+':'+o.n});say(h,`Sabotage hit ${MAP[t].n}`,o.who);say(h,`Sabotage succeeded in ${MAP[t].n}`,o.id)}}
      else if(o.op==='assassinate'){if(q.gens.length&&rnd('as',o.id,o.n)<.6){const g=q.gens.shift();q.morale-=8;say(h,`${g.name} of ${q.name} was assassinated`)}else say(h,'The assassination failed',o.id)}
      break}
    }
  }

  function income(id,lands,h){
    const p=P[id],season=seasonAt(h);let money=0,food=0,oil=0,metal=0,army=0,mouths=0;
    const tr=Object.entries(treaty).filter(([k])=>k.split('+').includes(id));
    for(const i of lands){const x=c[i],[wealth,people,o,me]=stats(MAP[i].n);army+=worth(x.u);mouths+=sum(x.u);
      if(x.fallout>h||x.block||x.occupied>h)continue;
      const k=(.4+x.happy/100)*(x.sick>h?.6:1);
      money+=(2+3*wealth+2*x.infra+people+x.pop*.05)*k;metal+=(.3+me*1.5+x.fac)*k;oil+=o*3+.4;
      food+=(2+people*.5)*(x.ter==='plains'?1.3:x.ter==='desert'||x.ter==='tundra'?.6:1)*(season==='winter'?.6:season==='summer'?1.2:1)}
    for(const v of moves)if(v.id===id&&!v.fake){army+=worth(v.u);mouths+=sum(v.u)}
    const spread=1/(1+.04*Math.max(0,lands.length-3));money*=spread;metal*=spread;
    money*=1+.2*tech(id,'industry');metal*=1+.2*tech(id,'industry');
    if(p.pol.hightax)money*=1.25;if(p.gov==='democracy')money*=1.1;if(p.gov==='communism')money*=.85;
    if(p.pol.wareconomy){metal*=1.4;money*=.8}if(p.pol.welfare)money-=lands.length*2;
    let sanctions=0;for(const[k,t]of tr){const other=k.split('+').find(v=>v!==id);if(t.trade&&alive(other))money+=p.pol.freetrade?12:8;if(t['sanction:'+other])sanctions++}
    if(worldSanction[id]>h)sanctions+=2;money*=Math.max(.4,1-.1*sanctions);
    money*=80;metal*=100;oil*=80;food*=30;
    const vassal=tr.find(([k,t])=>t.vassal&&t.vassal!==id),lord=vassal?vassal[1].vassal:null,tax=lord?money*.2:0;
    const upkeep=army*.004;money-=tax+upkeep;food-=mouths*.02*(p.pol.rationing?.5:1);
    return{money,food,oil,metal,upkeep,lord,tax};
  }

  function autopilot(id,lands,h){const p=P[id],a=p.auto;
    for(const i of lands){const x=c[i];if(battles.some(b=>b.to===i))continue;
      const hostile=MAP[i].l.filter(j=>c[j].o!==id&&!(c[j].o&&friends(id,c[j].o))).length;
      if(a.repair)for(const b of x.blds)if(b.hp<1)b.hp=Math.min(1,b.hp+.08);
      if(!hostile)continue;
      if(a.guard){const cap=60+35*x.infra+25*hostile+x.pop*.5;if((x.u.inf||0)<cap)x.u.inf=Math.min(cap,(x.u.inf||0)+4+3*hostile)}
      if(a.ambush&&!x.ambush&&p.money>=260*COSTX){p.money-=60*COSTX;x.ambush=1}
      if(a.recruit&&p.money>=400){const n=Math.min(40,Math.floor((p.money-300)*.2/U.inf.m));if(n>0){p.money-=n*U.inf.m;x.u.inf=(x.u.inf||0)+n}}}
    if(a.tech){const k=Object.keys(TECH).filter(k=>tech(id,k)<3).sort((u,v)=>tech(id,u)-tech(id,v))[0];if(k){const cost=300*COSTX*(tech(id,k)+1);if(p.money>=cost*2){p.money-=cost;p.tech[k]=tech(id,k)+1}}}}
  function tick(h){
    const day=Math.floor(h/24),season=seasonAt(h);
    for(const v of council)if(!v.done&&h-v.t>=12){v.done=true;pass(v,h)}
    if(h%24===0&&h>0){const e=Math.floor(rnd('ev',day)*6),ids=Object.keys(P).filter(alive);
      if(e===0){ids.forEach(i=>P[i].money+=150);say(h,'World event: gold rush, every nation gained 150 money')}
      else if(e===1){ids.forEach(i=>P[i].oil=Math.floor(P[i].oil*.7));say(h,'World event: oil crisis, reserves fell 30%')}
      else if(e===2){ids.forEach(i=>P[i].food+=150);say(h,'World event: record harvest')}
      else if(e===3){ids.forEach(i=>P[i].morale=Math.min(100,P[i].morale+10));say(h,'World event: world games lift every nation\'s morale')}}
    if(rnd('dis',h)<.04){const i=Math.floor(rnd('di',h)*c.length),x=c[i],kind=['earthquake','flood','drought','hurricane'][Math.floor(rnd('dk',h)*4)];
      fx.push({t:h,k:kind,to:i,key:'d'});x.u=scale(x.u,.85,'dis'+h);x.happy=Math.max(0,x.happy-15);if(x.infra)knock(x,i,'infra',1,'dis'+h,MAP);if(x.o)say(h,`${kind[0].toUpperCase()+kind.slice(1)} struck ${MAP[i].n}`)}
    if(rnd('pan',h)<.006){const i=Math.floor(rnd('pi',h)*c.length);c[i].sick=h+48;say(h,'A pandemic broke out in '+MAP[i].n)}
    const spread=[];
    c.forEach((x,i)=>{if(x.sick>h){x.u.inf=Math.floor((x.u.inf||0)*(1-.01/(1+tech(x.o,'medicine'))));
      for(const j of MAP[i].l)if(!c[j].sick&&rnd('sp',h,i,j)<.015/(1+tech(c[j].o,'medicine')))spread.push(j)}});
    spread.forEach(j=>c[j].sick=h+48);
    for(const id in P){const p=P[id];if(p.joined===null)continue;const lands=owned(id);
      if(!lands.length)continue;
      const e=income(id,lands,h),tr=Object.entries(treaty).filter(([k])=>k.split('+').includes(id));
      let{money,food,oil,metal}=e;
      for(const i of lands){const x=c[i];
        let goal=65+(p.gov==='democracy'?10:p.gov==='dictatorship'?-12:0)+(p.pol.welfare?12:0)-(p.pol.conscription?10:0)-(p.pol.rationing?8:0)-(p.pol.hightax?12:0)-p.weary*.3-(p.debt>1000?10:0);
        if(x.sick>h)goal-=20;x.happy=Math.max(0,Math.min(100,x.happy+Math.sign(goal-x.happy)*1));
        if(h%24===0)x.pop=Math.min(200,x.pop+(x.happy>60&&x.pop<200?1:0));
        /* a country can only feed so large a garrison */
        const room=2500+600*x.infra+400*stats(MAP[i].n)[1];if(worth(x.u)>room)for(const k of MOBILE)if(x.u[k])x.u[k]-=Math.ceil(x.u[k]*.01);
        if(x.happy<25&&i!==p.capital&&rnd('rev',h,i)<(p.pol.censorship?.01:.03)){const garrison=(x.u.inf||0)+(x.u.sf||0)*3;
          if(garrison<20+x.pop){x.o=null;x.u={inf:15+x.pop};x.happy=60;fx.push({t:h,k:'revolt',to:i,key:'r'+i});say(h,`Rebels took ${MAP[i].n} from ${p.name}`);continue}
          x.u.inf=Math.floor((x.u.inf||0)*.9);x.happy+=10;say(h,`Troops crushed a revolt in ${MAP[i].n}`,id)}}
      if(e.lord&&P[e.lord])P[e.lord].money+=e.tax;
      if(p.money+money<0){p.morale-=1;lands.forEach(i=>{for(const k of MOBILE)if(k!=='inf'&&c[i].u[k]&&rnd('desert',h,i,k)<.1)c[i].u[k]--})}
      p.money=Math.max(0,p.money+money);p.metal+=metal;p.oil+=oil;
      p.food+=food;
      if(p.food<0){p.food=0;p.morale-=1;lands.forEach(i=>{if(c[i].u.inf)c[i].u.inf=Math.floor(c[i].u.inf*.995)})}
      if(p.debt&&h%24===0)p.debt=Math.ceil(p.debt*1.05);
      p.weary=Math.max(0,p.weary-.5);autopilot(id,lands,h);
      const goalM=(p.gov==='monarchy'?75:65)-p.weary*.3;p.morale=Math.max(0,Math.min(100,p.morale+Math.sign(goalM-p.morale)*.5));
      if(h%72===0&&h>0){const avg=lands.reduce((s,i)=>s+c[i].happy,0)/lands.length;
        if(p.gov==='democracy'){if(avg<45){p.morale-=10;p.pol={};say(h,p.name+' lost an election: all policies repealed')}else{p.morale=Math.min(100,p.morale+8);say(h,p.name+' won re-election')}}
        else if(p.gov==='dictatorship'&&avg<45&&rnd('coup',h,id)<.5){p.gov='democracy';p.gens=[];p.money=Math.floor(p.money/2);say(h,'A coup overthrew the dictator of '+p.name)}}
    }
    /* blockading fleets fall to defending navies */
    c.forEach((x,i)=>{const b=x.block;if(!b)return;const mine=(x.u.navy||0)*6+(x.u.sub||0)*7,theirs=(b.u.navy||0)*6+(b.u.sub||0)*7;
      if(!x.o||friends(b.id,x.o)||has(b.id,x.o,'nap')){const back=c[b.from];if(back.o===b.id)addUnits(back,b.u);x.block=null}
      else if(mine>theirs){x.block=null;say(h,'The blockade of '+MAP[i].n+' was broken')}});
    /* sieges wear down walls before the assault */
    for(const m of moves)if(m.mode==='siege'&&!m.fake&&m.eta-h<=12&&m.eta>h){const x=c[m.to];
      if(h%4===0&&x.fort)knock(x,m.to,'fort',1,'sg'+h,MAP);if(h%3===0&&x.trench)knock(x,m.to,'trench',1,'st'+h,MAP);x.u.inf=Math.floor((x.u.inf||0)*(1-.01-.002*Math.min(10,m.u.art||0)))}
  }

  let oi=0,h=0;if(ck){while(oi<orders.length&&orders[oi].h<=ck.h)oi++}
  const run=limit=>{for(;;){moves.sort((a,b)=>a.eta-b.eta||(a.key<b.key?-1:1));battles.sort((a,b)=>a.next-b.next||(a.key<b.key?-1:1));
    const m=moves[0],o=orders[oi],b=battles[0],mt=m?m.eta:Infinity,ot=o?o.h:Infinity,bt=b?b.next:Infinity;
    if(Math.min(mt,ot,bt)>limit)return;
    if(bt<=mt&&bt<=ot)round(b);else if(mt<=ot){moves.shift();arrive(m,m.eta)}else{oi++;apply(o)}}};
  for(h=ck?ck.h+1:1;h<=end;h++){run(h);tick(h)}
  run(end);
  for(const v of council)if(!v.done&&end-v.t>=12){v.done=true;pass(v,end)}
  Object.keys(P).filter(id=>P[id].joined!==null).sort((a,b)=>P[a].joined-P[b].joined||(a<b?-1:1)).forEach((id,i)=>{P[id].color=COLORS[i]||`hsl(${Math.round(i*137.5)%360} 75% 60%)`;const lands=owned(id);P[id].inc=lands.length?income(id,lands,end):null});
  const snapshot=()=>{const keep=(a,n)=>a.slice(-n),bt=battles.map(b=>({...b,tb:b.tb&&{...b.tb,vis:undefined,fields:undefined}}));
    return JSON.parse(JSON.stringify({h:Math.floor(end),rules:RULES,c,P,moves,battles:bt,listings,news:keep(news,300),chat:keep(chat,300),reports:keep(reports,200),treaty,offers,wars,council,events:keep(events,200),fx:fx.filter(f=>f.t>end-48),nukeBan,ceasefire,worldSanction}))};
  return{snapshot,c,P,fx,moves,battles,listings,round:ROUND,rounds:ROUNDS,news,chat,reports,treaty,offers,wars,council,complaints:events,h:end,over:gh(now)>=SEASON,nukeBan,ceasefire,friends,has,pair};
}
if(typeof module!=='undefined')module.exports={COSTX,AUTO,coverOf,tileAt,TMULT,baseMap,approachDir,exposure,defMult,BLD,BW,BH,LINE,LINEW,sim,stats,underdog,worth,TACTIC,STANCE,COLORS,U,MOBILE,H,TECH,GOV,POL,GEN,ACH,weatherAt,seasonAt,SEASON};
