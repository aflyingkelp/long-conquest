const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let ownerOK=false,uid='you',canWrite=true,owner=false,world={start:Date.now(),speed:12,banned:[],hall:[]},players={},ready=false,S=null,ver=0,cache='',sel=null,tab='Country',queue=Promise.resolve();

const f=n=>Math.floor(n),dur=hours=>{const s=Math.max(0,hours*3600/world.speed);return s<60?Math.ceil(s)+'s':s<3600?Math.ceil(s/60)+'m':s<172800?f(s/3600)+'h '+f(s%3600/60)+'m':f(s/86400)+' days'};
const btn=(label,o,extra='')=>`<button data-o="${esc(JSON.stringify(o))}" ${extra}>${esc(label)}</button>`;
const opt=(v,l,s)=>`<option value="${esc(v)}"${s?' selected':''}>${esc(l)}</option>`;
const h3=t=>`<h3>${t}</h3>`,p_=(t,c='')=>`<p class="${c}">${t}</p>`,row=(...x)=>`<div class="row">${x.join('')}</div>`;
const who=id=>S.P[id]?`<span class="dot" style="background:${S.P[id].color||'#888'};color:${S.P[id].color||'#888'}"></span>${esc(S.P[id].name)}`:'Unclaimed';
const units=u=>MOBILE.concat('missile','shield','nuke').filter(k=>u[k]>0).map(k=>`${U[k].n} ${u[k]}`).join(', ')||'no units';
const list=items=>items.length?`<ul>${items.map(i=>`<li>${i}</li>`).join('')}</ul>`:p_('Nothing yet.','dim');

const mine=()=>S.c.map((x,i)=>i).filter(i=>S.c[i].o===uid);
function visible(i){const x=S.c[i],me=S.P[uid];if(!me||me.joined===null)return true;
  return x.o===uid||(x.o&&S.friends(uid,x.o))||[...MAP[i].l,...MAP[i].s].some(j=>S.c[j].o===uid)||me.intel[x.o]>S.h}

