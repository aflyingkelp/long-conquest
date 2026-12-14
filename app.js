const $=id=>document.getElementById(id);
const el=(t,a={},p)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const k in a)e.setAttribute(k,a[k]);p&&p.appendChild(e);return e};
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let uid='you',canWrite=true,owner=false,world={start:Date.now(),speed:1,banned:[],hall:[]},players={},ready=false,S=null,ver=0,cache='',sel=null,tab='Country',quiz=null,queue=Promise.resolve();

const f=n=>Math.floor(n),dur=hours=>{const s=Math.max(0,hours*3600/world.speed);return s<60?Math.ceil(s)+'s':s<3600?Math.ceil(s/60)+'m':s<172800?f(s/3600)+'h '+f(s%3600/60)+'m':f(s/86400)+' days'};
const btn=(label,o,extra='')=>`<button data-o="${esc(JSON.stringify(o))}" ${extra}>${esc(label)}</button>`;
const opt=(v,l)=>`<option value="${esc(v)}">${esc(l)}</option>`;
const h3=t=>`<h3>${t}</h3>`,p_=(t,c='')=>`<p class="${c}">${t}</p>`,row=(...x)=>`<div class="row">${x.join('')}</div>`;
const who=id=>S.P[id]?`<span class="dot" style="background:${S.P[id].color||'#888'}"></span>${esc(S.P[id].name)}`:'Unclaimed';
const units=u=>MOBILE.concat('missile','shield','nuke').filter(k=>u[k]>0).map(k=>`${U[k].n} ${u[k]}`).join(', ')||'no units';
const list=items=>items.length?`<ul>${items.map(i=>`<li>${i}</li>`).join('')}</ul>`:p_('Nothing yet.','dim');

const paths=MAP.map((m,i)=>{const p=el('path',{d:m.d,class:'c'},$('lands'));p.dataset.i=i;el('title',{},p).textContent=m.n;return p});
const mine=()=>S.c.map((x,i)=>i).filter(i=>S.c[i].o===uid);
function visible(i){const x=S.c[i],me=S.P[uid];if(!me||me.joined===null)return true;
  return x.o===uid||(x.o&&S.friends(uid,x.o))||[...MAP[i].l,...MAP[i].s].some(j=>S.c[j].o===uid)||me.intel[x.o]>S.h}

