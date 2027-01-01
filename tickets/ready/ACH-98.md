# Mission control is easier to read and find your way in

## Brief
The owner finds the pages hard to read: pressing a plus drops everything down and pushes the rest away, the opened ticket is full of technical text, rows carry too much, and the page about the machine is not understood. The look stays as it is.

## Goal
The owner opens a ticket and understands in a few seconds what it gives them, where it stands and why it came back.

## Done-check (must be able to pass or fail)
1. An open ticket has the tabs Summary, History, Checks, Agents, Files, Commands, Steps and Time & cost, all visible at once, in two rows on a phone. Changing the tab moves nothing else, and no page or pop-up has a plus that drops text down.
2. Summary says in plain sentences what the ticket does, what happens right now and, if it came back, how often and why. History has one line per try, and one for each time it came back with the reason. Agents names who worked on it, with the model. Time & cost has the total on top and one line per step with its time and its cost. Logs stay reachable from Steps. While an agent waits for its helper, the ticket and Home show what the helper does, however long it takes.
3. Home ends with the queue: every waiting ticket in the order it will be built, with its reason to wait and, where the server can do it, Move up. The Queue page goes, and its place in the menu is taken by Tickets, a page with the finished tickets only, newest first, with the search. What waits for the owner, is being built or is queued stands on Home alone. The old queue address leads to Home. Every row that stands for a ticket shows its number, one short second line and its status. Hover, focus and press cover the whole row, status included.
4. Settings is a short list, each entry with one value and a page of its own. The machine's page says in one sentence whether there is room and shows memory, processor and disk as three bars. The list of tight and critical times is gone.
5. From about 1024 px on, a page uses the width of the screen, up to about 1760 px, with its parts side by side: Home has Needs you, Building now and Queue as columns, lists run in columns, Settings has its list on the left and the chosen page on the right, and an open ticket gets a bigger window. A phone stays one column. All of this holds on a phone, a tablet and a computer, in light and dark, without sideways scrolling.

## Proof wanted
- For each line a test that fails without the change, or a picture.
- Before and after pictures of Home, an open ticket, Settings and the machine's page, on a phone and a computer.

## Known
- Each agent run already carries its time and its cost at list prices. A step that ordinary code does costs nothing.
- The rows are made by `row()` in `mission-control/public/page.js`; the status stands outside the part that lights up. The drop-downs come from `fold()`, the list of tight times from `macDetails()`.
- The summary comes from the ticket's "In one sentence" and "Goal", the reason from the judge's verdict. Shorten by code, do not start an agent for it. Without a plain sentence, show the first one of the reason.
- The design the owner was shown is in full at the end of this ticket. Its data is made up. It decides how things look; where it shows something the server does not know, leave that out.
- The owner saw "This agent's own record was not found on this machine" at a ticket that was busy. `liveSession` in `mission-control/lib/transcript.mjs` looks only at the agent's own file and gives up after ten quiet minutes, while its helper still writes in the folder `subagents` beside it. Count the newest of both. One test: a main agent that has been quiet for 20 minutes with a helper that just wrote.
- The Releases page in the design belongs to the ticket "You release each project with one button". Leave it out of the menu here.

Depends on: none

Preview: /#/overview

Short name: Easier pages

In one sentence: You open a ticket and see in plain words what it does, where it stands and why it came back.

Change: improved

Effort: medium