function countryTab(){
  if(sel===null)return p_('Tap a country on the map. Gold dashed borders show where it can reach.','dim');
  const x=S.c[sel],m=MAP[sel],me=S.P[uid],see=visible(sel),o=x.o===uid;
  let h=h3(esc(m.n))+p_(`${who(x.o)}${x.o&&S.P[x.o].capital===sel?' (capital)':''}. ${x.ter}, ${weatherAt(sel,S.h)}, ${seasonAt(S.h)}.`);
  const t=stats(m.n),stars=n=>n?`<span class="pips">${'●'.repeat(n)}</span>`:'none';h+=p_(`Wealth ${stars(t[0])} &nbsp; People ${stars(t[1])} &nbsp; Oil ${stars(t[2])} &nbsp; Metal ${stars(t[3])}${underdog(m.n)?' &nbsp; Underdog':''}`,'dim');
  h+=see?`<div class="grid" style="${tint(x.o)}">${MOBILE.concat('missile','shield','nuke').filter(k=>x.u[k]>0).map(k=>`<div class="troop" title="${U[k].role}">${icon(k)}<span><b>${f(x.u[k])}</b><small>${U[k].n}</small></span></div>`).join('')||'No troops'}</div>`+p_(`Factories ${x.fac}, infrastructure ${x.infra}, forts ${x.fort}, trenches ${x.trench}, veterancy ${x.vet}, population ${x.pop}, happiness ${f(x.happy)}`,'dim'):p_('Fog of war. Send spies or get a border next to it.','dim');
  if(S.battles.some(b=>b.to===sel))h+=row('<button class="main" data-a="base">Watch the battle live</button>');else if(!o&&see&&x.o)h+=row('<button data-a="base">Scout their base</button>');
  if(!o&&me&&me.intel[x.o]>S.h)h+=p_('Spies report their stance: '+STANCE[x.st]);
  if(x.sick>S.h)h+=p_('Pandemic here.');if(x.fallout>S.h)h+=p_('Radioactive fallout, no income.');if(x.block)h+=p_('Blockaded by '+who(x.block.id));
  if(!canWrite||!me||me.joined===null||!mine().length)return h;
  if(o){
    h+=h3('Defense stance')+row(...Object.entries(STANCE).map(([k,l])=>btn(l,{k:'stance',c:sel,what:k},x.st===k?'class="main"':'')));
    h+=h3('Recruit')+row(`<select id="unit" aria-label="Unit">${Object.entries(U).map(([k,d])=>opt(k,`${d.n}: ${d.m} money, ${d.me} metal`)).join('')}</select>`,`<input id="amt" type="number" min="1" value="10" aria-label="How many">`,'<button data-a="build">Recruit</button>');
    h+=p_('Vehicles, ships and aircraft need a factory. Ships need a coast. Nukes need nuclear tech 2.','dim');
    h+=h3('Base')+p_(`Factories ${x.fac}, infrastructure ${x.infra}, forts ${x.fort}, trenches ${x.trench}. Choose where each one goes: behind mountains and water, or on hills facing the enemy.`,'dim')+row('<button class="main" data-a="base">Open base and build</button>',btn(x.ambush?'Ambush is set':'Set ambush (60)',{k:'ambush',c:sel}),btn('Make capital (200)',{k:'capital',c:sel}));
  }
  const reach=mine().filter(j=>j!==sel&&([...MAP[j].l,...MAP[j].s].includes(sel)||[...MAP[j].l,...MAP[j].s].some(k=>MAP[k].l.includes(sel))));
  if(reach.length){
    h+=h3(o||(x.o&&S.friends(uid,x.o))?'Move troops here':'Attack')+`<label>From <select id="from">${reach.map(j=>opt(j,MAP[j].n)).join('')}</select></label><div class="grid">${MOBILE.map(k=>`<label><span class="t">${icon(k)}<span>${U[k].n} (<span data-have="${k}">${S.c[reach[0]].u[k]||0}</span>)</span></span><input type="number" min="0" id="u_${k}" placeholder="0"></label>`).join('')}</div>`;
    const peace=o||(x.o&&S.friends(uid,x.o));
    if(peace)h+=p_('Moving troops between your own or allied countries is peaceful. They are not used to attack anything.','dim');
    else h+=row(`<select id="tac" aria-label="Tactic">${Object.entries(TACTIC).map(a=>opt(...a)).join('')}</select>`);
    if(peace)h+=row('<button data-a="all">Fill all troops</button>','<button class="main" data-a="send">Move troops</button>');
    else{h+=row('<button data-a="all">Fill all attackers</button>',`<select id="mode" aria-label="Attack type">${[['assault','Assault'],['siege','Siege ('+dur(12)+' longer)'],['amphib','Amphibious landing'],['para','Paratroopers (needs jets)'],['blockade','Naval blockade'],['feint','Fake movement']].map(a=>opt(...a)).join('')}</select>`,`<select id="gen" aria-label="General">${opt('','No general')}${me.gens.map(g=>opt(g.id,`${g.name}, ${g.trait} ${g.lvl}`)).join('')}</select>`);
    h+=row('<button class="main" data-a="send">Send</button>')}
    h+=p_(`Land trips take ${dur(2)}, sea ${dur(6)}, aircraft only or paratroopers ${dur(1)}. Declare war at least ${dur(1)} ahead, or it counts as a surprise attack.`,'dim');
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
  h+=h3('Autopilot while you are away')+p_('These run on their own every game hour, even when you are offline.','dim')+Object.entries(AUTO).map(([k,d])=>trow(`<button class="tog" aria-pressed="${!!me.auto[k]}" aria-label="${k}" data-o='${JSON.stringify({k:'auto',what:k,on:!me.auto[k]})}'></button>`,`<span>${d}</span>`)).join('');
  h+=h3('Government')+p_(GOV[me.gov],'dim')+row(...Object.keys(GOV).map(g=>btn(g,{k:'gov',what:g},g===me.gov?'class="main"':'')));
  h+=h3('Policies')+Object.entries(POL).map(([k,d])=>row(btn(me.pol[k]?'On':'Off',{k:'policy',what:k,on:!me.pol[k]},me.pol[k]?'class="main"':''),`<span>${d}</span>`)).join('');
  h+=h3('Tech tree')+Object.entries(TECH).map(([k,d])=>{const l=me.tech[k]||0;return row(btn(l<3?`Level ${l+1} (${300*COSTX*(l+1)})`:'Max',{k:'tech',what:k},l<3?'':'disabled'),`<span>${d}, now ${l}</span>`)}).join('');
  h+=h3('Generals')+list(me.gens.map(g=>`${g.name}, ${g.trait}, level ${g.lvl}`))+row(...Object.entries(GEN).map(([k,d])=>btn('Hire '+d+' '+250*COSTX,{k:'general',what:k})));
  h+=h3('Home front and money')+row(btn('Propaganda ('+100*COSTX+')',{k:'propaganda'}),btn('Borrow '+500*COSTX,{k:'loan'}),btn('Repay debt',{k:'repay'}));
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
  h+=h3('Spies ('+100*COSTX+' per mission)')+others.map(p=>row(`<span>${who(p.id)}</span>`,...[['scout','Scout'],['sabotage','Sabotage'],['assassinate','Assassinate'],['decode','Break codes']].map(([op,l])=>btn(l,{k:'spy',who:p.id,op})))).join('');
  return h;
}

function warTab(){
  const me=S.P[uid],decoded=id=>me&&me.decoded[id]>S.h;
  const mv=S.moves.filter(m=>m.id===uid||S.c[m.to].o===uid||S.friends(uid,m.id)||decoded(m.id));
  return h3('Armies on the move')+list(mv.map(m=>`${who(m.id)}: ${esc(MAP[m.from].n)} to ${esc(MAP[m.to].n)}, ${m.id===uid||S.friends(uid,m.id)||decoded(m.id)?esc(units(m.u))+(m.fake?' (FAKE)':''):m.mode+', strength '+sum(m.u)}, ${dur(m.eta-S.h)}${m.ret?' (retreating)':''} ${m.id===uid&&!m.ret?btn(m.fake?'Cancel fake':'Retreat',{k:'retreat',key:m.key}):''}`))+
  h3('Your battle reports')+list(S.reports.filter(r=>r.ids.includes(uid)).slice(-15).reverse().map(r=>{const e=S.fx.find(e=>e.k==='battle'&&e.t===r.t&&e.by===r.ids[0]&&e.vs===r.ids[1]);return`<b>${esc(r.title)}</b>, ${dur(S.h-r.t)} ago<br><span class="dim">${r.lines.map(esc).join('<br>')}</span>${e?`<br><button data-watch="${esc(e.key)}">▶ Watch</button>`:''}`}))+
  h3('World news')+list(S.news.filter(n=>!n.to||n.to===uid).slice(-50).reverse().map(n=>`${esc(n.s)} <span class="dim">${dur(S.h-n.t)} ago</span>`));
}

function marketTab(){
  const me=S.P[uid],R=['money','food','oil','metal'],ro=(id,v)=>R.map(r=>opt(r,r)).join('');
  let h=p_('Post a trade and other players can accept it. What you offer is held until someone accepts or you cancel.','dim');
  h+=h3('Post an offer')+row('<span>Give</span>',`<input id="mg_amt" type="number" min="1" value="100" aria-label="Give amount">`,`<select id="mg_res" aria-label="Give resource">${ro()}</select>`)+row('<span>Want</span>',`<input id="mw_amt" type="number" min="1" value="100" aria-label="Want amount">`,`<select id="mw_res" aria-label="Want resource">${R.map(r=>opt(r,r,r==='food')).join('')}</select>`)+row('<button data-a="listit" class="main">Post offer</button>');
  const L=S.listings||[],mine=L.filter(l=>l.id===uid),rest=L.filter(l=>l.id!==uid);
  h+=h3('Open offers')+(rest.length?rest.map(l=>row(`<span><b>${who(l.id)}</b> gives ${l.gamt} ${l.give} for ${l.wamt} ${l.want}</span>`,btn('Accept',{k:'accept',key:l.key},me[l.want]>=l.wamt?'class="main"':'disabled'))).join(''):p_('No offers from others yet.','dim'));
  h+=h3('Your offers')+(mine.length?mine.map(l=>row(`<span>${l.gamt} ${l.give} for ${l.wamt} ${l.want}</span>`,btn('Cancel',{k:'cancel',key:l.key}))).join(''):p_('You have none posted.','dim'));
  h+=h3('Black market')+p_('Costs '+150*COSTX+' money. 15% of the time the dealer disappears with it.','dim')+row(...['food','oil','metal'].map(r=>btn(`60 ${r}`,{k:'market',res:r})));
  return h;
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
  if(owner&&!ownerOK)h+=h3('Owner controls')+row('<input id="opw" type="password" placeholder="Password" aria-label="Owner password">','<button data-a="unlock">Unlock</button>');
  if(owner&&ownerOK){h+=h3('Owner controls')+row('<select id="speed" aria-label="Game speed"><option value="12" selected>Fast: a battle takes about 10 minutes</option><option value="1">Slow: a battle takes 2 hours</option></select>','<button data-a="reset">Start a new season</button>');
    h+=list(S.complaints.map(c=>`${who(c.by)} reported ${who(c.who)}: ${esc(c.why)}`))+list(Object.entries(players).map(([id,p])=>`${esc(p.name||'?')} <button data-a="ban" data-who="${esc(id)}">${world.banned.includes(id)?'Unban':'Ban'}</button>`))}
  return h;
}

function armyTab(){
  const total={},out={};S.c.forEach(x=>{if(x.o===uid)for(const k in x.u)total[k]=(total[k]||0)+x.u[k]});S.moves.forEach(m=>{if(m.id===uid&&!m.fake)for(const k in m.u)out[k]=(out[k]||0)+m.u[k]});
  const bar=(label,v,color)=>`<span>${label} ${v}</span><i style="--w:${Math.min(100,v/24*100)}%;--c:${color}"></i>`;
  const me=S.P[uid],lands=mine();
  const where=lands.length?h3('Where your troops are')+lands.map(i=>{const x=S.c[i];return`<div class="card"><b>${esc(MAP[i].n)}${me.capital===i?' ★ capital':''}</b><span class="dim">${f(sum(x.u))} troops: ${esc(units(x.u))}</span><div class="row"><button data-go="${i}">Show on map</button></div></div>`}).join('')+S.moves.filter(m=>m.id===uid).map(m=>{const t=Math.min(1,Math.max(0,(S.h-m.start)/(m.eta-m.start||1))),a=MAP[m.from].c,b=MAP[m.to].c;return`<div class="card"><b>On the march: ${esc(MAP[m.from].n)} to ${esc(MAP[m.to].n)}</b><span class="dim">${m.fake?'FAKE: ':''}${esc(units(m.u))}, arrives in ${dur(m.eta-S.h)}</span><div class="row"><button data-look="${a[0]+(b[0]-a[0])*t},${a[1]+(b[1]-a[1])*t}">Show army</button></div></div>`}).join(''):'';
  return where+h3('Your troops')+`<div style="display:grid;gap:8px;${tint(uid)}">`+Object.entries(U).map(([k,d])=>`<div class="card unit">${icon(k)}<div><b>${d.n}: ${(total[k]||0)+(out[k]||0)}${out[k]?` <span class="dim">(${out[k]} marching)</span>`:''}</b><span>${d.role}</span>${d.a||d.d?`<span class="bars">${bar('Attack',d.a,'#ff7b54')}${bar('Defense',d.d,'#58c4ff')}</span>`:''}<span class="dim">Costs ${d.m} money, ${d.me} metal.${d.beats.length?' Bonus against '+d.beats.map(t=>U[t].n.toLowerCase()).join(', ')+'.':''}</span></div></div>`).join('')+'</div>'+
   h3('Tactics against stances')+list(['Flanking beats Dig in','Blitz beats Mobile reserve','Frontal push beats Counterattack','Dig in stops Frontal push','Mobile reserve stops Flanking','Counterattack stops Blitz']);
}

const GUIDE=[['Reading the map','Colored land is a player\'s empire. Burning orange borders are war fronts. A waving flag marks a capital. Marching columns, fleets and planes are armies on the way, and dashed lines show where they are headed. Cloudy dark areas are fog of war: you only see your own countries, your allies, your neighbors and whatever your spies mapped. Snow-capped peaks are mountain ranges. Drag to move, pinch or scroll to zoom in until you see each troop.'],['Your nation','You get a random country. Rich, crowded and oil countries start with different armies and income. Poor ones get special forces, extra money and a tougher capital.'],['Strategy','Match your troops to what the enemy has: each type gets up to double strength against its targets. Pick a tactic that beats their stance, and use spies to see it. Hit one country from two sides within an hour for a pincer. Huge armies lose power on narrow ground.'],['Autopilot','While you are away, border guards grow militia where you touch enemies, neighbors rush reinforcements to a country under attack, your defense stance counters their tactic, buildings repair, and you can turn on auto recruit and auto research. Switch each one in the Nation tab.'],['Market','The Market tab lets you post a trade, like 100 oil for 100 food. Your offer is held until another player accepts it or you cancel. The black market is there too.'],['Money','Resources arrive every hour on their own, and a lot of them. Armies cost upkeep, big empires earn less per country and new conquests earn nothing for 12 hours.'],['Battles','Terrain, weather, season, forts, trenches, morale, veterancy, generals, war exhaustion and supply all change the result. Attacks from a country cut off from your capital lose 25%.'],['Attack types','Sieges wear down walls first. Amphibious landings are weak without navy. Paratroopers reach two countries away. Blockades stop income until a navy breaks them. Fake movements look real to others.'],['Keeping control','Unhappy countries revolt. Democracies vote every 3 days and unhappy dictators face coups.'],['Treaties','Attacking without declaring war counts as a betrayal. Vassals pay a fifth of their income.'],['World','Pandemics, disasters, world events and four seasons affect everyone. A season lasts 90 days.']];
const TABS={Country:countryTab,Army:armyTab,Nation:nationTab,Diplomacy:diploTab,Market:marketTab,War:warTab,Chat:chatTab,Records:recordsTab,Guide:()=>GUIDE.map(g=>h3(g[0])+p_(g[1])).join('')};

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

const tint=id=>S.P[id]?.color?`--mine:${S.P[id].color}`:'';
let flown=false,heard=null,heardSeason=null,hud='';
const clock=()=>sb?serverNow():Date.now();
const draw=()=>Gfx.update({S,uid,sel,near:sel===null?[]:[...MAP[sel].l,...MAP[sel].s],quiz:false,visible:ready?visible:()=>true,world,now:clock});
/* before sign in, show a living empty world behind the form */
function preview(){uid='you';sel=null;world={start:Date.now()-36e5,speed:12,banned:[],hall:[]};cache='';S=sim(world,{},Date.now(),MAP);draw();$('me').textContent='';hud='';$('legend').textContent=''}
function toast(text,you){const d=document.createElement('div');d.className='toast'+(you?' you':'');d.textContent=text;$('toasts').append(d);setTimeout(()=>d.remove(),7000);while($('toasts').children.length>4)$('toasts').firstChild.remove()}
function announce(){
  if(heardSeason!==world.start){heardSeason=world.start;heard=null}
  const items=S.news.filter(n=>!n.to||n.to===uid),key=n=>n.t.toFixed(5)+n.s,name=S.P[uid]?.name;
  if(heard)items.filter(n=>!heard.has(key(n))).slice(-3).forEach(n=>{const you=n.to===uid||!!name&&n.s.includes(name);toast(n.s,you);if(you)Gfx.sound('alert')});
  heard=new Set(items.map(key));
}
function resources(me,own){
  let html='';
  if(me&&own.length){const chip=(k,label)=>`<span class="chip k-${k}" title="${label}">${icon(k)}${f(me[k])}${me.inc?`<small class="${me.inc[k]<0?'neg':''}">${me.inc[k]<0?'':'+'}${Math.round(me.inc[k])}/h</small>`:''}</span>`;
    html=`<span class="chip" title="Countries held"><span class="dot" style="background:${me.color};color:${me.color}"></span>${own.length} held</span>`+chip('money','Money')+chip('food','Food')+chip('oil','Oil')+chip('metal','Metal')}
  if(html!==hud){hud=html;$('me').innerHTML=html}
}
const trow=(...c)=>`<div class="trow">${c.join('')}</div>`;
function render(force){
  if(!ready)return;
  const now=clock(),key=ver+':'+f(now/(world.speed>1?1000:5000));
  if(key!==cache){S=sim(world,players,now,MAP,ckp&&ckp.c?ckp:null);cache=key;maybeCheckpoint(now)}
  const me=S.P[uid],own=mine();
  draw();announce();
  if(!flown&&own.length){flown=true;Gfx.fly(me.capital??own[0])}
  if(!own.length)flown=false;
  $('joinrow').hidden=!(canWrite&&!S.over&&!own.length&&!S.moves.some(m=>m.id===uid&&!m.fake));
  resources(me,own);
  panel(force===true);have();if(Tut.active)Tut.tick();
  const legend=Object.values(S.P).filter(p=>p.color&&S.c.some(x=>x.o===p.id)).map(p=>`<span>${who(p.id)}${p.id===uid?' (you)':''}</span>`).join('');
  if($('legend').innerHTML!==legend)$('legend').innerHTML=legend;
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

const attack=()=>{const u={};MOBILE.forEach(k=>u[k]=+$('u_'+k).value||0);if(!sum(u)){$('note').textContent='Choose how many units to send first.';return null}
  $('note').textContent='';const x=S.c[sel],peace=x.o===uid||(x.o&&S.friends(uid,x.o));if(peace)return{k:'go',from:+$('from').value,to:sel,u,mode:'move',tac:'frontal',gen:null};const g=$('gen').value;return{k:'go',from:+$('from').value,to:sel,u,mode:$('mode').value,tac:$('tac').value,gen:g===''?null:+g}};
let armed='';
const ACT={
  base:()=>Base.open(sel),
  build:()=>order({k:'build',c:sel,u:$('unit').value,amt:+$('amt').value}),
  all:()=>{const x=S.c[+$('from').value];MOBILE.forEach(k=>$('u_'+k).value=k==='aa'?0:(k==='inf'?Math.floor((x.u[k]||0)*.8):x.u[k]||0))},
  send:()=>{const o=attack();if(o)order(o)},
  missile:()=>order({k:'strike',w:'missile',from:+$('silo').value,to:sel}),
  nuke:b=>{if(armed!=='nuke'){armed='nuke';b.textContent='Tap again to launch';return}armed='';order({k:'strike',w:'nuke',from:+$('silo').value,to:sel})},
  give:b=>order({k:'give',who:b.dataset.who,res:$('res_'+b.dataset.who).value,amt:+$('give_'+b.dataset.who).value}),
  listit:()=>order({k:'list',give:$('mg_res').value,gamt:+$('mg_amt').value,want:$('mw_res').value,wamt:+$('mw_amt').value}),
  unlock:async()=>{const v=$('opw').value,b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)),x=[...new Uint8Array(b)].map(n=>n.toString(16).padStart(2,'0')).join('');if(x==='a0b3e1024dc983f1a54d696cda03b69e0bc984baf26310bdd151a783d3cf74ce'){ownerOK=true;render(true)}else{$('note').textContent='Wrong password.'}},
  chat:()=>{const t=$('msg').value.trim();if(!t)return;$('msg').value='';order({k:'chat',text:t,who:$('to').value||null})},
  report:b=>{order({k:'report',who:b.dataset.who,text:'Reported from war records'});$('note').textContent='Report sent to the owner.'},
  ban:b=>{const id=b.dataset.who;admin('set_ban',{target:id,is_banned:!world.banned.includes(id)})},
  reset:b=>{if(armed!=='reset'){armed='reset';b.textContent='Tap again to end this season';return}armed='';
    const top=Object.values(S.P).filter(p=>p.joined!==null).map(p=>[p.name,S.c.filter(x=>x.o===p.id).length]).sort((a,b)=>b[1]-a[1])[0],speed=+$('speed').value;
    if(!sb){world={...world,start:Date.now(),speed};players={};ver++;render(true)}else admin('new_season',{new_speed:speed,winner:top?`${top[0]} with ${top[1]} countries`:''})}
};
$('panel').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;b.blur();
  if(b.dataset.o){order(JSON.parse(b.dataset.o))}else if(b.dataset.go){sel=+b.dataset.go;tab='Country';render(true);Gfx.fly(sel)}else if(b.dataset.look){const[x,y]=b.dataset.look.split(',').map(Number);Gfx.look(x,y)}else if(b.dataset.watch){const e=S.fx.find(e=>e.k==='battle'&&e.key===b.dataset.watch);if(e)Gfx.watch(e)}else if(b.dataset.a)ACT[b.dataset.a](b)};