function countryTab(){
  if(sel===null)return p_('Tap a country on the map. Gold dashed borders show where it can reach.','dim');
  const x=S.c[sel],m=MAP[sel],me=S.P[uid],see=visible(sel),o=x.o===uid;
  let h=h3(esc(m.n))+p_(`${who(x.o)}${x.o&&S.P[x.o].capital===sel?' (capital)':''}. ${x.ter}, ${weatherAt(sel,S.h)}, ${seasonAt(S.h)}.`);
  const t=stats(m.n),stars=n=>n?'●'.repeat(n):'none';h+=p_(`Wealth ${stars(t[0])} &nbsp; People ${stars(t[1])} &nbsp; Oil ${stars(t[2])} &nbsp; Metal ${stars(t[3])}${underdog(m.n)?' &nbsp; Underdog':''}`,'dim');
  h+=see?`<div class="grid">${MOBILE.concat('missile','shield','nuke').filter(k=>x.u[k]>0).map(k=>`<div title="${U[k].role}"><b>${f(x.u[k])}</b> ${U[k].n}</div>`).join('')||'No troops'}</div>`+p_(`Factories ${x.fac}, infrastructure ${x.infra}, forts ${x.fort}, trenches ${x.trench}, veterancy ${x.vet}, population ${x.pop}, happiness ${f(x.happy)}`,'dim'):p_('Fog of war. Send spies or get a border next to it.','dim');
  if(!o&&me&&me.intel[x.o]>S.h)h+=p_('Spies report their stance: '+STANCE[x.st]);
  if(x.sick>S.h)h+=p_('Pandemic here.');if(x.fallout>S.h)h+=p_('Radioactive fallout, no income.');if(x.block)h+=p_('Blockaded by '+who(x.block.id));
  if(!canWrite||!me||me.joined===null||!mine().length)return h;
  if(o){
    h+=h3('Defense stance')+row(...Object.entries(STANCE).map(([k,l])=>btn(l,{k:'stance',c:sel,what:k},x.st===k?'class="main"':'')));
    h+=h3('Recruit')+row(`<select id="unit" aria-label="Unit">${Object.entries(U).map(([k,d])=>opt(k,`${d.n}: ${d.m} money, ${d.me} metal`)).join('')}</select>`,`<input id="amt" type="number" min="1" value="10" aria-label="How many">`,'<button data-a="build">Recruit</button>');
    h+=p_('Vehicles, ships and aircraft need a factory. Ships need a coast. Nukes need nuclear tech 2.','dim');
    h+=h3('Build')+row(btn('Factory (200, 40 metal)',{k:'improve',c:sel,what:'fac'}),btn('Infrastructure (150, 20 metal)',{k:'improve',c:sel,what:'infra'}),btn('Fort (120, 30 metal)',{k:'improve',c:sel,what:'fort'}),btn('Trench (40)',{k:'improve',c:sel,what:'trench'}),btn(x.ambush?'Ambush is set':'Set ambush (60)',{k:'ambush',c:sel}),btn('Make capital (200)',{k:'capital',c:sel}));
  }
  const reach=mine().filter(j=>j!==sel&&([...MAP[j].l,...MAP[j].s].includes(sel)||[...MAP[j].l,...MAP[j].s].some(k=>MAP[k].l.includes(sel))));
  if(reach.length){
    h+=h3(o||(x.o&&S.friends(uid,x.o))?'Move troops here':'Attack')+`<label>From <select id="from">${reach.map(j=>opt(j,MAP[j].n)).join('')}</select></label><div class="grid">${MOBILE.map(k=>`<label>${U[k].n} (<span data-have="${k}">${S.c[reach[0]].u[k]||0}</span>)<input type="number" min="0" id="u_${k}" placeholder="0"></label>`).join('')}</div>`;
    h+=row(`<select id="tac" aria-label="Tactic">${Object.entries(TACTIC).map(a=>opt(...a)).join('')}</select>`);
    h+=row('<button data-a="all">Fill all attackers</button>',`<select id="mode" aria-label="Attack type">${[['assault','Assault'],['siege','Siege (12 hours longer)'],['amphib','Amphibious landing'],['para','Paratroopers (needs jets)'],['blockade','Naval blockade'],['feint','Fake movement']].map(a=>opt(...a)).join('')}</select>`,`<select id="gen" aria-label="General">${opt('','No general')}${me.gens.map(g=>opt(g.id,`${g.name}, ${g.trait} ${g.lvl}`)).join('')}</select>`);
    h+=row('<button class="main" data-a="send">Send</button>','<button data-a="boost">Send with geography boost (+20%)</button>');
    h+=p_('Land takes 2 hours, sea 6, aircraft only or paratroopers 1. Declare war at least an hour ahead, or it counts as a surprise attack.','dim');
    const silos=mine().filter(j=>S.c[j].u.missile>0||S.c[j].u.nuke>0);
    if(!o&&silos.length)h+=h3('Strike')+row(`<select id="silo" aria-label="Launch from">${silos.map(j=>opt(j,`${MAP[j].n} (${S.c[j].u.missile||0} missiles, ${S.c[j].u.nuke||0} nukes)`)).join('')}</select>`,'<button data-a="missile">Fire missile</button>','<button data-a="nuke">Drop nuke</button>');
  }else if(!o)h+=p_('None of your countries can reach it.','dim');
  return h;
}

