/* Long Conquest tutorial: a guided test world (time runs 1200x). Skippable at any point.
   Steps either wait for you to do something (checked against the game state) or just read and tap Next. */
const Tut=(()=>{
const CH=['Your nation','Build your army','Go to war','Run the nation','Diplomacy','Super weapons','The world'];
const $q=s=>document.querySelector(s),O=(k,x='')=>`[data-o*='"k":"${k}"']${x}`,V=(k,v)=>`[data-o*='"${k}":"${v}"']`;
const tabBtn=n=>[...document.querySelectorAll('#tabs button')].find(b=>b.textContent===n);
let i=0,n0=0,h0=0,tgt2=null,doneAt=0,card=null,hlEls=[],seen=new WeakSet,setDone=false,sawQuiz=false,shown='',accepting={},active=false,min=false;
const orders=()=>players[uid]?.orders||[];
const did=f=>orders().slice(n0).some(f);
const cap=()=>{const me=S.P[uid];return me&&me.capital!==null&&S.c[me.capital].o===uid?me.capital:mine()[0]};
const target=()=>{if(tgt2!==null&&!S.c[tgt2].o)return tgt2;const c=cap();if(c===undefined)return null;
  for(const a of [c,...mine()])for(const j of MAP[a].l)if(!S.c[j].o){tgt2=j;return j}tgt2=null;return null};
const nm=i=>i===null||i===undefined?'a neighbor':MAP[i].n;
const reach=s=>s!==null&&S.c[s].o!==uid&&mine().some(j=>MAP[j].l.includes(s)||MAP[j].s.includes(s));
const bot=()=>S.P.bot&&S.P.bot.joined!==null;
const ic=(k)=>icon(k,'');
const lastBattle=()=>S.fx.filter(e=>e.k==='battle'&&e.by===uid).pop();
const botDo=o=>{if(!players.bot)return;players.bot.orders.push({...o,t:Date.now()});ver++;cache=''};

const STEPS=[
/* 0 Your nation */
{ch:0,t:'Welcome, commander',x:'This is a practice world that runs <b>super fast</b>, so you can try everything without waiting days. Nothing here counts. Tap <b>Skip tutorial</b> any time.',next:1},
{ch:0,t:'Get your country',x:'Everyone gets a <b>random country</b> when they join, so nobody picks the best one. Tap the gold button.',hl:()=>['#join'],done:()=>mine().length>0,view:'world'},
{ch:0,t:'This is your land',x:()=>`You rule <b>${nm(cap())}</b>. Your color fills it, the flag marks your <b>capital</b>, and the badge shows how many troops sit there. Grey countries are neutral and have their own armies.`,view:'own',next:1},
{ch:0,t:'Move the map',x:'Drag to move, pinch or scroll to zoom. Zoom in far enough and you see each unit. The buttons on the right: zoom, go to your capital, whole world, bigger map, and map layers (weather, night, sound).',hl:()=>['#ctl'],next:1},
{ch:0,t:'Tap a country',x:()=>`Tap <b>${nm(target())}</b>, your neighbor. The gold dashed borders show every country you can reach.`,go:{tab:'Country',sel:'none'},map:()=>target(),hl:()=>[],done:()=>sel!==null,view:'tgt'},
{ch:0,t:'Reading a country',x:()=>{const t=stats(MAP[sel??target()].n);return`Panel on the right: who owns it, terrain, weather, and four ratings (wealth, people, oil, metal). Rich countries earn more, crowded ones start with big armies, oil and metal feed your war machine. Poor countries get <b>Underdog</b> perks.`},next:1,hl:()=>['#panel']},
{ch:0,t:'Passive income',x:'No clicking for money. <b>Money, food, oil and metal arrive every hour on their own.</b> The green numbers are your income per game hour. Money buys units, food feeds troops, oil fuels vehicles, ships and planes, metal builds them. Armies cost upkeep, so a huge army earns less.',hl:()=>['#me'],next:1},
{ch:0,t:'Borrow money',x:'Need cash now? Open <b>Nation</b> and tap <b>Borrow</b>. You owe a bit more than you borrow and the debt grows 5% a day. <b>Repay debt</b> clears it.',go:{tab:'Nation',sel:'none'},hl:()=>[O('loan')],done:()=>did(o=>o.k==='loan')},
/* 1 Build your army */
{ch:1,t:'Troop types',x:'Open the <b>Army</b> tab. Every unit has a specialty. Infantry defend cheaply and hold mountains. Tanks break through on plains. Artillery crush infantry and forts. Special forces raid mountains. Jets rule the sky, bombers smash armor and ships, drones hunt tanks and subs, anti-air shoots down all aircraft. Navy and subs fight at sea.',go:{tab:'Army'},hl:()=>[tabBtn('Army')],next:1},
{ch:1,t:'Counters',x:'Each type gets <b>up to double strength</b> against what it counters. Example: send tanks at a country full of infantry and artillery and they crush it. Send bombers at a country with anti-air and they get shot down. Scout what the enemy has, then bring the counter.',next:1},
{ch:1,t:'Recruit troops',x:'On <b>your</b> country, pick <b>Tanks</b>, then tap Recruit. Vehicles, ships and aircraft need a <b>factory</b>. Infantry and special forces do not. Ships need a coast.',go:{tab:'Country',sel:'own'},view:'own',hl:()=>['#unit','[data-a=build]'],set:()=>{const u=$('unit');if(!u)return false;u.value='tank';$('amt').value=3;return true},done:()=>did(o=>o.k==='build')},
{ch:1,t:'Open your base',x:'Every country has a <b>base map</b>, like Clash of Clans. Tap <b>Open base and build</b> to see it from above.',hl:()=>['[data-a=base]'],go:{tab:'Country',sel:'own'},done:()=>Base.isOpen},
{ch:1,t:'Build where it counts',x:'Pick <b>Fort</b>, then move over the map: each tile tells you its bonus. <b>Hills give forts +30%</b>, mountains +50%. Grey arrows show where each neighbor attacks from, with your defense rating. Forts and trenches only help if they <b>face the enemy</b>. Place a fort.',hl:()=>['#bpanel .tools'],done:()=>did(o=>o.k==='improve'&&o.what==='fort'&&o.tx!==undefined)},
{ch:1,t:'Hide your factories',x:'<b>Factories</b> make your vehicles and planes, and an enemy that wins can wreck them. Put them <b>behind mountains and water</b>, away from the arrows. Their cover % is shown when you hover. Build one, or tap <b>Next</b>.',hl:()=>['#bpanel .tools'],next:1},
{ch:1,t:'Unit lines',x:'Scroll the side panel: <b>Unit lines</b>. Troops in the <b>front line</b> take most of the losses, the <b>rear</b> is safe. Keep artillery, anti-air and planes in the back. Move one unit type to another line, or tap <b>Next</b>.',hl:()=>['#bpanel'],next:1},
{ch:1,t:'Back to the map',x:'Close the base with the <b>X</b> (or Esc).',hl:()=>['#bpanel .x'],done:()=>!Base.isOpen},
{ch:1,t:'Defense stance',x:'Pick how this country defends. <b>Dig in</b>, <b>Mobile reserve</b> or <b>Counterattack</b>. Attackers pick a tactic too: Flanking beats Dig in, Blitz beats Mobile reserve, Frontal push beats Counterattack. A smart attacker reads your stance. Set one.',hl:()=>[O('stance')],done:()=>did(o=>o.k==='stance')},
{ch:1,t:'Set an ambush',x:'An <b>ambush</b> cuts the first attacker\'s army by 25% before the fight even starts. It is used up once triggered.',hl:()=>[O('ambush')],done:()=>did(o=>o.k==='ambush')},
{ch:1,t:'Your capital',x:'The flagged <b>capital</b> is your heart. Lose it and morale drops 25. Land cut off from your capital attacks 25% weaker (no supply). <b>Make capital</b> moves it for 200 money.',next:1,hl:()=>[O('capital')]},
/* 2 War */
{ch:2,t:'Pick a target',x:()=>`Tap <b>${nm(target())}</b> again, or any neighbor, to see the attack panel.`,go:{tab:'Country',sel:'none'},map:()=>target(),done:()=>reach(sel),view:'tgt'},
{ch:2,t:'Terrain and weather',x:()=>{const x=S.c[sel??target()];return`${nm(sel??target())} is <b>${x.ter}</b> and the weather is <b>${weatherAt(sel??target(),S.h)}</b>. Mountains and jungle help defenders (and special forces), tanks love plains, storms and fog weaken planes, snow slows attackers. Big armies also lose power on narrow ground.`},next:1},
{ch:2,t:'Choose your army',go:{tab:'Country',sel:'tgt'},x:'Pick which of your countries attacks and how many of each unit. Tap <b>Fill all attackers</b> for a quick army (it keeps 20% of your infantry home).',hl:()=>['[data-a=all]','#from'],done:()=>MOBILE.some(k=>+(($('u_'+k)||{}).value)>0)},
{ch:2,t:'Pick a tactic',go:{tab:'Country',sel:'tgt'},x:()=>{const x=S.c[sel??target()],best=Object.keys(BEATS).find(k=>BEATS[k]===x.st);return`Their stance is <b>${STANCE[x.st]}</b>, so the best tactic is <b>${TACTIC[best]}</b> (+30% attack). Wrong guess and they get +30% instead. Spies show stances in fog.`},hl:()=>['#tac'],next:1},
{ch:2,t:'Send them',go:{tab:'Country',sel:'tgt'},x:'Tap <b>Send</b>. Land trips take 2 hours, sea 6, aircraft 1. You will see them march.',hl:()=>['[data-a=send]'],done:()=>did(o=>o.k==='go'&&o.mode!=='feint')},
{ch:2,t:'The march',x:'Watch the column march along the line. Ships sail and planes fly if you send those. Others see your armies too, unless you fake it.',map:()=>target(),done:()=>S.fx.some(e=>e.k==='clash'&&e.by===uid&&e.t>=h0-.01)||S.battles.some(b=>b.id===uid),view:'tgt'},
{ch:2,t:'The battle begins',x:'Armies met! The red alert at the top opens the <b>live battle</b>. Tap it, then zoom in and watch your soldiers fight.',hl:()=>['#alert button'],done:()=>(Base.isOpen&&Base.mode==='battle')||S.fx.some(e=>e.k==='battle'&&e.by===uid&&e.t>=h0-.01)},
{ch:2,t:'Command your troops',x:'Battles run in <b>rounds</b>. Between rounds you can change your <b>tactic</b>, pick a <b>focus</b> (troops, forts or factories), send <b>reinforcements</b> or <b>retreat</b>. Pick a tactic now.',hl:()=>['#bpanel .row'],done:()=>did(o=>o.k==='tactic'||o.k==='focus'||o.k==='retreat')||!S.battles.some(b=>b.id===uid)},
{ch:2,t:'Wait for the result',x:'Keep watching. After six rounds, or when one side breaks, the battle ends and the winner takes the land.',done:()=>S.fx.some(e=>e.k==='battle'&&e.by===uid&&e.t>=h0-.01)},
{ch:2,t:'Back to the map',x:'Tap <b>Back to the base</b>, then the X to return to the map.',done:()=>!Base.isOpen},
{ch:2,t:'Battle report',x:()=>{const e=lastBattle(),r=S.reports.filter(r=>r.ids.includes(uid)).pop();return`${e?(e.won?'<b>Victory!</b>':'<b>Repelled.</b>'):''} Open <b>War</b> for the full report: power numbers, terrain, tactics, losses. Tap <b>Watch</b> to replay the fight. Conquered land pays nothing for 12 hours and captured enemy troops become prisoners you can return or put to work.`},go:{tab:'War'},hl:()=>['[data-watch]',tabBtn('War')],next:1},
{ch:2,t:'Attack types',go:{tab:'Country',sel:'tgt'},x:'Under <b>Attack type</b>: <b>Siege</b> (12 hours slower, wears down forts and defenders first). <b>Amphibious</b> (sea landing, weak without navy). <b>Paratroopers</b> (jets drop infantry up to two countries away). <b>Blockade</b> (navy stops their income until broken). <b>Fake movement</b> (looks real to others).',next:1,hl:()=>['#mode']},
{ch:2,t:'Try a fake',x:'Fill an army, set the type to <b>Fake movement</b> and Send. Enemies see a real army marching. Only you (and anyone who broke your codes) know it is fake. Use it to pull defenders away.',go:{tab:'Country',sel:'tgt'},hl:()=>['#mode','[data-a=all]','[data-a=send]'],set:()=>{const m=$('mode');if(!m)return false;m.value='feint';return true},done:()=>did(o=>o.k==='go'&&o.mode==='feint')},
{ch:2,t:'More war tricks',x:'<b>Pincer</b>: hit one country from two sides within an hour for +20%. <b>Surprise attacks</b> without declaring war an hour ahead count as a betrayal. <b>Retreat</b> a marching army from the War tab. <b>Generals</b> boost attack, defense or supply. <b>Veterans</b> from past battles fight better.',next:1},
/* 3 Nation */
{ch:3,t:'Government',x:'Pick a government in <b>Nation</b>. Democracy: more money, happier people, weaker surprise attacks. Monarchy: steady morale. Dictatorship: stronger attack but unhappier and coup risk. Communism: cheaper units, less money. Changing costs 10 morale. Try one.',go:{tab:'Nation',sel:'none'},hl:()=>[O('gov')],done:()=>did(o=>o.k==='gov')},
{ch:3,t:'Policies',x:'Flip policies on and off: high taxes, conscription, free trade, war economy, rationing, welfare, censorship. Each helps one thing and hurts another. Turn one on.',hl:()=>[O('policy')],done:()=>did(o=>o.k==='policy')},
{ch:3,t:'Autopilot',x:'Going to sleep? Under <b>Autopilot</b> in Nation, <b>border guards</b>, <b>auto reinforce</b>, <b>auto stance</b> and <b>auto repair</b> defend you while you are away. <b>Auto recruit</b> and <b>auto research</b> spend spare money. Flip one.',go:{tab:'Nation',sel:'none'},hl:()=>[O('auto')],done:()=>did(o=>o.k==='auto')},
{ch:3,t:'Tech tree',x:'Weapons (+10% attack), armor, logistics (faster armies), industry (+20% income), medicine, intelligence and nuclear. Each has 3 levels. Buy one if you can afford it.',hl:()=>[O('tech')],done:()=>did(o=>o.k==='tech')},
{ch:3,t:'Generals',x:'Hire a general. Attackers boost attacks, defenders boost your garrisons, logisticians ignore the supply penalty. They level up with wins. Pick one in the attack form.',hl:()=>[O('general')],done:()=>did(o=>o.k==='general')},
{ch:3,t:'Home front',x:'<b>Happiness</b> of each country and <b>morale</b> of the nation drive everything. War weariness grows as you fight. Unhappy countries revolt and may leave you. Democracies vote every 3 days, unhappy dictators face coups. Tap <b>Propaganda</b> to lift morale.',hl:()=>[O('propaganda')],done:()=>did(o=>o.k==='propaganda')},
{ch:3,t:'Black market and debt',x:'<b>Black market</b> sells 60 food, oil or metal for a pile of money, but 15% of dealers just run off with your cash. Debt grows with interest, and a negative balance makes soldiers desert.',hl:()=>[O('market')],next:1},
/* 4 Diplomacy */
{ch:4,t:'A rival appears',x:'Another player joined: <b>Rival Bot</b>. Open <b>Diplomacy</b>. Real players show up here too.',go:{tab:'Diplomacy',sel:'none'},pre:()=>{if(!players.bot){players.bot={name:'Rival Bot',season:world.start,orders:[{k:'join',t:Date.now()}]};ver++;cache=''}},gate:bot,next:1,hl:()=>[tabBtn('Diplomacy')]},
{ch:4,t:'Declare war',x:'Tap <b>Declare war</b> on the bot. Declare at least an hour before attacking or it counts as a <b>surprise attack</b> and a betrayal.',hl:()=>[O('war')],done:()=>did(o=>o.k==='war')},
{ch:4,t:'Make peace',x:'Offer <b>peace</b>. The bot accepts in a moment. Real players accept in their Offers box.',hl:()=>[O('offer',V('type','peace'))],done:()=>did(o=>o.k==='offer'&&o.type==='peace')},
{ch:4,t:'Non-aggression pact',x:'A <b>pact</b> means neither side can attack. <b>Alliance</b> shares vision and lets you move troops through. <b>Vassal</b>: you pay a fifth of income to your lord. Breaking any treaty counts as a betrayal. Offer a pact.',hl:()=>[O('offer',V('type','nap'))],done:()=>did(o=>o.k==='offer'&&o.type==='nap')},
{ch:4,t:'Accept an offer',x:'The bot is offering you an <b>alliance</b>. Offers to you appear at the top of Diplomacy. Tap <b>Accept</b>.',pre:()=>botDo({k:'offer',who:uid,type:'ally'}),hl:()=>[O('accept')],done:()=>did(o=>o.k==='accept')},
{ch:4,t:'Trade and aid',x:'Offer a <b>trade route</b>: both sides earn extra money every hour (more with free trade). You can also <b>send aid</b> of any resource, and <b>sanction</b> a nation to cut its income. Offer a trade route.',hl:()=>[O('offer',V('type','trade'))],done:()=>did(o=>o.k==='offer'&&o.type==='trade')},
{ch:4,t:'Spies',x:'Spy missions cost 100: <b>Scout</b> (see their forces for 24 hours), <b>Sabotage</b> (destroys a factory), <b>Assassinate</b> a general, <b>Break codes</b> (read their real orders and fakes). They can fail and get caught. Send a spy.',hl:()=>[O('spy')],done:()=>did(o=>o.k==='spy')},
{ch:4,t:'World council',x:'Every player can vote on <b>nuke bans</b>, <b>24 hour ceasefires</b> and <b>sanctions</b>. Votes close after 12 hours and the majority wins. Propose a ceasefire (nobody can attack while one runs).',hl:()=>[O('propose')],done:()=>did(o=>o.k==='propose')},
{ch:4,t:'Chat',x:'Talk to everyone or send a private message. Plot, bluff, betray.',go:{tab:'Chat'},hl:()=>['#msg','[data-a=chat]'],done:()=>did(o=>o.k==='chat')},
/* 5 Super weapons */
{ch:5,t:'Build a missile',x:'<b>Missiles</b> hit a country from afar: they kill 25% of its troops and can wreck forts and factories. Recruit one.',go:{tab:'Country',sel:'own'},view:'own',hl:()=>['#unit','[data-a=build]'],set:()=>{const u=$('unit');if(!u)return false;u.value='missile';$('amt').value=1;return true},done:()=>mine().some(j=>S.c[j].u.missile>0)},
{ch:5,t:'Fire it',x:()=>`Select <b>${nm(target())}</b> and tap <b>Fire missile</b>.`,go:{tab:'Country',sel:'tgt'},map:()=>target(),hl:()=>['[data-a=missile]'],done:()=>did(o=>o.k==='strike'),view:'tgt'},
{ch:5,t:'Shields and nukes',x:'<b>Missile defense</b> units each add a chance to stop incoming missiles and nukes. <b>Nukes</b> (nuclear tech level 2, 1000 money) wipe out 90% of a country, leave radioactive fallout for 3 days and hurt everybody\'s morale. You have to tap twice to launch. Nobody wants to be the one who uses it.',next:1},
/* 6 World */
{ch:6,t:'Fog of war',x:'You only see countries that are yours, your allies\', next to your border, or mapped by spies. Everything else sits under <b>fog</b>: you cannot see troops or stances.',go:{tab:'Country'},view:'world',next:1},
{ch:6,t:'A living world',x:'Four <b>seasons</b>, changing <b>weather</b>, <b>pandemics</b> that spread between neighbors, and <b>disasters</b> (earthquakes, floods, droughts, hurricanes). Every day a <b>world event</b> can drop gold, an oil crisis, a harvest or games.',next:1},
{ch:6,t:'Records and seasons',x:'<b>Records</b> shows wars, wins and achievements. A season lasts 90 days: whoever holds the most countries wins and goes into the hall of fame. Then the owner starts a new one.',go:{tab:'Records'},hl:()=>[tabBtn('Records')],next:1},
{ch:6,t:'You are ready',x:'That was everything. Keep playing in the test world, or jump into the real game.',final:1}
];

/* card */
function build(){card=document.createElement('div');card.id='tut';card.setAttribute('role','dialog');card.setAttribute('aria-label','Tutorial');
  card.innerHTML='<div class="tt"><span class="tc"></span><button class="tm" aria-label="Shrink tutorial">▾</button></div><div class="tp"><i></i></div><div class="tb"><b class="th"></b><div class="tx"></div><div class="ts"></div></div><div class="tr"></div>';
  document.body.append(card);$('app').classList.add('tutoring');
  card.querySelector('.tm').onclick=()=>{min=!min;card.classList.toggle('min',min);card.querySelector('.tm').textContent=min?'▴':'▾'};
  card.querySelector('.tr').onclick=e=>{const b=e.target.closest('button');if(!b)return;({next,skip:()=>next(),chap:skipChapter,quit:()=>quit(b),stay:stay,play:()=>exit()})[b.dataset.t]?.(b)}}
let quitArm=false;
function quit(b){if(!quitArm){quitArm=true;b.textContent='Tap again to leave';setTimeout(()=>{quitArm=false;if(b.isConnected)b.textContent='Skip tutorial'},3000);return}exit()}
function exit(){try{localStorage.setItem('lc-tut','1')}catch(e){}location.href=location.pathname}
function stay(){active=false;Gfx.hint(-1);clearHl();card.remove();card=null;$('app').classList.remove('tutoring');$('note').textContent='Test world: nothing here is saved.'}
function clearHl(){hlEls.forEach(e=>e.classList.remove('tut-hl'));hlEls=[]}
function enter(){const s=STEPS[i];if(!s){return}n0=orders().length;h0=S.h;doneAt=0;setDone=false;sawQuiz=false;seen=new WeakSet;shown='';
  if(s.go){if(s.go.tab)tab=s.go.tab;if('sel' in s.go){sel=s.go.sel==='own'?cap()??null:s.go.sel==='tgt'?target():s.go.sel==='none'?null:s.go.sel}}
  s.pre&&s.pre();render(true);
  const m=s.map?s.map():null;Gfx.hint(m===null||m===undefined?-1:m);
  if(s.view==='own'&&cap()!==undefined)Gfx.fly(cap());else if(s.view==='tgt'&&target()!==null)Gfx.fly(target());else if(s.view==='world')Gfx.world();
  paint()}
function paint(){const s=STEPS[i];if(!card||!s)return;
  const text=typeof s.x==='function'?s.x():s.x,gate=s.gate?s.gate():true,waiting=!s.next&&!s.final,finished=!!doneAt;
  const key=[i,text,gate,finished,min].join('|');if(key===shown)return;shown=key;
  card.querySelector('.tc').textContent=`Chapter ${s.ch+1} of ${CH.length}: ${CH[s.ch]}`;card.querySelector('.tp i').style.width=(i/(STEPS.length-1)*100)+'%';
  card.querySelector('.th').textContent=s.t;card.querySelector('.tx').innerHTML=text;
  card.querySelector('.ts').innerHTML=finished?'<span class="ok">✔ Nice!</span>':waiting?'<span class="wait">Do it to continue…</span>':!gate?'<span class="wait">Waiting for it to happen…</span>':'';
  const b=(t,l,c='')=>`<button data-t="${t}" class="${c}">${l}</button>`;
  card.querySelector('.tr').innerHTML=s.final?b('play','Play for real','main')+b('stay','Keep experimenting'):(s.next?`<button data-t="next" class="main" ${gate?'':'disabled'}>Next ▸</button>`:b('skip','Skip step'))+b('chap','Skip chapter')+b('quit','Skip tutorial')}
function next(){if(i<STEPS.length-1){i++;enter()}}
function skipChapter(){const c=STEPS[i].ch;while(i<STEPS.length-1&&STEPS[i].ch===c)i++;enter()}
function hl(){const s=STEPS[i];clearHl();if(!s||!s.hl)return;
  for(const x of s.hl()){const el=typeof x==='string'?$q(x):x;if(!el)continue;el.classList.add('tut-hl');hlEls.push(el);if(!seen.has(el)){seen.add(el);el.scrollIntoView({block:'center',behavior:'smooth'})}}}
function tick(){if(!active||!card)return;const s=STEPS[i];if(!s)return;
  /* the bot says yes to offers */
  S.offers.filter(o=>o.to==='bot'&&o.from===uid).forEach(o=>{const k=o.type+o.t;if(!accepting[k]){accepting[k]=1;setTimeout(()=>botDo({k:'accept',who:uid,type:o.type}),1500)}});
  if(s.set&&!setDone)setDone=!!s.set();
  hl();paint();
  if(s.done&&!doneAt&&s.done()){doneAt=Date.now();shown='';Gfx.sound('win');paint();setTimeout(()=>{if(STEPS[i]===s)next()},1400)}}
function begin(){active=true;build();i=0;enter()}
return{begin,tick,get active(){return active},jump(n){i=n;enter()},STEPS}})();