$('panel').onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='msg')ACT.chat()};
Object.keys(TABS).forEach(t=>{const b=document.createElement('button');b.innerHTML=`<svg viewBox="0 0 24 24"><path d="${({'Country': 'M5 2v20h2v-7h11l-2-4 2-4H7V2z', 'Army': 'M12 1 3 5v6c0 6 4 10 9 12 5-2 9-6 9-12V5z', 'Nation': 'M12 3 2 9h20zM4 11v8H2v2h20v-2h-2v-8h-2v8h-3v-8h-2v8h-2v-8H9v8H6v-8z', 'Diplomacy': 'M3 12a5 5 0 0110 0 5 5 0 01-10 0zm8 0a5 5 0 0110 0 5 5 0 01-10 0z', 'War': 'M3 3l8 8-2 2-3-1-3 3 3 3 3-3-1-3 2-2 1 1 8-8v-3h-3l-5 5-5-5z', 'Market': 'M3 4h18l-2 6H5zM5 12h14v8H5zm3 2v4h3v-4z', 'Chat': 'M4 4h16v12H9l-5 4z', 'Records': 'M7 3h10v3h3v3a4 4 0 01-4 4 5 5 0 01-3 2v2h3v2H8v-2h3v-2a5 5 0 01-3-2 4 4 0 01-4-4V6h3z', 'Guide': 'M5 3h13v17H7a2 2 0 00-2 2zm3 3v2h7V6z'})[t]||''}"/></svg><span>${t}</span>`;b.onclick=()=>{tab=t;render(true)};$('tabs').append(b)});
$('join').onclick=()=>order({k:'join'});
$('panel').onchange=e=>{if(e.target.id==='from')have()};