function nationTab(){
  const me=S.P[uid];if(!me||me.joined===null)return p_('Join the game to run a nation.','dim');
  let h=h3(esc(me.name))+p_(`Money ${f(me.money)}, food ${f(me.food)}, oil ${f(me.oil)}, metal ${f(me.metal)}`)+p_(`Morale ${f(me.morale)}, war exhaustion ${f(me.weary)}, debt ${me.debt}, capital ${me.capital===null?'none':esc(MAP[me.capital].n)}`);
  if(me.inc)h+=p_(`Each game hour: money ${Math.round(me.inc.money)} (after ${Math.round(me.inc.upkeep)} army upkeep), food ${Math.round(me.inc.food)}, oil ${Math.round(me.inc.oil)}, metal ${Math.round(me.inc.metal)}`);
  h+=h3('Your countries')+row(...mine().map(i=>`<button data-go="${i}">${esc(MAP[i].n)}</button>`));
  h+=h3('Government')+p_(GOV[me.gov],'dim')+row(...Object.keys(GOV).map(g=>btn(g,{k:'gov',what:g},g===me.gov?'class="main"':'')));
  h+=h3('Policies')+Object.entries(POL).map(([k,d])=>row(btn(me.pol[k]?'On':'Off',{k:'policy',what:k,on:!me.pol[k]},me.pol[k]?'class="main"':''),`<span>${d}</span>`)).join('');
  h+=h3('Tech tree')+Object.entries(TECH).map(([k,d])=>{const l=me.tech[k]||0;return row(btn(l<3?`Level ${l+1} (${300*(l+1)})`:'Max',{k:'tech',what:k},l<3?'':'disabled'),`<span>${d}, now ${l}</span>`)}).join('');
  h+=h3('Generals')+list(me.gens.map(g=>`${g.name}, ${g.trait}, level ${g.lvl}`))+row(...Object.entries(GEN).map(([k,d])=>btn('Hire '+d+' 250',{k:'general',what:k})));
  h+=h3('Home front and money')+row(btn('Propaganda (100)',{k:'propaganda'}),btn('Borrow 500',{k:'loan'}),btn('Repay debt',{k:'repay'}),...['food','oil','metal'].map(r=>btn(`Black market: 60 ${r} (150)`,{k:'market',res:r})));
  const pw=Object.entries(me.pows).filter(([,n])=>n);
  h+=h3('Prisoners of war')+list(pw.map(([id,n])=>`${n} from ${who(id)} ${btn('Return them',{k:'pows',who:id,act:'return'})} ${btn('Make them work',{k:'pows',who:id,act:'work'})}`));
  return h;
}

function diploTab(){
  const me=S.P[uid],others=Object.values(S.P).filter(p=>p.joined!==null&&p.id!==uid);
  if(!me||me.joined===null)return p_('Join the game to make deals.','dim');
  let h=h3('Offers to you')+list(S.offers.filter(o=>o.to===uid).map(o=>`${who(o.from)} offers ${o.type} ${btn('Accept',{k:'accept',who:o.from,type:o.type})}`));
  h+=h3('Nations')+(others.length?others.map(p=>{const t=S.treaty[S.pair(uid,p.id)]||{},war=S.wars[S.pair(uid,p.id)]!==undefined,have=['nap','ally','vassal','trade'].filter(k=>t[k]);
    return `<div class="card"><b>${who(p.id)}</b> <span class="dim">${war?'At war. ':''}${have.length?'Treaties: '+have.join(', ')+'. ':''}Betrayals: ${p.betrayals}</span>`+
    row(btn('Declare war',{k:'war',who:p.id}),btn('Offer peace',{k:'offer',who:p.id,type:'peace'}),btn('Non-aggression pact',{k:'offer',who:p.id,type:'nap'}),btn('Alliance',{k:'offer',who:p.id,type:'ally'}),btn('Demand vassalage',{k:'offer',who:p.id,type:'vassal'}),btn('Trade route',{k:'offer',who:p.id,type:'trade'}),...have.map(k=>btn('Break '+k,{k:'break',who:p.id,type:k})),btn(t['sanction:'+uid]?'Lift sanctions':'Sanction',{k:'sanction',who:p.id,on:!t['sanction:'+uid]}))+
    row(`<select id="res_${p.id}" aria-label="Resource">${['money','food','oil','metal'].map(r=>opt(r,r)).join('')}</select>`,`<input type="number" id="give_${p.id}" value="50" min="1" aria-label="Amount">`,`<button data-a="give" data-who="${esc(p.id)}">Send aid</button>`)+'</div>'}).join(''):p_('No other nations yet.','dim'));
  h+=h3('World council')+(S.nukeBan?p_('Nukes are banned.'):'')+(S.ceasefire>S.h?p_(`Ceasefire for ${dur(S.ceasefire-S.h)}.`):'')+row(btn('Propose nuke ban',{k:'propose',type:'nukes'}),btn('Propose ceasefire',{k:'propose',type:'ceasefire'}),...others.map(p=>btn('Propose sanctioning '+p.name,{k:'propose',type:'sanction',who:p.id})));
  h+=list(S.council.filter(v=>!v.done).map(v=>`${who(v.by)}: ${v.type} ${v.who?who(v.who):''} closes in ${dur(12-(S.h-v.t))} ${btn('Yes',{k:'vote',prop:v.id,yes:true})} ${btn('No',{k:'vote',prop:v.id,yes:false})}`));
  h+=h3('Spies (100 per mission)')+others.map(p=>row(`<span>${who(p.id)}</span>`,...[['scout','Scout'],['sabotage','Sabotage'],['assassinate','Assassinate'],['decode','Break codes']].map(([op,l])=>btn(l,{k:'spy',who:p.id,op})))).join('');
  return h;
}

