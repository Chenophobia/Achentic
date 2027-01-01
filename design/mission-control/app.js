{
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const apps=[
{id:'budget',name:'Budget',version:'3.2.0',next:'3.3.0',limit:5,up:'99.9%',errors:0,spent:['$21.40','$88.20','$164.75'],news:[['Sort payments by date','Improved']],past:[['3.2.0','Today','Add a payment by photo. Search is faster'],['3.1.0','12 December','Search in all payments']],features:[['See payments','Live',1,['All payments in one list', 'Income and spending apart', 'Open one payment']],['Search','Live',1,['Find by name or amount', 'Search while you type']],['Add a payment','Live',2,['By hand', 'By photo']],['Spending per month','Building',2,['One total for each month', 'Compare two months']],['Sort payments','Planned',1,['By amount', 'By date']],['Log in','Live',2,['With a passkey', 'Stay signed in']]]},
{id:'words',name:'Words app',version:'1.4.0',next:'1.5.0',limit:2,up:'99.8%',errors:1,spent:['$12.10','$61.90','$171.30'],news:[['Save your cards to a file','New'],['Cards open faster','Improved'],['The streak stays after midnight','Fixed'],['Newer building blocks','Also in it']],past:[['1.4.0','20 December','Count the streak'],['1.3.0','8 December','Listen to each card']],features:[['Review cards','Live',1,['Four answers for each card', 'A new card every day']],['Count the streak','Live',2,['Days in a row', 'Survives midnight']],['Listen to cards','Live',1,['Each card read aloud', 'Slower speech']],['Sort cards by date','Ready',1,['Newest first']],['Export my cards','Building',5,['One file for all decks', 'Choose which deck']],['Choose a deck','Planned',1,['Remember the last deck']]]},
{id:'achentic',name:'Achentic',version:'5.1.0',next:'5.2.0',limit:1,up:'100%',errors:0,spent:['$6.10','$31.45','$76.30'],news:[['A page for the queue','New']],past:[['5.1.0','28 December','Limits for each project']],features:[['Queue','Ready',1,['Move a ticket up']],['Releases','Live',2,['New, improved, fixed', 'Go back to the version before']],['Alerts','Live',1,['One channel for each project']],['Agent limits','Live',1,['A limit for each project']],['Rules','Planned',2,['Add a rule', 'See where it counts']]]}];
const app=id=>apps.find(a=>a.id===id);
const steps=['Queued','Building','Checking','Merged','Live'];
let tickets=[
{id:'BU-28',app:'budget',t:'Read payments from a PDF',s:'Stuck',time:'2 h 10 min',cost:'$14.30',why:'Three tries failed. Some banks send the PDF as a picture, and the app cannot read those yet.',fix:'Try again with a tool that reads pictures. The finished work is kept.',no:'You keep typing these payments in by hand.'},
{id:'WO-52',app:'words',t:'Remember the last deck',s:'ask',why:'The app always opens on the first deck, so you look for yours each time.',fix:'It opens on the deck you used last. One small ticket.',no:'You keep choosing your deck by hand.'},
{id:'BU-31',app:'budget',t:'Show spending per month',s:'Building',sum:'A page with one total for each month, so you see where your money goes.',tries:[['Building the page with the totals','22 min']],time:'22 min',cost:'$4.10',who:[['Builder','Sonnet, medium effort','Writing the chart'],['Researcher','Sonnet, medium effort','Reading how payments are stored'],['Researcher','Sonnet, medium effort','Comparing two layouts']],costs:[['Design','6 min','$1.20'],['Building, try 1','16 min','$2.90']],check:[['Each month shows one total',1],['It works on a phone',0],['Old payments are counted',0]]},
{id:'WO-49',app:'words',t:'Export my cards',s:'Building',sum:'A button that saves all your cards in a file you can open in Excel.',tries:[['Adding the export button','9 min']],time:'9 min',cost:'$1.80',who:[['Builder','Sonnet, medium effort','Adding the export button']],costs:[['Building, try 1','9 min','$1.80']],check:[['The file opens in Excel',0],['Every deck is in it',0]]},
{id:'BU-30',app:'budget',t:'Edit a payment',s:'Checking',sum:'You can change the amount, the date and the name of a payment you already saved.',tries:[['Built the edit screen','31 min','Cancel still changed the amount.'],['Made Cancel undo everything','9 min']],time:'48 min',cost:'$7.90',who:[['Judge','Opus, medium effort','Trying it on a phone'],['Helper','Sonnet, medium effort','Reading the tests'],['Builder','Sonnet, medium effort','Finished after two tries']],costs:[['Building, try 1','31 min','$5.10'],['Tests','2 min','Free'],['Checking, try 1','4 min','$0.90'],['Building, try 2','9 min','$1.40'],['Checking, try 2','2 min','$0.50']],check:[['A changed amount is saved',1],['The total follows',1],['Cancel changes nothing',0]]},
{id:'BU-33',app:'budget',t:'The login page does not open',s:'Queued',note:'Breaking bug, always first',bug:1},
{id:'WO-50',app:'words',t:'Save cards to a file',s:'Queued'},
{id:'BU-32',app:'budget',t:'Sort by amount',s:'Queued'},
{id:'WO-51',app:'words',t:'Choose which deck to save',s:'Queued',needs:'WO-50'},
{id:'WO-48',app:'words',t:'The streak stays after midnight',s:'Merged',time:'31 min',cost:'$3.20',day:'Today'},
{id:'AC-12',app:'achentic',t:'A page for the queue',s:'Merged',time:'1 h 5 min',cost:'$6.10',day:'Yesterday'},
{id:'BU-29',app:'budget',t:'Add a payment by photo',s:'Live',time:'1 h 20 min',cost:'$9.40',day:'Today'},
{id:'BU-27',app:'budget',t:'Search payments',s:'Live',time:'44 min',cost:'$5.20',day:'Yesterday'},
{id:'WO-47',app:'words',t:'Slower speech',s:'Live',time:'38 min',cost:'$4.40',day:'Yesterday'},
{id:'AC-11',app:'achentic',t:'Alerts for each project',s:'Live',time:'52 min',cost:'$5.80',day:'Yesterday'}];
let only='',span=0,most=4;
const ais={budget:['Claude'],words:['ChatGPT'],achentic:['ChatGPT']};
const spans=['7 days','Month','All time'];

const paused=new Set(), waiting=new Set();
const tk=id=>tickets.find(t=>t.id===id), of=s=>tickets.filter(t=>t.s===s);

const btn='inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium sm:min-h-9 ', solid=btn+'bg-ink text-page hover:opacity-85', plain=btn+'border border-line hover:bg-hover', quiet='-mx-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-soft hover:text-ink sm:min-h-9';
const h1=(t,sub='')=>`<h1 tabindex="-1" class="text-2xl font-semibold tracking-tight">${t}</h1>${sub?`<p class="mt-1 text-soft">${sub}</p>`:''}`;
const sec=(t,body)=>`<section class="mt-10"><h2 class="mb-1 text-sm text-soft">${t}</h2>${body}</section>`;
const list=rows=>`<ul class="divide-y divide-line">${rows.join('')}</ul>`;
const wide=rows=>`<ul class="grid gap-2 lg:grid-cols-2 xl:grid-cols-3">${rows.join('')}</ul>`;
const col=(t,n,body,tone='')=>`<section class="${panel}"><h2 class="mb-3 flex min-h-8 items-center gap-2.5 px-1 font-semibold tracking-tight">${tone?dot(tone):''}${t}<span class="ml-auto text-sm font-normal text-soft tabular-nums">${n||''}</span></h2>${body}</section>`;
const small=r=>`<li class="flex justify-between gap-4 py-2 text-sm"><span>${r[0]}</span><span class="text-soft">${r[1]}</span></li>`;
const none=t=>`<p class="px-1 py-2 text-sm text-soft">${t}</p>`;
const dot=c=>`<span class="size-2 flex-none rounded-full ${c}"></span>`;
const colour={Stuck:'bg-red-500',Building:'bg-blue-500',Checking:'bg-violet-500',Queued:'bg-neutral-400',Merged:'bg-emerald-500',Live:'bg-emerald-500',ask:'bg-amber-500',Ready:'bg-amber-500',Planned:'bg-neutral-400'};
const tones={New:'bg-emerald-500',Improved:'bg-blue-500',Fixed:'bg-amber-500','Also in it':'bg-neutral-400','Taken back':'bg-neutral-400'};
const word={ask:'Needs your yes',Ready:'Ready for release'};
const face='rounded-xl border border-line bg-card transition-colors hover:border-soft';
const card='relative flex items-center justify-between gap-4 px-4 py-3.5 '+face;
const cards=rows=>`<ul class="space-y-2">${rows.join('')}</ul>`;
const panel='min-w-0 rounded-2xl bg-panel p-3 sm:p-4';
const row=(attr,title,sub,right='')=>`<li class="${card}"><button ${attr} class="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-blue-500"><span class="block">${title}</span><span class="mt-0.5 block text-sm text-soft">${sub}</span></button>${right.startsWith('<button')?`<span class="relative z-10 flex flex-none">${right}</span>`:right}</li>`;
const link=(href,title,sub,right='')=>`<li><a href="#${href}" data-link="${href}" class="-mx-3 flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 py-3.5 hover:bg-hover"><span><span class="block">${title}</span>${sub?`<span class="mt-0.5 block text-sm text-soft">${sub}</span>`:''}</span><span class="flex flex-none items-center gap-2 text-sm text-soft">${right}<span aria-hidden="true">›</span></span></a></li>`;
const status=s=>`<span class="flex flex-none items-center gap-2 text-sm text-soft">${dot(colour[s])}${word[s]||s}</span>`;
const back=(href,t)=>`<a href="#${href}" class="${quiet} mb-3 ${href==='controls'?'lg:hidden':''}"><span aria-hidden="true" class="mr-1">‹</span>${t}</a>`;

const needs=()=>[...of('Stuck'),...of('ask')];
const glow={'bg-amber-500':'hover:border-amber-500','bg-blue-500':'hover:border-blue-500','bg-violet-500':'hover:border-violet-500','bg-emerald-500':'hover:border-emerald-500'};
const tile=(t,tone,says,side='')=>`<li class="relative flex items-start justify-between gap-2 rounded-xl border border-line bg-card px-4 py-3 transition-colors ${glow[tone]||'hover:border-soft'}"><button ${t.why?'data-ask':'data-open'}="${t.id}" class="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-blue-500"><span class="block text-xs text-soft">${t.id}</span><span class="mt-0.5 block font-medium">${t.t}</span><span class="mt-2 flex items-center gap-2 text-sm text-soft">${dot(tone)}${says}</span></button>${side}</li>`;
const open2=t=>paused.has(t.id)?'Go on':'Pause';

const meter=(t,v,p)=>`<li class="py-4"><div class="flex justify-between gap-4"><span>${t}</span><span class="text-sm text-soft">${v}</span></div><div class="mt-2.5 h-1 rounded-full bg-line"><div class="h-1 rounded-full bg-ink" style="width:${p}%"></div></div></li>`;
const pair=r=>`<li class="flex justify-between gap-4 py-3.5"><span>${r[0]}</span><span class="flex items-center gap-2 text-soft">${r[1]}</span></li>`;
const tabs=(items,on)=>`<div class="${items.length>4?'grid grid-cols-4 gap-x-2 sm:flex sm:gap-4':'flex gap-5'} border-b border-line text-sm">${items.map(x=>`<${x[2]?`a href="#${x[2]}"`:`button data-tab="${x[0]}"`} ${x[0]===on?'aria-current="true"':''} class="-mb-px flex min-h-11 items-center ${items.length>4?'max-sm:min-h-10 max-sm:justify-self-start whitespace-nowrap text-xs min-[380px]:text-[13px] sm:text-sm ':''}border-b-2 ${x[0]===on?'border-ink':'border-transparent text-soft hover:text-ink'}">${x[1]}</${x[2]?'a':'button'}>`).join('')}</div>`;

const pages={
home(){
 const mine=t=>!only||t.app===only,some=n=>of(n).filter(mine),need=needs(),q=of('Queued'),line=[...needs().filter(mine),...some('Queued')],done=[...some('Merged'),...some('Live')].slice(0,5),c=(n,t,k,rows,no)=>col(n,rows.length,rows.length?cards(rows):none(no),k);
 return `<h1 tabindex="-1" class="sr-only">Home</h1>${need.length?`<aside aria-label="Needs you" class="mb-5 flex flex-wrap gap-x-6 rounded-xl border border-amber-500/40 bg-amber-500/8 px-4 py-1.5"><h2 class="flex min-h-11 items-center gap-2.5 font-semibold">${dot('bg-amber-500')}Needs you</h2><ul class="min-w-0 flex-[1_1_17rem] divide-y divide-amber-500/20">${need.map(t=>`<li class="flex min-h-11 items-center justify-between gap-4 py-1"><span class="min-w-0">${t.t}<span class="ml-2.5 text-sm text-soft">${t.id} · ${t.s==='Stuck'?'Stuck':"Claude's idea"}</span></span><button data-ask="${t.id}" class="${plain} w-20 flex-none px-0">Decide</button></li>`).join('')}</ul></aside>`:''}<div id="only" role="group" aria-label="Project" class="-ml-3 mb-4 flex flex-wrap gap-1 sm:ml-0">${pick()}</div><div class="grid gap-3 md:grid-cols-2 lg:grid-cols-4">${c('Queue','','bg-neutral-400',line.map(t=>t.why?tile(t,'bg-amber-500','Waits for you'):tile(t,'bg-neutral-400',t.needs&&tk(t.needs)?.s==='Queued'?'Waits for '+t.needs:t===q[0]?'Next':'Waits for its turn',canUp(q.indexOf(t),q)?`<button data-up="${t.id}" aria-label="Move ${t.id} up" class="relative z-10 -mr-2 size-11 flex-none rounded-lg text-soft hover:bg-hover hover:text-ink sm:size-9">↑</button>`:'')),'Nothing waits.')}${c('Building','','bg-blue-500',some('Building').map(t=>tile(t,'bg-blue-500',paused.has(t.id)?'Paused':t.who[0][2])),'Nothing is being built.')}${c('Checking','','bg-violet-500',some('Checking').map(t=>tile(t,'bg-violet-500',paused.has(t.id)?'Paused':t.who[0][2])),'Nothing is being checked.')}${c('Merged','','bg-emerald-500',done.map(t=>tile(t,'bg-emerald-500',t.s==='Live'?'Live':'Waits for the release')),'Nothing yet.')}</div>`},
tickets(){return h1('Finished tickets')+`<div class="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3"><label class="sr-only" for="find">Search tickets</label><input id="find" type="search" placeholder="Search" class="h-11 w-full rounded-lg border border-line bg-page px-3 text-base sm:max-w-sm"><div id="only" role="group" aria-label="Project" class="flex flex-wrap gap-1">${pick()}</div></div><div id="found" class="mt-3">${found('')}</div>`},
releases(){return h1('Releases')+`<div class="mt-5 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">${apps.map(a=>{const w=waiting.has(a.id),groups=['New','Improved','Fixed','Also in it','Taken back'].map(k=>[k,a.news.filter(n=>n[1]===k)]).filter(g=>g[1].length);return `<section class="min-w-0 rounded-2xl border border-line bg-card p-5"><div class="flex items-start justify-between gap-4"><div><h2 class="text-lg font-semibold tracking-tight">${a.name}</h2><p class="mt-0.5 flex items-center gap-2 text-sm text-soft">${dot('bg-emerald-500')}${a.version} is live</p></div>${w?`<button data-cancel="${a.id}" class="${plain}">Cancel</button>`:a.news.length?`<button data-release="${a.id}" class="${solid}">Release</button>`:''}</div>
${w?'<p class="mt-4 text-sm text-soft">Waits for "Export my cards", then goes live by itself.</p>':''}${groups.length?groups.map(g=>`<h3 class="mt-5 flex items-center gap-2 text-sm font-medium">${dot(tones[g[0]])}${g[0]}</h3><ul class="mt-1.5 space-y-1.5 pl-4">${g[1].map(n=>`<li>${n[0]}</li>`).join('')}</ul>`).join(''):'<p class="mt-5 text-soft">Everything is live.</p>'}
<h3 class="mt-6 border-t border-line pt-4 text-sm text-soft">Versions</h3><ul class="divide-y divide-line">${a.past.map((p,i)=>`<li class="flex items-center justify-between gap-4 py-3"><span class="min-w-0"><span class="font-medium tabular-nums">${p[0]}</span><span class="ml-2 text-sm text-soft">${p[1]}</span><span class="mt-0.5 block text-sm text-soft">${p[2]}</span></span>${i===1?`<button data-goback="${a.id}" class="${plain} flex-none">Go back</button>`:i?'':`<span class="flex flex-none items-center gap-2 text-sm">${dot('bg-emerald-500')}Live</span>`}</li>`).join('')}</ul></section>`}).join('')}</div>`},
projects(){return `<div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">${h1('Projects')}${period()}</div><div class="mt-5 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">${apps.map(a=>`<section class="relative min-w-0 p-5 ${face}"><div class="flex items-start justify-between gap-4"><div><h2 class="text-lg font-semibold tracking-tight"><a href="#${a.id}" class="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-blue-500">${a.name}</a></h2><p class="mt-0.5 text-sm text-soft">${tickets.filter(t=>t.app===a.id&&/ing$/.test(t.s)).length||'Nothing'} being built</p></div><span class="flex items-center gap-2 text-sm text-soft">${dot(a.errors?'bg-red-500':'bg-emerald-500')}${a.errors?a.errors+' error':'Fine'}</span></div><ul class="mt-3 border-t border-line pt-2">${[['Live version',a.version],['New since then',a.news.length||'Nothing'],['Features',a.features.length],['Features added',added(a)],['Cost',a.spent[span]]].map(small).join('')}</ul></section>`).join('')}</div>`},
controls(){const line=(t,right,sub='')=>`<li class="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 ${face}"><span>${t}${sub?`<span class="block text-sm text-soft">${sub}</span>`:''}</span><span class="flex items-center gap-1">${right}</span></li>`;
 return h1('Settings')+`<div class="mt-5 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">${col('Work','',cards([...[{id:'all',name:'Everything'},...apps].map(a=>{const off=a.id==='all'?apps.every(x=>paused.has(x.id)):paused.has(a.id);return line(a.name,`<button data-pause="${a.id}" aria-label="${off?'Go on':'Pause'}: ${a.name}" class="${plain}">${off?'Go on':'Pause'}</button>`)}),line('At the same time',`<button data-most="-1" aria-label="Fewer" class="size-11 rounded-lg text-xl hover:bg-hover">−</button><span class="w-6 text-center tabular-nums">${most}</span><button data-most="1" aria-label="More" class="size-11 rounded-lg text-xl hover:bg-hover">+</button>`)]))}${col('Computers','',cards([line('Mac mini',`<span class="flex items-center gap-2 text-sm text-soft">${dot('bg-emerald-500')}Has room</span>`,'Claude · 48 GB free'),line('Windows PC',`<span class="flex items-center gap-2 text-sm text-soft">${dot('bg-amber-500')}Full</span>`,'ChatGPT · 210 GB free')]))}${col('Who may build','',cards(apps.map(a=>line(a.name,['Claude','ChatGPT'].map(n=>choice('data-ai',a.id+'/'+n,n,ais[a.id].includes(n))).join('')))))}</div>`}
};
const num=n=>Math.round(n).toLocaleString('en'),secs=n=>n.toFixed(2)+' s';
const noise=(i,k)=>{const x=Math.sin(i*12.9898+k*78.233)*43758.5453;return x-Math.floor(x)};
const DAYS=91,past=[...Array(DAYS)].map((_,i)=>new Date(2027,0,1-(DAYS-1-i),12)),day=d=>d.toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const sizes={budget:[420,.31,14],words:[960,.38,38]};
const daily=(a,kind)=>{const[r,t,g]=sizes[a.id];return past.map((_,i)=>{const grow=.45+.55*i/DAYS,n=noise(i,a.id.length);return kind==='requests'?Math.round(r*grow*(.65+.7*n)):kind==='pages'?Math.round(g*grow*(.5+n)):kind==='errors'?(i===DAYS-1?a.errors:noise(i,7+a.id.length)>.86?1+Math.floor(3*noise(i,3)):0):t*(.85+.3*noise(i,5))})};
const sum=v=>v.reduce((x,y)=>x+y,0),mean=v=>sum(v)/v.length;
function series(a,kind){const all=daily(a,kind),join=kind==='time'?mean:sum;if(span<2){const n=[7,30][span];return all.slice(-n).map((v,i)=>[day(past[DAYS-n+i]),v])}
 return[...Array(DAYS/7)].map((_,i)=>['Week of '+day(past[i*7]),join(all.slice(i*7,i*7+7))])}
const kinds=[['requests','Requests',num],['errors','Errors',num],['time','Answer time',secs],['pages','Pages opened',num]];
function chart(a,[kind,name,show]){
 const pts=series(a,kind),vals=pts.map(p=>p[1]),top=Math.max(...vals,kind==='time'?0:1),total=show(kind==='time'?mean(vals):sum(vals)),N=pts.length,when=kind==='time'?'On average':'In total',colour=kind==='errors'?'bg-red-500':'bg-blue-500',y=v=>v/top*100;
 const marks=kind==='time'?`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" class="absolute inset-0 size-full overflow-visible text-blue-500"><path d="M${vals.map((v,i)=>`${(i+.5)/N*100} ${100-y(v)}`).join('L')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`:'';
 return `<figure class="min-w-0" data-chart data-total="${total}" data-when="${when}"><figcaption><span class="block text-sm text-soft">${name}</span><span data-value class="mt-0.5 block text-xl font-semibold tracking-tight">${total}</span><span data-when-is class="block text-sm text-soft">${when}</span></figcaption>
 <div tabindex="0" role="group" aria-label="${name}, ${total}. Use the arrow keys for each ${span<2?'day':'week'}." class="relative mt-3 flex h-24 touch-pan-y border-b border-line lg:h-32">${marks}${pts.map(([d,v])=>`<span data-point data-d="${d}" data-v="${show(v)}" class="group relative flex h-full min-w-0 flex-1 items-end justify-center px-px">${kind==='time'?`<span class="absolute size-2 translate-y-1 rounded-full bg-blue-500 opacity-0 ring-2 ring-page group-data-on:opacity-100" style="bottom:${y(v)}%"></span>`:`<span class="w-full max-w-6 rounded-t-sm ${colour} group-data-on:opacity-60" style="height:${v?Math.max(y(v),3):0}%"></span>`}</span>`).join('')}</div>
 <div class="mt-1.5 flex justify-between text-xs text-soft" aria-hidden="true"><span>${pts[0][0].replace('Week of ','')}</span><span>Today</span></div></figure>`}
const health=a=>sizes[a.id]?`<p class="flex items-center gap-2">${dot(a.errors?'bg-red-500':'bg-emerald-500')}Up, ${a.errors?a.errors+' error':'no errors'} today, answers in ${daily(a,'time')[DAYS-1].toFixed(1)} seconds</p>`:`<p class="text-soft">This project doesn't report its use.</p>`;
const charts=a=>sizes[a.id]?`<div class="mt-6 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4 lg:gap-x-14">${kinds.map(k=>chart(a,k)).join('')}</div>`:'';
function point(el){const f=el.closest('[data-chart]');f.querySelectorAll('[data-on]').forEach(x=>delete x.dataset.on);el.dataset.on='';f.querySelector('[data-value]').textContent=el.dataset.v;f.querySelector('[data-when-is]').textContent=el.dataset.d}
function unpoint(f){f.querySelectorAll('[data-on]').forEach(x=>delete x.dataset.on);f.querySelector('[data-value]').textContent=f.dataset.total;f.querySelector('[data-when-is]').textContent=f.dataset.when}
const views=[['','Overview'],['-features','Features'],['-hive','Hive']];
function project(a,v){
 const mine=tickets.filter(t=>t.app===a.id),now=mine.filter(t=>/ing$/.test(t.s)),done=mine.filter(t=>t.day),rows=ts=>cards(ts.map(t=>row(`data-open="${t.id}"`,t.t,t.id+(t.day?' · '+t.day:' · '+t.time),status(t.s))));
 const body={'':()=>`<div class="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">${health(a)}${period()}</div>${charts(a)}<div class="mt-10 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">${col('Now','',cards([row(`data-rel="${a.id}"`,'Version '+a.version,a.news.length?a.news.length+' new since then':'Nothing new since then',a.news.length&&!waiting.has(a.id)?`<button data-release="${a.id}" class="${solid}">Release</button>`:''),row(`data-err="${a.id}"`,'App',a.up+' up'+[' in 7 days',' in a month',' in all'][span],`<span class="flex items-center gap-2 text-sm text-soft">${dot(a.errors?'bg-red-500':'bg-emerald-500')}${a.errors?'1 error':'Running'}</span>`),`<li class="px-4 py-3.5 ${face}"><div class="flex justify-between gap-4"><span>Features added</span><span>${added(a)}</span></div><div class="mt-2 flex justify-between gap-4"><span>Cost</span><span>${a.spent[span]}</span></div></li>`]))}${col('Being built',now.length,now.length?rows(now):none('Nothing is being built.'))}${col('Finished',done.length,done.length?list(done.map(t=>ended(t,t.id))):none('Nothing yet.'))}</div>`,
 '-features':()=>`<ul class="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">${a.features.map((f,i)=>`<li class="relative p-5 ${face}"><div class="flex items-start justify-between gap-4"><button data-feature="${a.id}/${i}" class="min-w-0 text-left font-semibold tracking-tight after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-blue-500">${f[0]}</button>${status(f[1])}</div><ul class="mt-3 space-y-1.5 text-sm text-soft">${f[3].map(p=>`<li class="flex items-baseline gap-2.5"><span class="size-1 flex-none -translate-y-0.5 rounded-full bg-soft"></span>${p}</li>`).join('')}</ul><p class="mt-4 border-t border-line pt-3 text-sm text-soft">${f[1]==='Building'?`1 of ${f[2]} tickets finished`:f[2]+(f[2]>1?' tickets':' ticket')}</p></li>`).join('')}</ul>`,
 '-hive':()=>`<canvas id="hive" role="img" aria-label="Features of ${a.name} and how they connect. The Features tab lists them." class="mt-2 h-[46vh] w-full lg:h-[calc(100dvh-22rem)] lg:min-h-96 cursor-grab touch-pan-y"></canvas><div class="flex items-center justify-between"><p class="text-sm text-soft">Drag to turn. Press a dot to open it.</p><span class="flex"><button id="zo" aria-label="Zoom out" class="size-11 rounded-lg text-xl hover:bg-hover">−</button><button id="zi" aria-label="Zoom in" class="size-11 rounded-lg text-xl hover:bg-hover">+</button></span></div>`}[v]();
 return back('projects','Projects')+h1(a.name)+`<div class="mt-3">${tabs(views.map(x=>[x[0],x[1],a.id+x[0]]),v)}</div><div class="mt-2">${body}</div>`}
const days=['Today','Yesterday'];
const choice=(attr,id,name,on)=>`<button ${attr}="${id}" aria-pressed="${on}" class="min-h-11 rounded-lg px-3 text-sm sm:min-h-9 ${on?'bg-hover font-medium':'text-soft hover:text-ink'}">${name}</button>`;
const pick=()=>[{id:'',name:'All'},...apps].map(a=>choice('data-only',a.id,a.name,a.id===only)).join('');
const added=a=>[1,2,a.features.filter(f=>f[1]==='Live').length][span];
const period=()=>`<div role="group" aria-label="Time" class="-ml-3 flex gap-1 sm:ml-0">${spans.map((n,i)=>choice('data-span',i,n,i===span)).join('')}</div>`;
const ended=(t,sub)=>row(`data-open="${t.id}"`,t.t,sub,`<span class="flex-none text-sm text-soft">${t.day}</span>`);
const found=q=>{const r=[...of('Live'),...of('Merged')].filter(t=>(!only||t.app===only)&&(t.t+t.id+app(t.app).name).toLowerCase().includes(q.toLowerCase())).sort((a,b)=>days.indexOf(a.day)-days.indexOf(b.day));return r.length?wide(r.map(t=>ended(t,t.id+' · '+app(t.app).name))):'<p class="py-4 text-soft">No ticket matches.</p>'};
function canUp(i,q){return i>0&&!q[i].bug&&!q[i-1].bug}

const nav=[['home','Home'],['tickets','Tickets'],['releases','Releases'],['projects','Projects'],['controls','Settings']];
const parent={};
let stop=()=>{};
function draw(focus){
 stop();stop=()=>{};
 const key=location.hash.slice(1)||'home', m=key.match(/^([a-z]+)(-hive|-features)?$/), a=m&&app(m[1]), page=a?'project':pages[key]?key:'home';
 $('#main').innerHTML=a?project(a,m[2]||''):pages[page]();
 const on=a?'projects':parent[page]||page;
 $('#nav').innerHTML=nav.map(n=>`<a href="#${n[0]}" ${n[0]===on?'aria-current="page"':''} class="flex min-h-14 items-center px-1 min-[380px]:px-2 sm:min-h-11 sm:px-0 ${n[0]===on?'font-medium':'text-soft hover:text-ink'}">${n[1]}${n[0]==='releases'&&apps.some(a=>a.news.length)?`<span class="ml-1.5 size-1.5 rounded-full bg-emerald-500"></span><span class="sr-only">, something is ready</span>`:''}${n[0]==='home'&&needs().length?`<span class="max-sm:-mr-1 ml-1 rounded-full bg-amber-500/20 px-1.5 text-xs font-semibold tabular-nums">${needs().length}<span class="sr-only"> need you</span></span>`:''}</a>`).join('');
 if($('#hive'))stop=hive($('#hive'),a);
 if(focus){scrollTo(0,0);[...document.querySelectorAll('h1')].find(h=>h.offsetParent).focus({preventScroll:true})}}
const dlg=$('#dlg');
function show(title,body,fixed='',from=''){dlg.innerHTML=`<div class="flex min-h-0 flex-col ${fixed?'h-[calc(88dvh-3rem)] sm:h-[min(34rem,80dvh)] lg:h-[min(46rem,80dvh)]':''}"><div class="flex flex-none items-start justify-between gap-4"><div>${from?`<button data-from-run class="${quiet} -mt-2">‹ ${from}</button>`:''}<h2 id="dlgt" class="text-xl font-semibold tracking-tight">${title}</h2></div><button data-close aria-label="Close" class="-mt-2 -mr-2 size-11 flex-none rounded-lg text-xl text-soft hover:bg-hover">×</button></div>${fixed}<div id="pane" class="${fixed?'-mx-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3':''}">${body}</div></div>`;if(!dlg.open)dlg.showModal()}
let timer;
function toast(t,undo){clearTimeout(timer);$('#toast').innerHTML=`<div class="pointer-events-auto flex min-h-11 items-center gap-4 rounded-lg bg-ink px-4 text-sm text-page"><span>${t}</span>${undo?'<button id="undo" class="min-h-11 font-medium underline">Undo</button>':''}</div>`;if(undo)$('#undo').onclick=()=>{undo();$('#toast').innerHTML='';draw()};timer=setTimeout(()=>$('#toast').innerHTML='',6000)}
const facts=rows=>`<dl class="mt-6 space-y-4">${rows.map(r=>`<div><dt class="text-sm text-soft">${r[0]}</dt><dd class="mt-0.5">${r[1]}</dd></div>`).join('')}</dl>`;
const foot=b=>`<div class="mt-8 flex flex-wrap gap-2">${b}</div>`;
let at='now',openKey='';
const tries=t=>t.tries||(t.s==='Queued'?[]:[['Built it',t.time]]);
const back2=t=>tries(t).filter(x=>x[2]).length;
const costs=t=>{if(t.costs)return t.costs;const m=parseInt(t.time),c=+t.cost.slice(1),b=Math.round(m*.7),d=Math.round(c*75)/100;return [['Building',b+' min','$'+d.toFixed(2)],['Checking',m-b+' min','$'+(c-d).toFixed(2)]]};
const made={files:[['payments/edit.ts','Changed'],['payments/save.ts','Changed'],['payments/edit.test.ts','New'],['pages/payment.ts','Changed']],commands:[['npm test','3 times'],['npm run build','2 times'],['git commit','Once']]};
const logs=t=>t.s==='Queued'?[['18:02','Ticket written']]:[['18:02','Ticket written'],['18:10','Builder started'],...(t.s==='Building'?[]:[['18:41','Builder finished'],['18:43','Tests passed'],['18:44','Judge started']]),...(['Merged','Live'].includes(t.s)?[['18:53','Judge said yes'],['18:58','Merged']]:[])];
function ticket(t,tab='now'){
 at=tab;openKey=t.id;const i=steps.indexOf(t.s),q=t.s==='Queued',done=i>=3;
 const head=`<div class="flex-none"><p class="mt-1 text-sm text-soft">${t.id} · ${app(t.app).name}</p>${done?'':`<div class="mt-4 flex gap-2"><button data-hold="${t.id}" class="${plain}">${open2(t)}</button><button data-no="${t.id}" class="${plain}">Drop it</button></div>`}
 <div class="mt-5 grid grid-cols-5 gap-1.5">${steps.map((s,n)=>`<div><div class="h-1 rounded-full ${n<=i?'bg-ink':'bg-line'}"></div><span class="mt-2 block text-xs ${n===i?'font-medium':'text-soft'}">${s}</span></div>`).join('')}</div>
 <div class="mt-4">${tabs([['now','Summary'],['story','History'],['check','Checks'],['agents','Agents'],['files','Files'],['commands','Commands'],['steps','Steps'],['cost','Time & cost']],tab)}</div></div>`;
 const checks=t.check||[['It does what was asked',done],['It works on a phone',done]];
 const lines=(rows,always)=>q&&!always?'<p class="mt-5 text-soft">Nothing yet.</p>':`<div class="mt-2">${list(rows.map(r=>`<li class="flex justify-between gap-4 py-3"><span class="min-w-0 break-words">${r[0]}</span><span class="flex-none text-sm text-soft">${r[1]}</span></li>`))}</div>`;
 const step=(c,title,sub)=>`<li class="flex items-baseline gap-3">${dot(c+' relative -top-px')}<span>${title}<span class="block text-sm text-soft">${sub}</span></span></li>`;
 show(t.t,{now:()=>`${facts([['What it does',t.sum||t.t+'.'],['Right now',t.who?t.who[0][2]+'.':q?(t.needs?`Waits for "${tk(t.needs).t}".`:'Waits for a free agent.'):t.s==='Live'?'Finished and live.':'Finished. It goes live with the next release.'],...(back2(t)?[['Sent back',`${back2(t)===1?'Once':back2(t)+' times'}. ${tries(t).filter(x=>x[2]).pop()[2]}`]]:[])])}${done?foot(`<button data-say="This opens the finished screen in the real app" class="${solid}">Preview</button>`):''}`,
 story:()=>q?'<p class="mt-5 text-soft">Nobody has started yet.</p>':`<ol class="mt-5 space-y-4">${tries(t).map((x,n)=>step(x[2]||done||t.s==='Checking'?'bg-neutral-400':'bg-blue-500',x[0],`Try ${n+1} · ${x[1]}`)+(x[2]?step('bg-red-500','Sent back: '+x[2],'The judge tried it'):'')).join('')}${t.s==='Checking'?step('bg-violet-500','The judge is trying it','Now'):done?step('bg-emerald-500','Passed and merged',t.day):''}</ol>`,
 check:()=>`<ul class="mt-2 divide-y divide-line">${checks.map(c=>`<li class="flex justify-between gap-4 py-3"><span>${c[0]}</span><span class="flex flex-none items-center gap-2 text-sm text-soft">${dot(c[1]?'bg-emerald-500':'bg-neutral-400')}${c[1]?'Passed':'Not yet'}</span></li>`).join('')}</ul>`,
 agents:()=>lines((t.who||[['Builder','Sonnet, medium effort','Finished'],['Judge','Opus, medium effort','Said yes']]).map(w=>[`${w[0]}<span class="block text-sm text-soft">${w[2]}</span>`,w[1].split(',')[0]])),
 cost:()=>q?lines([]):`<p class="mt-5"><span class="text-xl font-semibold tracking-tight">${t.cost}</span> <span class="text-soft">in ${t.time}</span></p>${lines(costs(t).map(c=>[c[0],`<span class="inline-block w-16 text-right">${c[1]}</span><span class="inline-block w-16 text-right text-ink">${c[2]}</span>`]))}<p class="mt-3 text-sm text-soft">List prices. Your plans cover them.</p>`,
 files:()=>lines(made.files),commands:()=>lines(made.commands),steps:()=>lines(logs(t).map(l=>[l[1],l[0]]),true)}[tab](),head)}
function ask(id){const r=tk(id);show(r.t,`${facts([['What happens',r.why],['Suggested fix',r.fix],[r.s==='Stuck'?'If you drop it':'If you say no',r.no]])}${foot(`<button data-yes="${id}" class="${solid}">${r.s==='Stuck'?'Try again':'Yes'}</button><button data-no="${id}" class="${plain}">${r.s==='Stuck'?'Drop it':'No'}</button>`)}`)}
const save=()=>{const s=JSON.stringify(tickets);return()=>{tickets=JSON.parse(s)}};

document.addEventListener('click',e=>{
 if(e.target===dlg)return dlg.close();
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('close' in d)dlg.close();
 if(d.open)ticket(tk(d.open));
 if(d.ask)ask(d.ask);
 if(d.yes){const u=save(),t=tk(d.yes);tickets=tickets.filter(x=>x!==t);t.s='Queued';delete t.why;tickets.push(t);dlg.close();draw();toast('Added to the queue',u)}
 if(d.no){const u=save();tickets=tickets.filter(t=>t.id!==d.no);dlg.close();draw();toast('Dropped',u)}
 if(d.hold){paused.has(d.hold)?paused.delete(d.hold):paused.add(d.hold);draw();ticket(tk(d.hold),at)}
 if(d.most){most=Math.max(1,Math.min(12,most+ +d.most));draw();$(`[data-most="${d.most}"]`).focus()}
 if(d.ai){const[k,n]=d.ai.split('/');ais[k]=ais[k].includes(n)?ais[k].filter(x=>x!==n):[...ais[k],n];draw();$(`[data-ai="${d.ai}"]`).focus()}
 if(d.say)toast(d.say);
 if(d.only!==undefined){only=d.only;if($('#found')){$('#only').innerHTML=pick();$('#found').innerHTML=found($('#find').value)}else draw();$(`[data-only="${only}"]`).focus()}
 if(d.span){span=+d.span;draw();$(`[data-span="${span}"]`).focus()}
 if(d.up){const q=of('Queued'),i=q.findIndex(t=>t.id===d.up),t=q[i];if(t.needs&&i>q.findIndex(x=>x.id===t.needs)&&q[i-1].id===t.needs||t.needs&&d.both===undefined&&q.findIndex(x=>x.id===t.needs)>=0&&q.findIndex(x=>x.id===t.needs)<i){const n=tk(t.needs);return show('Move both up?',`<p class="mt-4">"${t.t}" needs "${n.t}" first, so they move together.</p>${foot(`<button data-both="${t.id}" class="${solid}">Move both up</button><button data-close class="${plain}">Cancel</button>`)}`)}
  const u=save();[q[i-1],q[i]]=[q[i],q[i-1]];order(q);draw();toast('Moved up',u)}
 if(d.both){const u=save(),t=tk(d.both),n=tk(t.needs),q=of('Queued').filter(x=>x!==t&&x!==n),at=q.filter(x=>x.bug).length;q.splice(at,0,n,t);order(q);dlg.close();draw();toast('Moved both up',u)}
 if(d.release){const a=app(d.release);show(`Release ${a.name} ${a.next}?`,`<ul class="mt-4 space-y-2">${a.news.map(n=>`<li>${n[0]}</li>`).join('')}</ul>${a.id==='words'?'<p class="mt-4 text-sm text-soft">"Export my cards" is half finished, so the release waits for it and then goes live by itself.</p>':''}<div role="group" aria-label="Size" class="mt-6 flex flex-wrap gap-2">${sizesOf(a).map(([n,v],i)=>`<button data-size="${v}" data-app="${a.id}" aria-pressed="${!i}" class="${plain} aria-pressed:border-ink aria-pressed:bg-hover">${n}<span class="ml-2 text-soft tabular-nums">${v}</span></button>`).join('')}</div>${foot(`<button data-go="${a.id}" data-version="${a.next}" class="${solid}">Release</button><button data-close class="${plain}">Cancel</button>`)}`)}
 if(d.go){const a=app(d.go);a.next=d.version;dlg.close();if(a.id==='words'){waiting.add(a.id);draw();toast('The release waits')}else{a.past.unshift([a.next,'Today',a.news.map(n=>n[0]).join(', ')]);a.version=a.next;a.news=[];draw();toast(a.name+' '+a.version+' is live')}}
 if(d.cancel){waiting.delete(d.cancel);draw();toast('Release cancelled')}
 if(d.rel)location.hash='releases';
 if(d.size){dlg.querySelectorAll('[data-size]').forEach(x=>x.setAttribute('aria-pressed',x===b));$('#dlgt').textContent=`Release ${app(d.app).name} ${d.size}?`;$('[data-go]').dataset.version=d.size}
 if(d.tab!==undefined){ticket(tk(openKey),d.tab);dlg.querySelector(`[data-tab="${d.tab}"]`).focus()}
 if(d.err){const a=app(d.err);show(a.errors?'1 error':'No errors',a.errors?`${facts([['What happens','Some cards play no sound.'],['Since','Today, 14:20'],['What is done about it','A ticket waits in the queue.']])}`:`<p class="mt-4">${a.name} is running.</p>`)}
 if(d.goback){const a=app(d.goback),v=a.past[1][0];show(`Go back to ${v}?`,`<p class="mt-4">${a.name} ${a.version} is taken offline and ${v} runs again. The changes return to the list for the next release.</p>${foot(`<button data-dogoback="${a.id}" class="${solid}">Go back</button><button data-close class="${plain}">Cancel</button>`)}`)}
 if(d.dogoback){const a=app(d.dogoback),p=a.past.shift();a.next=p[0];a.news.push([p[2],'Taken back']);a.version=a.past[0][0];dlg.close();draw();toast(`${a.name} ${a.version} is live again`)}
 if(d.pause){const all=d.pause==='all',off=all?apps.every(x=>paused.has(x.id)):paused.has(d.pause);for(const a of all?apps:[app(d.pause)])off?paused.delete(a.id):paused.add(a.id);draw();toast(off?'Building again':'Paused. Agents finish their step first.');$(`[data-pause=${d.pause}]`).focus()}
 if(d.feature)feature(...d.feature.split('/'))
});
const sizesOf=a=>{const[x,y,z]=a.version.split('.').map(Number);return[['Normal',`${x}.${y+1}.0`],['Small fix',`${x}.${y}.${z+1}`],['Big one',`${x+1}.0.0`]]};
const order=q=>{tickets=[...tickets.filter(t=>t.s!=='Queued'),...q]};
function feature(id,i){const f=app(id).features[i];show(f[0],`<p class="mt-3">${status(f[1])}</p>${facts([['Tickets',f[1]==='Building'?`1 of ${f[2]} finished`:f[2]],['What it has',f[3].join(', ')],['Connected to',links(app(id)).filter(l=>l.includes(+i)).map(l=>app(id).features[l[0]==i?l[1]:l[0]][0]).join(', ')]])}`)}
function links(a){return a.features.flatMap((f,i)=>i?[[0,i]]:[]).concat([[1,2],[2,3],[3,4]])}
document.addEventListener('pointerover',e=>{const p=e.target.closest('[data-point]');if(p)point(p)});
document.addEventListener('pointerdown',e=>{const p=e.target.closest('[data-point]');if(p)point(p)});
document.addEventListener('pointerout',e=>{const f=e.target.closest('[data-chart]');if(f&&e.pointerType==='mouse'&&!f.contains(e.relatedTarget))unpoint(f)});
document.addEventListener('focusout',e=>{const f=e.target.closest('[data-chart]');if(f)unpoint(f)});
document.addEventListener('keydown',e=>{const f=e.target.closest('[data-chart]');if(!f||!/^Arrow(Left|Right)$/.test(e.key))return;e.preventDefault();const ps=[...f.querySelectorAll('[data-point]')],i=ps.findIndex(x=>'on'in x.dataset);point(ps[i<0?ps.length-1:Math.max(0,Math.min(ps.length-1,i+(e.key==='ArrowRight'?1:-1)))])});
document.addEventListener('input',e=>{if(e.target.id==='find')$('#found').innerHTML=found(e.target.value)});
addEventListener('hashchange',()=>{if(dlg.open)dlg.close();draw(true)});

function hive(c,a){
 const x=c.getContext('2d'),L=links(a),N=a.features.length,hex={Live:'#10b981',Ready:'#f59e0b',Building:'#3b82f6',Planned:'#a3a3a3'};
 const P=a.features.map((f,i)=>{if(!i)return[0,0,0];const k=i-.5,y=1-2*k/(N-1),r=Math.sqrt(1-y*y),t=i*2.4;return[Math.cos(t)*r,y*.85,Math.sin(t)*r]});
 let ry=.5,rx=.25,zoom=1,drag=null,moved=0,raf,S=[];const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
 function paint(){const w=c.clientWidth,h=c.clientHeight,d=devicePixelRatio;if(c.width!==Math.round(w*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
  x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);const R=Math.min(w*.32,h*.36)*zoom,ink=getComputedStyle(c).color;
  S=P.map(p=>{const X=p[0]*Math.cos(ry)+p[2]*Math.sin(ry),z=p[2]*Math.cos(ry)-p[0]*Math.sin(ry),Y=p[1]*Math.cos(rx)-z*Math.sin(rx),Z=z*Math.cos(rx)+p[1]*Math.sin(rx),k=3/(3-Z);return[w/2+X*R*k,h/2+Y*R*k,k,Z]});
  x.strokeStyle=ink;x.globalAlpha=.18;for(const[i,j]of L){x.beginPath();x.moveTo(S[i][0],S[i][1]);x.lineTo(S[j][0],S[j][1]);x.stroke()}
  x.font='14px ui-sans-serif,system-ui,sans-serif';x.textAlign='center';
  for(const i of S.map((_,i)=>i).sort((m,n)=>S[m][3]-S[n][3])){const s=S[i],r=(i?6:9)*s[2];x.globalAlpha=1;x.fillStyle=hex[a.features[i][1]];x.beginPath();x.arc(s[0],s[1],r,0,7);x.fill();x.globalAlpha=s[3]<-.3?.45:1;x.fillStyle=ink;const t=a.features[i][0],m=x.measureText(t).width/2;x.fillText(t,Math.max(m,Math.min(w-m,s[0])),s[1]+r+18)}}
 function loop(){if(!drag&&!dlg.open)ry+=.002;paint();raf=requestAnimationFrame(loop)}
 c.onpointerdown=e=>{drag=[e.clientX,e.clientY];moved=0;c.setPointerCapture(e.pointerId)};
 c.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];moved+=Math.abs(dx)+Math.abs(dy);ry+=dx*.008;rx=Math.max(-1,Math.min(1,rx+dy*.006));drag=[e.clientX,e.clientY];if(still)paint()};
 c.onpointercancel=()=>drag=null;
 c.onpointerup=e=>{drag=null;if(moved>6)return;const b=c.getBoundingClientRect(),i=S.findIndex(s=>Math.hypot(s[0]-e.clientX+b.left,s[1]-e.clientY+b.top)<26);if(i>=0)feature(a.id,i)};
 const z=f=>{zoom=Math.max(.6,Math.min(2,zoom*f));if(still)paint()};$('#zi').onclick=()=>z(1.2);$('#zo').onclick=()=>z(1/1.2);
 still?paint():loop();return()=>cancelAnimationFrame(raf)}
draw();
}