## Constraints
- This repository is public: no key, private detail or real project data in the code, a ticket or a picture.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`.
- Commit locally on the branch the orchestrator checked out. Do not push.

## The picked design

### Styles, the source for Tailwind

````css
@import "tailwindcss" source("./src");
@theme inline{
--color-page:light-dark(var(--color-white),var(--color-neutral-950));
--color-ink:light-dark(var(--color-neutral-900),var(--color-neutral-100));
--color-soft:light-dark(var(--color-neutral-500),var(--color-neutral-400));
--color-line:light-dark(var(--color-neutral-200),var(--color-neutral-800));
--color-hover:light-dark(var(--color-neutral-100),var(--color-neutral-900));
}
@theme static{--color-white:#fff;--color-neutral-50:oklch(98.5% 0 0);--color-neutral-950:oklch(14.5% 0 0)}
@layer base{
:root{color-scheme:light dark}
:root[data-theme=light]{color-scheme:light}
:root[data-theme=dark]{color-scheme:dark}
body{overflow-x:clip}
button,summary{cursor:pointer}
button:disabled{cursor:default}
:focus-visible{outline:2px solid var(--color-blue-500);outline-offset:2px}
h1:focus{outline:none}
dialog::backdrop{background:rgb(0 0 0/.4)}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
}

````

### Page

````html
<header class="mx-auto flex max-w-[110rem] items-center justify-between px-5 lg:px-12 pt-[max(1.5rem,env(safe-area-inset-top))] sm:pt-8">
<a href="#home" aria-label="Achentic, home" class="flex min-h-11 items-center gap-2 font-semibold"><svg viewBox="0 20 240 200" class="h-5 w-6" aria-hidden="true"><path fill="light-dark(#b8862d,#d9b15f)" d="M42.8 210L9.2 126L53.2 126L64.8 155L114.8 30L158.8 30L86.8 210Z"/><path fill="currentColor" d="M164.8 45L230.8 210L186.8 210L142.8 100Z"/></svg>Achentic</a>
<nav id="nav" aria-label="Pages" class="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-line bg-page pb-[env(safe-area-inset-bottom)] text-sm sm:static sm:gap-6 sm:border-0 sm:pb-0"></nav>
</header>
<main id="main" class="mx-auto max-w-[110rem] px-5 lg:px-12 pt-10 pb-32 sm:pt-12"></main>
<p class="mx-auto max-w-[110rem] px-5 lg:px-12 pb-28 text-sm text-soft sm:pb-10">Design draft. Everything shown is made up.</p>
<dialog id="dlg" aria-labelledby="dlgt" class="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-line bg-page p-6 text-ink sm:m-auto sm:max-w-2xl sm:rounded-2xl sm:p-8 lg:max-w-5xl"></dialog>
<div id="toast" role="status" class="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-5 sm:bottom-8"></div>

````

### Script

````js
{
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const apps=[
{id:'budget',name:'Budget',version:'3.2.0',next:'3.3.0',limit:5,up:'99.9%',errors:0,cost:'$21.40',news:[],past:[['3.2.0','Today','Add a payment by photo'],['3.1.0','12 December','Search in all payments']],features:[['See payments','Live',1],['Search','Live',1],['Add a payment','Live',2],['Spending per month','Building',2],['Sort payments','Planned',1],['Log in','Live',2]]},
{id:'words',name:'Words app',version:'1.4.0',next:'1.5.0',limit:2,up:'99.8%',errors:1,cost:'$12.10',news:[['Save your cards to a file','New'],['Cards open faster','Improved'],['The streak stays after midnight','Fixed']],past:[['1.4.0','20 December','Count the streak'],['1.3.0','8 December','Listen to each card']],features:[['Review cards','Live',1],['Count the streak','Live',2],['Listen to cards','Live',1],['Sort cards by date','Ready',1],['Export my cards','Building',5],['Choose a deck','Planned',1]]},
{id:'achentic',name:'Achentic',version:'5.1.0',next:'5.2.0',limit:1,up:'100%',errors:0,cost:'$6.10',news:[['A page for the queue','New']],past:[['5.1.0','28 December','Limits for each project']],features:[['Queue','Ready',1],['Releases','Live',2],['Alerts','Live',1],['Agent limits','Live',1],['Rules','Planned',2]]}];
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
{id:'BU-29',app:'budget',t:'Add a payment by photo',s:'Live',time:'1 h 20 min',cost:'$9.40',day:'Today'}];
let rule={t:'A button cannot be pressed twice while it is saving',why:'Two tickets made this mistake: "Save a card" and "Add a payment".',fix:'The judge checks for it in every project.',no:'It can happen again.'};
const rules=[['No comments in the code','All projects'],['No copied code','All projects'],['Remove before you add','All projects'],['The database layout may not change','Words app']];
const paused=new Set(), waiting=new Set();
const tk=id=>tickets.find(t=>t.id===id), of=s=>tickets.filter(t=>t.s===s);

const btn='inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium sm:min-h-9 ', solid=btn+'bg-ink text-page hover:opacity-85', plain=btn+'border border-line hover:bg-hover', quiet='-mx-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-soft hover:text-ink sm:min-h-9';
const h1=(t,sub='')=>`<h1 tabindex="-1" class="text-2xl font-semibold tracking-tight">${t}</h1>${sub?`<p class="mt-1 text-soft">${sub}</p>`:''}`;
const sec=(t,body)=>`<section class="mt-10"><h2 class="mb-1 text-sm text-soft">${t}</h2>${body}</section>`;
const list=rows=>`<ul class="divide-y divide-line">${rows.join('')}</ul>`;
const wide=rows=>`<ul class="divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-14 lg:divide-y-0 xl:grid-cols-3 lg:*:border-b lg:*:border-line">${rows.join('')}</ul>`;
const col=(t,n,body)=>`<section class="min-w-0 max-lg:not-first:mt-10"><h2 class="mb-2 flex items-baseline gap-2 text-lg font-semibold tracking-tight">${t}<span class="text-sm font-normal text-soft">${n||''}</span></h2>${body}</section>`;
const small=r=>`<li class="flex justify-between gap-4 py-2 text-sm"><span>${r[0]}</span><span class="text-soft">${r[1]}</span></li>`;
const none=t=>`<p class="py-3 text-soft">${t}</p>`;
const dot=c=>`<span class="size-2 flex-none rounded-full ${c}"></span>`;
const colour={Stuck:'bg-red-500',Building:'bg-blue-500',Checking:'bg-violet-500',Queued:'bg-neutral-400',Merged:'bg-emerald-500',Live:'bg-emerald-500',ask:'bg-amber-500',Ready:'bg-amber-500',Planned:'bg-neutral-400'};
const word={ask:'Needs your yes',Ready:'Ready for release'};
const card='relative -mx-3 flex items-center justify-between gap-4 rounded-lg px-3 py-3.5 hover:bg-hover';
const row=(attr,title,sub,right='')=>`<li class="${card}"><button ${attr} class="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-blue-500"><span class="block">${title}</span><span class="mt-0.5 block text-sm text-soft">${sub}</span></button>${right.startsWith('<button')?`<span class="relative z-10 flex flex-none">${right}</span>`:right}</li>`;
const link=(href,title,sub,right='')=>`<li><a href="#${href}" data-link="${href}" class="-mx-3 flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 py-3.5 hover:bg-hover"><span><span class="block">${title}</span>${sub?`<span class="mt-0.5 block text-sm text-soft">${sub}</span>`:''}</span><span class="flex flex-none items-center gap-2 text-sm text-soft">${right}<span aria-hidden="true">›</span></span></a></li>`;
const status=s=>`<span class="flex flex-none items-center gap-2 text-sm text-soft">${dot(colour[s])}${word[s]||s}</span>`;
const back=(href,t)=>`<a href="#${href}" class="${quiet} mb-3 ${href==='controls'?'lg:hidden':''}"><span aria-hidden="true" class="mr-1">‹</span>${t}</a>`;

const needs=()=>[...[...of('Stuck'),...of('ask')].map(t=>row(`data-ask="${t.id}"`,t.t,t.id+' · '+app(t.app).name+(t.s==='Stuck'?' · Stuck':' · Claude\'s idea'),`<button data-ask="${t.id}" tabindex="-1" class="${plain}">Decide</button>`)),...(rule?[row('data-ask="rule"','A new rule','All projects',`<button data-ask="rule" tabindex="-1" class="${plain}">Decide</button>`)]:[])];

const meter=(t,v,p)=>`<li class="py-4"><div class="flex justify-between gap-4"><span>${t}</span><span class="text-sm text-soft">${v}</span></div><div class="mt-2.5 h-1 rounded-full bg-line"><div class="h-1 rounded-full bg-ink" style="width:${p}%"></div></div></li>`;
const pair=r=>`<li class="flex justify-between gap-4 py-3.5"><span>${r[0]}</span><span class="flex items-center gap-2 text-soft">${r[1]}</span></li>`;
const tabs=(items,on)=>`<div class="${items.length>4?'grid grid-cols-4 gap-x-2 sm:flex sm:gap-4':'flex gap-5'} border-b border-line text-sm">${items.map(x=>`<${x[2]?`a href="#${x[2]}"`:`button data-tab="${x[0]}"`} ${x[0]===on?'aria-current="true"':''} class="-mb-px flex min-h-11 items-center ${items.length>4?'max-sm:min-h-10 max-sm:justify-self-start whitespace-nowrap text-xs min-[380px]:text-[13px] sm:text-sm ':''}border-b-2 ${x[0]===on?'border-ink':'border-transparent text-soft hover:text-ink'}">${x[1]}</${x[2]?'a':'button'}>`).join('')}</div>`;

const pages={
home(){
 const now=[...of('Building'),...of('Checking')],need=needs(),q=of('Queued');
 return `<h1 tabindex="-1" class="sr-only">Home</h1><div class="lg:grid lg:grid-cols-2 lg:gap-x-14 lg:gap-y-12 xl:grid-cols-3">${col('Needs you',need.length,need.length?list(need):none('Nothing needs you.'))}${col('Building now',now.length,now.length?list(now.map(t=>row(`data-open="${t.id}"`,t.t,`${t.id} · ${app(t.app).name} · ${t.time}`,status(t.s)))):none('Nothing is being built.'))}${col('Queue',q.length,q.length?list(q.map((t,i)=>row(`data-open="${t.id}"`,t.t,t.id+' · '+app(t.app).name+(paused.has(t.app)?' · Paused':t.needs&&tk(t.needs)?.s==='Queued'?` · After "${tk(t.needs).t}"`:t.note?' · '+t.note:''),canUp(i,q)?`<button data-up="${t.id}" aria-label="Move up: ${t.t}" class="${quiet} mx-0">Move up</button>`:''))):none('Nothing is waiting.'))}</div>`},
tickets(){return h1('Finished tickets')+`<label class="sr-only" for="find">Search tickets</label><input id="find" type="search" placeholder="Search" class="mt-5 h-11 w-full max-w-md rounded-lg border border-line bg-page px-3 text-base"><div id="found" class="mt-3">${found('')}</div>`},
releases(){return h1('Releases')+`<div class="mt-4 lg:grid lg:grid-cols-2 lg:gap-x-14 lg:gap-y-10 xl:grid-cols-3">${apps.map(a=>`<section class="min-w-0 border-line max-lg:not-last:border-b"><ul>${row(`data-rel="${a.id}"`,a.name,waiting.has(a.id)?'Waits for "Export my cards"':`${a.version} is live · ${a.news.length?a.news.length+' new':'nothing new'}`,waiting.has(a.id)?`<button data-cancel="${a.id}" class="${plain}">Cancel</button>`:a.news.length?`<button data-release="${a.id}" class="${solid}">Release</button>`:'')}</ul><ul class="hidden border-t border-line pt-2 lg:block">${a.news.map(small).join('')}</ul></section>`).join('')}</div>`},
projects(){return h1('Projects')+`<div class="mt-4 lg:grid lg:grid-cols-2 lg:gap-x-14 lg:gap-y-10 xl:grid-cols-3">${apps.map(a=>`<section class="min-w-0 border-line max-lg:not-last:border-b"><ul>${link(a.id,a.name,paused.has(a.id)?'Paused':`${tickets.filter(t=>t.app===a.id&&/ing$/.test(t.s)).length||'Nothing'} being built`,a.errors?dot('bg-red-500')+a.errors+' error':dot('bg-emerald-500')+'Fine')}</ul><ul class="hidden border-t border-line pt-2 lg:block">${[['Live version',a.version],['New since then',a.news.length||'Nothing'],['Features',a.features.length],['Cost, last 7 days',a.cost]].map(small).join('')}</ul></section>`).join('')}</div>`},
controls(){const used=apps.reduce((n,a)=>n+a.limit,0);return h1('Settings')+`<div class="mt-4">${list([link('agents','Agents','',used+' of 8 given out'),link('pausing','Pause','',paused.size?paused.size+' paused':'Nothing paused'),link('computer','Mac mini','',dot('bg-emerald-500')+'Has room'),link('plan','Claude plan and cost','',dot('bg-emerald-500')+'Has room'),link('rules','Rules','',rule?dot('bg-amber-500')+'1 needs you':rules.length),link('languages','Languages','',dot('bg-amber-500')+'1 has gaps')])}</div>`},
agents(){const used=apps.reduce((n,a)=>n+a.limit,0);return back('controls','Settings')+h1('Agents',`${used} of 8 given out, 6 at work`)+`<div class="mt-4">${list(apps.map(a=>`<li class="flex items-center justify-between py-2.5"><span>${a.name}</span><span class="flex items-center"><button data-less="${a.id}" ${a.limit?'':'disabled'} aria-label="Fewer agents for ${a.name}" class="size-11 rounded-lg text-xl hover:bg-hover disabled:opacity-30">−</button><span class="w-8 text-center tabular-nums">${a.limit}</span><button data-more="${a.id}" aria-label="More agents for ${a.name}" class="size-11 rounded-lg text-xl hover:bg-hover">+</button></span></li>`))}</div>`},
pausing(){return back('controls','Settings')+h1('Pause','Agents finish their step first')+`<div class="mt-4">${list([{id:'all',name:'All projects'},...apps].map(a=>{const off=a.id==='all'?paused.size===apps.length:paused.has(a.id);return `<li class="flex items-center justify-between py-2.5"><span>${a.name}${off?'<span class="ml-2 text-sm text-soft">Paused</span>':''}</span><button data-pause="${a.id}" aria-label="${off?'Resume':'Pause'} ${a.name}" class="${plain}">${off?'Resume':'Pause'}</button></li>`}))}</div>`},
rules(){return back('controls','Settings')+h1('Rules')+(rule?`<div class="mt-4">${list([row('data-ask="rule"',rule.t,'New',`<button data-ask="rule" tabindex="-1" class="${plain}">Decide</button>`)])}</div>`:'')+sec('These count now',list(rules.map(r=>`<li class="py-3.5">${r[0]}<span class="mt-0.5 block text-sm text-soft">${r[1]}</span></li>`)))},
languages(){return back('controls','Settings')+h1('Languages')+`<div class="mt-4">${list([row('data-lang','TypeScript','Used by 2 projects',`<span class="flex items-center gap-2 text-sm text-soft">${dot('bg-amber-500')}Has gaps</span>`)])}</div>`},
computer(){return back('controls','Settings')+h1('The Mac mini has room','All 8 agents can work')+`<div class="mt-4">${list([meter('Memory','11 of 16 GB used',69),meter('Processor','55% busy',55),meter('Disk','48 GB free',81)])}</div>`},
plan(){return back('controls','Settings')+h1('The Claude plan has room','The next window starts at 21:00')+sec('Cost at list price',list([['Today','$39.60'],['Last 7 days','$78.05'],['In total','$412.35']].map(pair)))}
};
const views=[['','Overview'],['-features','Features'],['-hive','Hive']];
function project(a,v){
 const mine=tickets.filter(t=>t.app===a.id),now=mine.filter(t=>/ing$/.test(t.s)),done=mine.filter(t=>t.day),rows=ts=>list(ts.map(t=>row(`data-open="${t.id}"`,t.t,t.id+(t.day?' · '+t.day:' · '+t.time),status(t.s))));
 const body={'':()=>`<div class="mt-6 lg:grid lg:grid-cols-2 lg:gap-x-14 lg:gap-y-12 xl:grid-cols-3">${col('Now','',list([row(`data-rel="${a.id}"`,'Version '+a.version,a.news.length?a.news.length+' new since then':'Nothing new since then',a.news.length&&!waiting.has(a.id)?`<button data-release="${a.id}" class="${solid}">Release</button>`:''),row(`data-err="${a.id}"`,'App',a.up+' up in 7 days',`<span class="flex items-center gap-2 text-sm text-soft">${dot(a.errors?'bg-red-500':'bg-emerald-500')}${a.errors?'1 error':'Running'}</span>`),pair(['Cost, last 7 days',a.cost])]))}${col('Being built',now.length,now.length?rows(now):none('Nothing is being built.'))}${col('Finished',done.length,done.length?rows(done):none('Nothing yet.'))}</div>`,
 '-features':()=>wide(a.features.map((f,i)=>row(`data-feature="${a.id}/${i}"`,f[0],f[1]==='Building'?`${a.id==='words'?3:1} of ${f[2]} tickets finished`:f[2]+(f[2]>1?' tickets':' ticket'),status(f[1])))),
 '-hive':()=>`<canvas id="hive" role="img" aria-label="Features of ${a.name} and how they connect. The Features tab lists them." class="mt-2 h-[46vh] w-full lg:h-[calc(100dvh-22rem)] lg:min-h-96 cursor-grab touch-pan-y"></canvas><div class="flex items-center justify-between"><p class="text-sm text-soft">Drag to turn. Press a dot to open it.</p><span class="flex"><button id="zo" aria-label="Zoom out" class="size-11 rounded-lg text-xl hover:bg-hover">−</button><button id="zi" aria-label="Zoom in" class="size-11 rounded-lg text-xl hover:bg-hover">+</button></span></div>`}[v]();
 return back('projects','Projects')+h1(a.name)+`<div class="mt-3">${tabs(views.map(x=>[x[0],x[1],a.id+x[0]]),v)}</div><div class="mt-2">${body}</div>`}
const days=['Today','Yesterday'];
const found=q=>{const r=[...of('Live'),...of('Merged')].sort((a,b)=>days.indexOf(a.day)-days.indexOf(b.day)).filter(t=>(t.t+t.id+app(t.app).name).toLowerCase().includes(q.toLowerCase()));return r.length?wide(r.map(t=>row(t.why?`data-ask="${t.id}"`:`data-open="${t.id}"`,t.t,t.id+' · '+app(t.app).name+(t.day?' · '+t.day:''),status(t.s)))):'<p class="py-4 text-soft">No ticket matches.</p>'};
function canUp(i,q){return i>0&&!q[i].bug&&!q[i-1].bug}

const nav=[['home','Home'],['tickets','Tickets'],['releases','Releases'],['projects','Projects'],['controls','Settings']];
const parent={agents:'controls',pausing:'controls',plan:'controls',rules:'controls',languages:'controls',computer:'controls'};
let stop=()=>{};
function draw(focus){
 stop();stop=()=>{};
 const key=location.hash.slice(1)||'home', m=key.match(/^([a-z]+)(-hive|-features)?$/), a=m&&app(m[1]), page=a?'project':pages[key]?key:'home';
 const set=page==='controls'||parent[page]==='controls';
 $('#main').innerHTML=a?project(a,m[2]||''):set?`<div class="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-20"><div class="${page==='controls'?'':'max-lg:hidden'}">${pages.controls()}</div><div class="max-w-3xl ${page==='controls'?'max-lg:hidden':''}">${pages[page==='controls'?'agents':page]()}</div></div>`:pages[page]();
 const on=a?'projects':parent[page]||page;
 $('#nav').innerHTML=nav.map(n=>`<a href="#${n[0]}" ${n[0]===on?'aria-current="page"':''} class="flex min-h-14 items-center px-2 sm:min-h-11 sm:px-0 ${n[0]===on?'font-medium':'text-soft hover:text-ink'}">${n[1]}${n[0]==='releases'&&apps.some(a=>a.news.length)?`<span class="ml-1.5 size-1.5 rounded-full bg-emerald-500"></span><span class="sr-only">, something is ready</span>`:''}</a>`).join('');
 if(set)$(`[data-link="${page==='controls'?'agents':page}"]`).classList.add('lg:bg-hover');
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
 const head=`<div class="flex-none"><p class="mt-1 text-sm text-soft">${t.id} · ${app(t.app).name}</p>
 <div class="mt-5 grid grid-cols-5 gap-1.5">${steps.map((s,n)=>`<div><div class="h-1 rounded-full ${n<=i?'bg-ink':'bg-line'}"></div><span class="mt-2 block text-xs ${n===i?'font-medium':'text-soft'}">${s}</span></div>`).join('')}</div>
 <div class="mt-4">${tabs([['now','Summary'],['story','History'],['check','Checks'],['agents','Agents'],['files','Files'],['commands','Commands'],['steps','Steps'],['cost','Time & cost']],tab)}</div></div>`;
 const checks=t.check||[['It does what was asked',done],['It works on a phone',done]];
 const lines=(rows,always)=>q&&!always?'<p class="mt-5 text-soft">Nothing yet.</p>':`<div class="mt-2">${list(rows.map(r=>`<li class="flex justify-between gap-4 py-3"><span class="min-w-0 break-words">${r[0]}</span><span class="flex-none text-sm text-soft">${r[1]}</span></li>`))}</div>`;
 const step=(c,title,sub)=>`<li class="flex items-baseline gap-3">${dot(c+' relative -top-px')}<span>${title}<span class="block text-sm text-soft">${sub}</span></span></li>`;
 show(t.t,{now:()=>`${facts([['What it does',t.sum||t.t+'.'],['Right now',t.who?t.who[0][2]+'.':q?(t.needs?`Waits for "${tk(t.needs).t}".`:'Waits for a free agent.'):t.s==='Live'?'Finished and live.':'Finished. It goes live with the next release.'],...(back2(t)?[['Sent back',`${back2(t)===1?'Once':back2(t)+' times'}. ${tries(t).filter(x=>x[2]).pop()[2]}`]]:[])])}${done?foot(`<button data-say="This opens the finished screen in the real app" class="${solid}">Preview</button>`):''}`,
 story:()=>q?'<p class="mt-5 text-soft">Nobody has started yet.</p>':`<ol class="mt-5 space-y-4">${tries(t).map((x,n)=>step(x[2]||done||t.s==='Checking'?'bg-neutral-400':'bg-blue-500',x[0],`Try ${n+1} · ${x[1]}`)+(x[2]?step('bg-red-500','Sent back: '+x[2],'The judge tried it'):'')).join('')}${t.s==='Checking'?step('bg-violet-500','The judge is trying it','Now'):done?step('bg-emerald-500','Passed and merged',t.day):''}</ol>`,
 check:()=>`<ul class="mt-2 divide-y divide-line">${checks.map(c=>`<li class="flex justify-between gap-4 py-3"><span>${c[0]}</span><span class="flex flex-none items-center gap-2 text-sm text-soft">${dot(c[1]?'bg-emerald-500':'bg-neutral-400')}${c[1]?'Passed':'Not yet'}</span></li>`).join('')}</ul>`,
 agents:()=>lines((t.who||[['Builder','Sonnet, medium effort','Finished'],['Judge','Opus, medium effort','Said yes']]).map(w=>[`${w[0]}<span class="block text-sm text-soft">${w[2]}</span>`,w[1].split(',')[0]])),
 cost:()=>q?lines([]):`<p class="mt-5"><span class="text-xl font-semibold tracking-tight">${t.cost}</span> <span class="text-soft">in ${t.time}</span></p>${lines(costs(t).map(c=>[c[0],`<span class="inline-block w-16 text-right">${c[1]}</span><span class="inline-block w-16 text-right text-ink">${c[2]}</span>`]))}<p class="mt-3 text-sm text-soft">List prices. Your Claude plan covers them.</p>`,
 files:()=>lines(made.files),commands:()=>lines(made.commands),steps:()=>lines(logs(t).map(l=>[l[1],l[0]]),true)}[tab](),head)}
function release(a,tab='new'){openKey=a.id;show(a.name,tab==='new'?(a.news.length?`<ul class="divide-y divide-line">${a.news.map(n=>`<li class="flex justify-between gap-4 py-3"><span>${n[0]}</span><span class="text-sm text-soft">${n[1]}</span></li>`).join('')}</ul>${waiting.has(a.id)?'':foot(`<button data-release="${a.id}" class="${solid}">Release ${a.next}</button>`)}`:'<p class="mt-5 text-soft">Nothing new yet.</p>'):`<ul class="divide-y divide-line">${a.past.map((p,i)=>`<li class="flex items-center justify-between gap-4 py-3.5"><span>${p[0]}<span class="mt-0.5 block text-sm text-soft">${p[2]}</span></span>${i===1?`<button data-goback="${a.id}" class="${plain} flex-none">Go back</button>`:`<span class="text-sm text-soft">${i?p[1]:'Live'}</span>`}</li>`).join('')}</ul>`,`<div class="flex-none"><p class="mt-1 text-sm text-soft">${a.version} is live</p><div class="mt-4">${tabs([['new','New'],['past','Past versions']],tab)}</div></div>`)}
function ask(id){const r=id==='rule'?rule:tk(id);show(r.t,`${facts([['What happens',r.why],['Suggested fix',r.fix],[r.s==='Stuck'?'If you drop it':'If you say no',r.no]])}${foot(`<button data-yes="${id}" class="${solid}">${r.s==='Stuck'?'Try again':'Yes'}</button><button data-no="${id}" class="${plain}">${r.s==='Stuck'?'Drop it':'No'}</button><button data-q class="${plain}">Ask me more</button>`)}<div id="qbox"></div>`)}
const save=()=>{const s=JSON.stringify([tickets,rule]);return()=>{[tickets,rule]=JSON.parse(s)}};

document.addEventListener('click',e=>{
 if(e.target===dlg)return dlg.close();
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('close' in d)dlg.close();
 if(d.open)ticket(tk(d.open));
 if(d.ask)ask(d.ask);
 if(d.yes){const u=save();if(d.yes==='rule'){rules.unshift([rule.t,'All projects']);rule=null}else{const t=tk(d.yes);tickets=tickets.filter(x=>x!==t);t.s='Queued';delete t.why;tickets.push(t)}dlg.close();draw();toast(d.yes==='rule'?'Rule added':'Added to the queue',()=>{u();if(d.yes==='rule')rules.shift()})}
 if(d.no){const u=save();if(d.no==='rule')rule=null;else tickets=tickets.filter(t=>t.id!==d.no);dlg.close();draw();toast('Closed',u)}
 if('q' in d){$('#qbox').innerHTML=`<label for="qt" class="mt-6 block text-sm text-soft">Your question</label><textarea id="qt" rows="3" class="mt-1 w-full rounded-lg border border-line bg-page p-3 text-base"></textarea><button data-send class="${solid} mt-2">Send</button>`;$('#qt').focus()}
 if('send' in d){if(!$('#qt').value.trim())return $('#qt').focus();dlg.close();toast('Sent. It waits here until you decide.')}
 if(d.say)toast(d.say);
 if(d.up){const q=of('Queued'),i=q.findIndex(t=>t.id===d.up),t=q[i];if(t.needs&&i>q.findIndex(x=>x.id===t.needs)&&q[i-1].id===t.needs||t.needs&&d.both===undefined&&q.findIndex(x=>x.id===t.needs)>=0&&q.findIndex(x=>x.id===t.needs)<i){const n=tk(t.needs);return show('Move both up?',`<p class="mt-4">"${t.t}" needs "${n.t}" first, so they move together.</p>${foot(`<button data-both="${t.id}" class="${solid}">Move both up</button><button data-close class="${plain}">Cancel</button>`)}`)}
  const u=save();[q[i-1],q[i]]=[q[i],q[i-1]];order(q);draw();toast('Moved up',u)}
 if(d.both){const u=save(),t=tk(d.both),n=tk(t.needs),q=of('Queued').filter(x=>x!==t&&x!==n),at=q.filter(x=>x.bug).length;q.splice(at,0,n,t);order(q);dlg.close();draw();toast('Moved both up',u)}
 if(d.release){const a=app(d.release);show(`Release ${a.name} ${a.next}?`,`<ul class="mt-4 space-y-2">${a.news.map(n=>`<li>${n[0]}</li>`).join('')}</ul>${a.id==='words'?'<p class="mt-4 text-sm text-soft">"Export my cards" is half finished, so the release waits for it and then goes live by itself.</p>':''}${foot(`<button data-go="${a.id}" class="${solid}">Release</button><button data-close class="${plain}">Cancel</button>`)}`)}
 if(d.go){const a=app(d.go);dlg.close();if(a.id==='words'){waiting.add(a.id);draw();toast('The release waits')}else{a.past.unshift([a.next,'Today',a.news.map(n=>n[0]).join(', ')]);a.version=a.next;a.news=[];draw();toast(a.name+' '+a.version+' is live')}}
 if(d.cancel){waiting.delete(d.cancel);draw();toast('Release cancelled')}
 if(d.rel)release(app(d.rel));
 if(d.tab!==undefined){const a=app(openKey);a?release(a,d.tab):ticket(tk(openKey),d.tab);dlg.querySelector(`[data-tab="${d.tab}"]`).focus()}
 if('lang' in d)show('TypeScript',`<p class="mt-5">Still missing:</p><ul class="mt-2 list-disc space-y-1 pl-5 text-soft"><li>Twelve new rules are not switched on yet.</li><li>Comments in styles and scripts are not checked yet.</li></ul>`);
 if(d.err){const a=app(d.err);show(a.errors?'1 error':'No errors',a.errors?`${facts([['What happens','Some cards play no sound.'],['Since','Today, 14:20'],['What is done about it','A ticket waits in the queue.']])}`:`<p class="mt-4">${a.name} is running.</p>`)}
 if(d.goback){const a=app(d.goback),v=a.past[1][0];show(`Go back to ${v}?`,`<p class="mt-4">${a.name} ${a.version} is taken offline and ${v} runs again. The changes return to the list for the next release.</p>${foot(`<button data-dogoback="${a.id}" class="${solid}">Go back</button><button data-close class="${plain}">Cancel</button>`)}`)}
 if(d.dogoback){const a=app(d.dogoback),p=a.past.shift();a.next=p[0];a.news.push([p[2],'Taken back']);a.version=a.past[0][0];dlg.close();draw();toast(`${a.name} ${a.version} is live again`)}
 if(d.less){app(d.less).limit--;draw();$(`[data-less=${d.less}]`).focus()}
 if(d.more){const a=app(d.more);if(apps.reduce((n,x)=>n+x.limit,0)<8){a.limit++;draw();$(`[data-more=${d.more}]`).focus()}else show('All 8 are given out',`<p class="mt-4">Which project gives one to ${a.name}?</p>${foot(apps.filter(x=>x!==a&&x.limit).map(x=>`<button data-from="${x.id}" data-to="${a.id}" class="${plain}">${x.name} (${x.limit})</button>`).join(''))}`)}
 if(d.from){app(d.from).limit--;app(d.to).limit++;dlg.close();draw()}
 if(d.pause){const all=d.pause==='all',off=all?paused.size===apps.length:paused.has(d.pause);for(const a of all?apps:[app(d.pause)])off?paused.delete(a.id):paused.add(a.id);draw();toast(off?'Building again':'Paused. Agents finish their step first.');$(`[data-pause=${d.pause}]`).focus()}
 if(d.feature)feature(...d.feature.split('/'))
});
const order=q=>{tickets=[...tickets.filter(t=>t.s!=='Queued'),...q]};
function feature(id,i){const f=app(id).features[i];show(f[0],`<p class="mt-3">${status(f[1])}</p>${facts([['Tickets',f[1]==='Building'?`${id==='words'?3:1} of ${f[2]} finished`:f[2]],['Connected to',links(app(id)).filter(l=>l.includes(+i)).map(l=>app(id).features[l[0]==i?l[1]:l[0]][0]).join(', ')]])}`)}
function links(a){return a.features.flatMap((f,i)=>i?[[0,i]]:[]).concat([[1,2],[2,3],[3,4]])}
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

````

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-98`. Do not push.