function warTab(){
  const me=S.P[uid],decoded=id=>me&&me.decoded[id]>S.h;
  const mv=S.moves.filter(m=>m.id===uid||S.c[m.to].o===uid||S.friends(uid,m.id)||decoded(m.id));
  return h3('Armies on the move')+list(mv.map(m=>`${who(m.id)}: ${esc(MAP[m.from].n)} to ${esc(MAP[m.to].n)}, ${m.id===uid||S.friends(uid,m.id)||decoded(m.id)?esc(units(m.u))+(m.fake?' (FAKE)':''):m.mode+', strength '+sum(m.u)}, ${dur(m.eta-S.h)}${m.ret?' (retreating)':''} ${m.id===uid&&!m.ret?btn(m.fake?'Cancel fake':'Retreat',{k:'retreat',key:m.key}):''}`))+
  h3('Your battle reports')+list(S.reports.filter(r=>r.ids.includes(uid)).slice(-15).reverse().map(r=>`<b>${esc(r.title)}</b>, ${dur(S.h-r.t)} ago<br><span class="dim">${r.lines.map(esc).join('<br>')}</span>`))+
  h3('World news')+list(S.news.filter(n=>!n.to||n.to===uid).slice(-50).reverse().map(n=>`${esc(n.s)} <span class="dim">${dur(S.h-n.t)} ago</span>`));
}

function chatTab(){
  const others=Object.values(S.P).filter(p=>p.id!==uid&&p.joined!==null);
  return p_('Private messages are only hidden on screen. Someone technical could read them.','dim')+
  `<div id="log">${list(S.chat.filter(m=>!m.to||m.to===uid||m.id===uid).slice(-40).map(m=>`${who(m.id)}${m.to?' to '+who(m.to):''}: ${esc(m.text)}`))}</div>`+
  (canWrite?row(`<select id="to" aria-label="Send to">${opt('','Everyone')}${others.map(p=>opt(p.id,p.name)).join('')}</select>`,'<input id="msg" maxlength="200" placeholder="Message" aria-label="Message">','<button data-a="chat">Send</button>'):'');
}

function recordsTab(){
  const ps=Object.values(S.P).filter(p=>p.joined!==null).map(p=>({p,k:S.c.filter(x=>x.o===p.id).length})).sort((a,b)=>b.k-a.k||b.p.wins-a.p.wins);
  let h=(S.over?p_(`<b>Season over. Winner: ${ps[0]?who(ps[0].p.id):'nobody'}</b>`):p_(`Season ends in ${dur(SEASON-S.h)}.`))+h3('Powers and war records');
  h+=list(ps.map(({p,k})=>`${who(p.id)}${p.id===uid?' (you)':''}: ${k} countries, ${p.wins} wins, ${p.losses} losses, ${p.kills} kills, ${p.betrayals} betrayals<br><span class="dim">${ACH.filter(a=>a[2](p)).map(a=>a[0]).join(', ')||'No achievements yet'}</span> ${p.id!==uid?`<button data-a="report" data-who="${esc(p.id)}">Report</button>`:''}`));
  h+=h3('Achievements')+list(ACH.map(a=>`<b>${a[0]}</b>: ${a[1]}`))+h3('Past season winners')+list((world.hall||[]).map(esc));
  if(owner){h+=h3('Owner controls')+row('<select id="speed" aria-label="Game speed"><option value="1">Normal speed</option><option value="60">Test speed (hours become minutes)</option></select>','<button data-a="reset">Start a new season</button>');
    h+=list(S.complaints.map(c=>`${who(c.by)} reported ${who(c.who)}: ${esc(c.why)}`))+list(Object.entries(players).map(([id,p])=>`${esc(p.name||'?')} <button data-a="ban" data-who="${esc(id)}">${world.banned.includes(id)?'Unban':'Ban'}</button>`))}
  return h;
}