/* map controls */
Gfx.onTap(i=>{if(!ready)return;sel=i;tab='Country';Gfx.sound('click');render(true);$('side').scrollTop=0});
$('zi').onclick=()=>Gfx.zoomAt(1.7);$('zo').onclick=()=>Gfx.zoomAt(1/1.7);
$('globe').onclick=()=>Gfx.world();
$('home').onclick=()=>{const own=S?mine():[];if(own.length)Gfx.fly(S.P[uid].capital??own[0]);else toast('You do not hold a country yet.')};
$('big').onclick=()=>$('big').setAttribute('aria-pressed',$('app').classList.toggle('bigmap'));
const LAYERS=[['names','Names'],['weather','Weather'],['night','Day and night'],['clouds','Clouds'],['sound','Sound'],['quality','High detail']];
const isOn=k=>k==='quality'?Gfx.opts.quality==='high':Gfx.opts[k];
function layers(){$('layers').innerHTML=LAYERS.map(([k,l])=>`<button data-l="${k}" aria-pressed="${!!isOn(k)}">${l}<b>${isOn(k)?'on':'off'}</b></button>`).join('')}
$('gear').onclick=()=>{layers();$('layers').hidden=!$('layers').hidden;$('gear').setAttribute('aria-expanded',!$('layers').hidden)};
$('layers').onclick=e=>{const k=e.target.closest('button')?.dataset.l;if(!k)return;Gfx.set(k,k==='quality'?(isOn(k)?'low':'high'):!isOn(k));layers();if(ready)render(true);else preview()};