## Notes from your review (2027-01-01 20:44)
From the agent watching this run. The owner asked for this on 2027-01-01 at 19:59 and 20:01, while you were building.

Line 3 of the checklist and the design now also say: the queue moves to the bottom of Home, and "Tickets" gets its place in the menu. Run `git merge master` first, so that you have the new words, then add only this:

- Home ends with the queue, below "Building now": every waiting ticket in the order it will be built, as the same rows as elsewhere, with its reason to wait and, where the server can do it, "Move up". Paused tickets stand at its end, marked "Paused".
- The Queue page goes. Its old address leads to Home, and nothing links to it any more.
- The menu is Home, Tickets, Projects, Settings. Tickets shows only finished tickets, newest first, with the search. A dropped ticket stands there too, marked "Dropped". Everything still open is on Home only. ACH-99 adds Releases after Tickets.

Check 5 is new: from about 1024 px on, a page uses the width of the screen, with its parts side by side (Home has three columns). A phone stays one column. The design at the end of the ticket is new as well, so read it again.

The owner finds today's pages very different from the design. So the design at the end of the ticket decides the spacing, the sizes and the words, on every page you touch. Hold your pages next to it on a phone and a computer, and put right what differs.

The rest of what you have built stays as it is. Take new pictures of what changes. Add the change to your report, line 3.

Judge: hold the built pages next to the design at the end of the ticket, on a phone and a computer. A clear difference in spacing, sizes or words fails the ticket.

Tests: never run `sh scripts/gates.sh` without a word behind it, and not all files of a test folder at once. Together they take more than ten minutes here and are cut off. Run `sh scripts/gates.sh quick` and only the test files that cover what you changed, each with `--test-timeout=120000`. GitHub runs all tests once before the merge.

## Notes from your review (2027-01-01 20:48)
From the agent watching this run, for something the owner saw on 2027-01-01 at 20:48.

One more small thing, new at the end of check 2 and explained under Known: a busy ticket says "This agent's own record was not found on this machine" while its agent waits for a helper. Show what the helper does instead, with the one test that is named there.