function armyTab(){
  const total={},out={};S.c.forEach(x=>{if(x.o===uid)for(const k in x.u)total[k]=(total[k]||0)+x.u[k]});S.moves.forEach(m=>{if(m.id===uid&&!m.fake)for(const k in m.u)out[k]=(out[k]||0)+m.u[k]});
  return h3('Your troops')+Object.entries(U).map(([k,d])=>`<div class="card"><b>${d.n}: ${(total[k]||0)+(out[k]||0)}</b>${out[k]?` <span class="dim">(${out[k]} marching)</span>`:''}<span>${d.role}</span><span class="dim">Attack ${d.a}, defense ${d.d}. Costs ${d.m} money, ${d.me} metal.${d.beats.length?' Bonus against '+d.beats.map(t=>U[t].n.toLowerCase()).join(', ')+'.':''}</span></div>`).join('')+
   h3('Tactics against stances')+list(['Flanking beats Dig in','Blitz beats Mobile reserve','Frontal push beats Counterattack','Dig in stops Frontal push','Mobile reserve stops Flanking','Counterattack stops Blitz']);
}

const GUIDE=[['Your nation','You get a random country. Rich, crowded and oil countries start with different armies and income. Poor ones get special forces, extra money and a tougher capital.'],['Strategy','Match your troops to what the enemy has: each type gets up to double strength against its targets. Pick a tactic that beats their stance, and use spies to see it. Hit one country from two sides within an hour for a pincer. Huge armies lose power on narrow ground.'],['Money','Resources arrive every hour on their own. Armies cost upkeep, big empires earn less per country and new conquests earn nothing for 12 hours.'],['Battles','Terrain, weather, season, forts, trenches, morale, veterancy, generals, war exhaustion and supply all change the result. Attacks from a country cut off from your capital lose 25%.'],['Attack types','Sieges wear down walls first. Amphibious landings are weak without navy. Paratroopers reach two countries away. Blockades stop income until a navy breaks them. Fake movements look real to others.'],['Keeping control','Unhappy countries revolt. Democracies vote every 3 days and unhappy dictators face coups.'],['Treaties','Attacking without declaring war counts as a betrayal. Vassals pay a fifth of their income.'],['World','Pandemics, disasters, world events and four seasons affect everyone. A season lasts 90 days.']];
const TABS={Country:countryTab,Army:armyTab,Nation:nationTab,Diplomacy:diploTab,War:warTab,Chat:chatTab,Records:recordsTab,Guide:()=>GUIDE.map(g=>h3(g[0])+p_(g[1])).join('')};

let shown='';
function have(){const s=$('from');if(s)document.querySelectorAll('[data-have]').forEach(e=>e.textContent=S.c[+s.value].u[e.dataset.have]||0)}
function panel(force){
  const box=$('panel'),a=document.activeElement;
  if(!force&&box.contains(a)&&/INPUT|SELECT/.test(a.tagName))return;
  const key=tab+sel,html=TABS[tab]();if(html===shown&&box.dataset.k===key)return;
  const keep={};if(box.dataset.k===key)box.querySelectorAll('input,select').forEach(e=>keep[e.id]=e.value);
  box.innerHTML=html;shown=html;box.dataset.k=key;
  for(const id in keep){const e=$(id);if(e&&[...(e.options||[{value:keep[id]}])].some(o=>o.value===keep[id]))e.value=keep[id]}
  [...$('tabs').children].forEach(b=>b.className=b.textContent===tab?'main':'');
}