/* accounts and sync */
async function all(table,season){let out=[];for(let from=0;;from+=1000){let q=sb.from(table).select('*');if(season)q=q.eq('season',season).order('id');const{data,error}=await q.range(from,from+999);if(error)throw error;out=out.concat(data);if(data.length<1000)return out}}
let loading=null;
function refresh(){return loading||(loading=(async()=>{try{
  const[{data:w,error},ps,t]=await Promise.all([sb.from('world').select('*').single(),all('profiles'),sb.rpc('server_now')]);if(error)throw error;
  if(t.data)offset=t.data-Date.now();
  if(w.season!==world.start)rows=new Map;
  world={start:w.season,speed:w.speed,banned:[],hall:w.hall||[]};owner=w.owner===uid;
  profiles={};ps.forEach(p=>profiles[p.user_id]=p);
  if(!ckp||ckp.season!==w.season||Date.now()-ckpAt>60000){try{const{data:cr}=await sb.from('checkpoints').select('h,state').eq('season',w.season).order('h',{ascending:false}).limit(1);ckpAt=Date.now();ckp=cr&&cr[0]?{season:w.season,...cr[0].state,h:cr[0].h}:{season:w.season}}catch(e){ckp={season:w.season}}}
  (await all('orders',w.season)).forEach(r=>rows.set(r.id,r));
  retryN=0;rebuild();ready=!!profiles[uid];canWrite=ready&&!profiles[uid].banned;
  $('namebox').hidden=ready;$('note').textContent=!ready?'Pick a name for your nation.':canWrite?'':'This account is banned from playing.';render()
}catch(e){console.error(e);retryN=Math.min(6,retryN+1);$('note').textContent=`Cannot reach the server (${e.message||e.code||'network'}). Retrying in ${retryN*2}s.`;setTimeout(()=>refresh(),retryN*2000)}finally{loading=null}})())}
let retryN=0;
async function enter(session){
  $('auth').hidden=!!session;$('game').hidden=!session;$('out').hidden=!session;
  if(!session){ready=false;preview();$('note').textContent='Sign in or create an account to play.';return}
  uid=session.user.id;await refresh();
}
let ckp=null,ckpAt=0,ckpBusy=false;
async function maybeCheckpoint(now){if(!owner||ckpBusy||!sb||!window.supabase)return;
  const target=Math.floor((Math.max(0,now-5*60000)-world.start)/H*world.speed);if(target<2||(ckp&&ckp.c&&ckp.h>=target-1))return;
  ckpBusy=true;try{const T=world.start+target/world.speed*H,s=sim(world,players,T,MAP,ckp&&ckp.c?ckp:null),st=s.snapshot();
    const{error}=await sb.from('checkpoints').upsert({season:world.start,h:st.h,state:st});if(!error){ckp={season:world.start,...st};ckpAt=Date.now();
      const{data:old}=await sb.from('checkpoints').select('h').eq('season',world.start).order('h',{ascending:false}).range(3,200);if(old&&old.length)await sb.from('checkpoints').delete().eq('season',world.start).lte('h',old[0].h)}}catch(e){}ckpBusy=false}