function render(force){
  if(!ready)return;if(!$('svg').style.getPropertyValue('--fs')||$('svg').getAttribute('viewBox').endsWith(' 500'))view();
  const now=sb?serverNow():Date.now(),key=ver+':'+f(now/(world.speed>1?1000:5000));
  if(key!==cache){S=sim(world,players,now,MAP);cache=key}
  const me=S.P[uid],own=mine(),near=sel===null||quiz?[]:[...MAP[sel].l,...MAP[sel].s];
  paths.forEach((p,i)=>{const o=S.c[i].o;p.style.fill=!quiz&&o?S.P[o].color:'';p.setAttribute('class','c'+(i===sel&&!quiz?' sel':near.includes(i)?' near':''));p.firstChild.textContent=quiz?'':MAP[i].n});
  const over=$('over');over.textContent='';
  if(!quiz){
    S.moves.forEach(m=>{const a=MAP[m.from].c,b=MAP[m.to].c,t=Math.min(1,Math.max(0,(S.h-m.start)/(m.eta-m.start)));
      el('path',{d:`M${a}L${b}`,class:'move',stroke:S.P[m.id].color},over);el('text',{x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t},over).textContent='► '+(visible(m.from)?sum(m.u):'?')});
    S.c.forEach((x,i)=>{if(x.o||i===sel)el('text',{x:MAP[i].c[0],y:MAP[i].c[1]},over).textContent=(x.o&&S.P[x.o].capital===i?'★ ':'')+(visible(i)?sum(x.u):'?')});
  }
  $('joinrow').hidden=!(canWrite&&!S.over&&!own.length&&!S.moves.some(m=>m.id===uid&&!m.fake));
  const rate=k=>me.inc?` (${me.inc[k]<0?'':'+'}${Math.round(me.inc[k])}/h)`:'';
  $('me').textContent=me&&own.length?`${own.length} held. Money ${f(me.money)}${rate('money')}, food ${f(me.food)}${rate('food')}, oil ${f(me.oil)}${rate('oil')}, metal ${f(me.metal)}${rate('metal')}`:'';
  if(quiz){const left=Math.ceil((quiz.end-Date.now())/1000);if(left<=0)answer(null);else $('quiz').textContent=`Find ${MAP[quiz.target].n} and tap it. ${left}s`}
  $('quiz').hidden=!quiz;
  panel(force===true);have();
  $('legend').innerHTML=Object.values(S.P).filter(p=>p.color&&S.c.some(x=>x.o===p.id)).map(p=>`<span>${who(p.id)}${p.id===uid?' (you)':''}</span>`).join('');
}

/* Orders go to the server, which stamps the sender and time. */
let sb=null,rows=new Map,profiles={},offset=0;
const serverNow=()=>Date.now()+offset;
function rebuild(){
  const next={};for(const id in profiles)next[id]={name:profiles[id].name,season:world.start,orders:[]};
  [...rows.values()].sort((a,b)=>a.id-b.id).forEach(r=>{if(r.season===world.start&&next[r.user_id])next[r.user_id].orders.push({...r.body,t:Date.parse(r.t)})});
  players=next;world.banned=Object.keys(profiles).filter(id=>profiles[id].banned);ver++;
}
function order(o){
  if(!canWrite)return;
  if(!sb){const d=players[uid]||(players[uid]={name:'You',season:world.start,orders:[]});d.season=world.start;d.orders.push({...o,t:Date.now()});ver++;render(true);return}
  queue=queue.then(async()=>{const{data,error}=await sb.from('orders').insert({season:world.start,body:o}).select().single();
    if(error){$('note').textContent=error.message;return}rows.set(data.id,data);rebuild();render(true)});
}
async function admin(fn,args){if(!sb)return;const{error}=await sb.rpc(fn,args);if(error)$('note').textContent=error.message;else await refresh()}

const attack=(boost)=>{const u={};MOBILE.forEach(k=>u[k]=+$('u_'+k).value||0);if(!sum(u)){$('note').textContent='Choose how many units to send first.';return null}
  $('note').textContent='';const g=$('gen').value;return{k:'go',from:+$('from').value,to:sel,u,mode:$('mode').value,tac:$('tac').value,gen:g===''?null:+g,boost}};
function answer(i){const q=quiz;quiz=null;const ok=i===q.target;$('note').textContent=ok?'Correct. Your army gets +20%.':`That was not ${MAP[q.target].n}. The army left without a boost.`;order({...q.send,boost:ok});}
let armed='';
const ACT={
  build:()=>order({k:'build',c:sel,u:$('unit').value,amt:+$('amt').value}),
  all:()=>{const x=S.c[+$('from').value];MOBILE.forEach(k=>$('u_'+k).value=k==='aa'?0:(k==='inf'?Math.floor((x.u[k]||0)*.8):x.u[k]||0))},
  send:()=>{const o=attack(false);if(o)order(o)},
  boost:()=>{const o=attack(false);if(!o)return;const big=MAP.map((m,i)=>i).filter(i=>MAP[i].d.length>350);quiz={send:o,target:big[f(Math.random()*big.length)],end:Date.now()+15000};render(true);$('svg').scrollIntoView({behavior:'smooth',block:'center'})},
  missile:()=>order({k:'strike',w:'missile',from:+$('silo').value,to:sel}),
  nuke:b=>{if(armed!=='nuke'){armed='nuke';b.textContent='Tap again to launch';return}armed='';order({k:'strike',w:'nuke',from:+$('silo').value,to:sel})},
  give:b=>order({k:'give',who:b.dataset.who,res:$('res_'+b.dataset.who).value,amt:+$('give_'+b.dataset.who).value}),
  chat:()=>{const t=$('msg').value.trim();if(!t)return;$('msg').value='';order({k:'chat',text:t,who:$('to').value||null})},
  report:b=>{order({k:'report',who:b.dataset.who,text:'Reported from war records'});$('note').textContent='Report sent to the owner.'},
  ban:b=>{const id=b.dataset.who;admin('set_ban',{target:id,is_banned:!world.banned.includes(id)})},
  reset:b=>{if(armed!=='reset'){armed='reset';b.textContent='Tap again to end this season';return}armed='';
    const top=Object.values(S.P).filter(p=>p.joined!==null).map(p=>[p.name,S.c.filter(x=>x.o===p.id).length]).sort((a,b)=>b[1]-a[1])[0],speed=+$('speed').value;
    if(!sb){world={...world,start:Date.now(),speed};players={};ver++;render(true)}else admin('new_season',{new_speed:speed,winner:top?`${top[0]} with ${top[1]} countries`:''})}
};
$('panel').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;b.blur();
  if(b.dataset.o){order(JSON.parse(b.dataset.o))}else if(b.dataset.go){sel=+b.dataset.go;tab='Country';render(true)}else if(b.dataset.a)ACT[b.dataset.a](b)};
$('panel').onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='msg')ACT.chat()};
Object.keys(TABS).forEach(t=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{tab=t;render(true)};$('tabs').append(b)});
$('join').onclick=()=>order({k:'join'});
$('panel').onchange=e=>{if(e.target.id==='from')have()};

/* pan and zoom */
const svg=$('svg'),V={x:0,y:0,w:1000},pts=new Map;let moved=0;
function view(){V.w=Math.min(1000,Math.max(60,V.w));const b=svg.getBoundingClientRect(),h=V.w*(b.height/b.width||.5);
  V.x=Math.min(1000-V.w,Math.max(0,V.x));V.y=h>500?(500-h)/2:Math.min(500-h,Math.max(0,V.y));
  svg.setAttribute('viewBox',`${V.x} ${V.y} ${V.w} ${h}`);svg.style.setProperty('--fs',13*V.w/(b.width||1000)+'px')}
function zoom(k,cx,cy){const b=svg.getBoundingClientRect();cx??=b.left+b.width/2;cy??=b.top+b.height/2;
  const s=V.w/b.width,px=V.x+(cx-b.left)*s,py=V.y+(cy-b.top)*s,w=Math.min(1000,Math.max(60,V.w*k)),r=w/V.w;
  V.x=px-(px-V.x)*r;V.y=py-(py-V.y)*r;V.w=w;view()}