let presCh=null,here={};
function goOnline(){if(presCh||!sb||!window.supabase)return;try{
  presCh=sb.channel('lc-online',{config:{presence:{key:uid}}});
  presCh.on('presence',{event:'sync'},()=>{here={};const st=presCh.presenceState();for(const k in st)here[k]=st[k][0]?.name||'?';const b=$('online');b.hidden=false;b.textContent='Online: '+Object.keys(here).length;if(!$('onl').hidden)showOnline()})
   .subscribe(s=>{if(s==='SUBSCRIBED')presCh.track({name:profiles[uid]?.name||'Player'})})}catch(e){}}
function showOnline(){const box=$('onl');box.innerHTML='<b>Online now</b>'+Object.entries(here).map(([id,n])=>`<div>${esc(n)}${id===uid?' (you)':''}</div>`).join('')}
{const d=document.createElement('div');d.id='onl';d.hidden=true;document.body.append(d);$('online').onclick=()=>{d.hidden=!d.hidden;if(!d.hidden)showOnline()}}
function start(){goOnline();
  const tutorial=/[?&]tutorial/.test(location.search);
  if(location.search.includes('practice')||tutorial||!window.supabase){ready=true;owner=!tutorial;if(tutorial){world={start:Date.now()-5000,speed:1200,banned:[],hall:[]};$('learn').hidden=true}$('auth').hidden=true;$('game').hidden=false;$('note').textContent=tutorial?'Test world: nothing here is saved.':'Practice mode: nothing here is saved or shared.';render(true);if(tutorial)Tut.begin();return}
  preview();
  sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  const creds=()=>({email:$('email').value.trim(),password:$('password').value});
  $('auth').onsubmit=async e=>{e.preventDefault();const{error}=await sb.auth.signInWithPassword(creds());$('note').textContent=error?error.message:''};
  $('signup').onclick=async()=>{const{data,error}=await sb.auth.signUp({...creds(),options:{emailRedirectTo:location.origin+location.pathname}});
    $('note').textContent=error?(/rate|limit|429|sending/i.test(error.message)||error.status===429||error.status===500?'The email limit was hit, so no confirmation could be sent. If you already signed up, just press Sign in. Otherwise ask the host to turn off email confirmation.':error.message):data.session?'':'Check your email for a confirmation link, then sign in.'};
  $('out').onclick=async()=>{await sb.auth.signOut();location.reload()};
  $('setname').onclick=async()=>{const n=$('name').value.trim();const{error}=await sb.rpc('set_name',{new_name:n});if(error)$('note').textContent=error.code==='23505'?'That name is taken.':'Names are 2 to 18 characters.';else await refresh()};
  let current;
  sb.auth.onAuthStateChange((_,s)=>{const id=s?.user.id||null;if(id===current)return;current=id;setTimeout(()=>enter(s),0)});
  let soon;const nudge=()=>{clearTimeout(soon);soon=setTimeout(()=>current&&refresh(),400)};
  sb.channel('world').on('postgres_changes',{event:'*',schema:'public'},nudge).subscribe();
  setInterval(()=>current&&refresh(),20000);
}
Base.init({S:()=>S,uid:()=>uid,MAP,order:o=>order(o),now:clock,world:()=>world,visible:i=>ready?visible(i):true,sound:k=>Gfx.sound(k),dur});
Gfx.onClash=b=>{if(ready)Base.open(b.to)};
function alerts(){const el=$('alert');if(!el||!S)return;const mine_=S.battles.filter(b=>b.id===uid||S.c[b.to].o===uid);
  const html=mine_.map(b=>`<button data-b="${b.to}">⚔ ${esc(MAP[b.to].n)}: battle round ${b.log.length+1}/${S.rounds}. Watch and command</button>`).join('');if(el.innerHTML!==html)el.innerHTML=html;el.hidden=!html}
$('alert').onclick=e=>{const b=e.target.closest('button');if(b)Base.open(+b.dataset.b)};
start();
setInterval(()=>{render();alerts()},1000);