$('zi').onclick=()=>zoom(.6);$('zo').onclick=()=>zoom(1.6);
svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.15:.87,e.clientX,e.clientY)},{passive:false});
svg.onpointerdown=e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1)moved=0;else moved=99;svg.setPointerCapture(e.pointerId)};
svg.onpointermove=e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];
  if(pts.size===2){const o=[...pts].find(q=>q[0]!==e.pointerId)[1],was=Math.hypot(p[0]-o[0],p[1]-o[1]),is=Math.hypot(e.clientX-o[0],e.clientY-o[1]);if(is)zoom(was/is,(e.clientX+o[0])/2,(e.clientY+o[1])/2)}
  else{V.x-=dx*V.w/svg.getBoundingClientRect().width;V.y-=dy*V.w/svg.getBoundingClientRect().width;view();moved+=Math.abs(dx)+Math.abs(dy)}
  pts.set(e.pointerId,[e.clientX,e.clientY])};
svg.onpointerup=e=>{pts.delete(e.pointerId);if(moved<8&&!pts.size){const t=document.elementFromPoint(e.clientX,e.clientY);if(t&&t.dataset.i){const i=+t.dataset.i;if(quiz)answer(i);else{sel=i;tab='Country';render(true)}}}};
svg.onpointercancel=e=>pts.delete(e.pointerId);
addEventListener('resize',view);view();

/* accounts and sync */
async function all(table,season){let out=[];for(let from=0;;from+=1000){let q=sb.from(table).select('*');if(season)q=q.eq('season',season).order('id');const{data,error}=await q.range(from,from+999);if(error)throw error;out=out.concat(data);if(data.length<1000)return out}}
let loading=null;
function refresh(){return loading||(loading=(async()=>{try{
  const[{data:w,error},ps,t]=await Promise.all([sb.from('world').select('*').single(),all('profiles'),sb.rpc('server_now')]);if(error)throw error;
  if(t.data)offset=t.data-Date.now();
  if(w.season!==world.start)rows=new Map;
  world={start:w.season,speed:w.speed,banned:[],hall:w.hall||[]};owner=w.owner===uid;
  profiles={};ps.forEach(p=>profiles[p.user_id]=p);
  (await all('orders',w.season)).forEach(r=>rows.set(r.id,r));
  rebuild();ready=!!profiles[uid];canWrite=ready&&!profiles[uid].banned;
  $('namebox').hidden=ready;$('note').textContent=!ready?'Pick a name for your nation.':canWrite?'':'This account is banned from playing.';render()
}catch(e){$('note').textContent='Cannot reach the server. Retrying.'}finally{loading=null}})())}
async function enter(session){
  $('auth').hidden=!!session;$('game').hidden=!session;$('out').hidden=!session;
  if(!session){ready=false;$('note').textContent='Sign in or create an account to play.';return}
  uid=session.user.id;await refresh();
}
function start(){
  if(location.search.includes('practice')||!window.supabase){ready=true;owner=true;$('auth').hidden=true;$('game').hidden=false;$('note').textContent='Practice mode: nothing here is saved or shared.';render(true);return}
  sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  const creds=()=>({email:$('email').value.trim(),password:$('password').value});
  $('auth').onsubmit=async e=>{e.preventDefault();const{error}=await sb.auth.signInWithPassword(creds());$('note').textContent=error?error.message:''};
  $('signup').onclick=async()=>{const{data,error}=await sb.auth.signUp({...creds(),options:{emailRedirectTo:location.origin+location.pathname}});
    $('note').textContent=error?error.message:data.session?'':'Check your email for a confirmation link, then sign in.'};
  $('out').onclick=async()=>{await sb.auth.signOut();location.reload()};
  $('setname').onclick=async()=>{const n=$('name').value.trim();const{error}=await sb.rpc('set_name',{new_name:n});if(error)$('note').textContent=error.code==='23505'?'That name is taken.':'Names are 2 to 18 characters.';else await refresh()};
  let current;
  sb.auth.onAuthStateChange((_,s)=>{const id=s?.user.id||null;if(id===current)return;current=id;setTimeout(()=>enter(s),0)});
  let soon;const nudge=()=>{clearTimeout(soon);soon=setTimeout(()=>current&&refresh(),400)};
  sb.channel('world').on('postgres_changes',{event:'*',schema:'public'},nudge).subscribe();
  setInterval(()=>current&&refresh(),20000);
}
start();
setInterval(render,1000);
