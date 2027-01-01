# The new look of mission control

## Goal
Mission control is extremely simple: one calm column of plain text, five pages, and nothing of the old mine theme left.

## Done-check (must be able to pass or fail)
1. The menu has five entries: Home, Queue, Releases, Projects, Settings. It stands at the top on a tablet and a computer, and at the bottom on a phone. An entry whose page is built by a later ticket is not shown until that ticket brings it, so no entry leads to an empty page.
2. Home shows two things and no more: what needs the owner, and what is being built now. When nothing needs the owner, it says so.
3. Queue shows the waiting tickets of all projects in the order they start, each with the reason it waits, and a link to all tickets with a search. A chosen project can be shown alone.
4. Projects lists every project with its state. Opening one shows its health: running or not, uptime, open errors, cost and live version.
5. Settings holds the agent limits that the Workers page has today, and the state of the machine. The part for other machines is taken out by the ticket "Mission control opens only for somebody who is signed in"; it only stays here while that one is not merged.
6. A ticket opens in one pop-up, centred on a computer and from the bottom on a phone. It shows where the ticket stands, who works on it, and what can be done with it. Attempts, files, commands, gate output, reports and every step are there too, folded, behind a press. Closing it leads back to where it was opened.
7. Nothing the present page shows is lost. The design note lists each item of the table in `mission-control/README.md` with its new place, or says why it goes.
8. A warning such as low disk space, GitHub not reachable or a number filed twice shows on Home in one plain line, only while it is true.
9. Every word, drawing, colour and name of the mine theme is gone from the page, the tests, the browser check and the guide: no chambers, galleries, crystals, bars of gold, rails or role shapes. A test looks for these words in what the page serves. The name Achentic and the logo stay.
10. The page follows the light or dark setting of the device, and both read well. Text meets a contrast of 4.5 to 1.
11. At 360, 390, 820 and 1440 pixels wide nothing scrolls sideways, and everything that can be pressed is at least 44 pixels high on a phone.
12. The styles are standard Tailwind CSS 4, built into one file that is in the repository. The server needs no package to run. A test fails when the file no longer fits the page, without needing the network.
13. The five-second refresh keeps the scroll position, an open ticket, an opened fold and a half-written note, as today. Loading, no tickets, 200 tickets and a server that does not answer each have a state of their own.
14. The addresses other tickets preview keep working: `/#/overview` opens Home. The page can be opened at `/#/queue`, `/#/projects`, `/#/settings` and at a ticket's own address.

## Proof wanted
- `sh scripts/gates.sh` output, green, and `node tools/verify/drive.mjs all`.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- Pictures of every page and an open ticket on a phone, a tablet and a computer, light and dark, before and after.

## Known
- ACH-76 repairs the numbers of the Workers page at the same time. Whoever is merged second keeps its corrected numbers: how much is given out, how many agents work, and the question which project gives one up.
- The design draws the use of the Claude plan as a bar with a percentage, with made-up data. There is no percentage to show: an agent in the background only learns whether there is room and when the window starts again. Show those two in words, without a bar and without a number.
- The picked design stands in full at the end of this ticket. Its look, words and layout count. Its data and its small in-memory actions are made up: take the real ones from the server.
- The parts later tickets use have to exist here, once each: page title, section, list row, status dot with a word, main button, plain button, quiet button, pop-up, fold, tabs, message at the bottom, and the menu.
- What the design shows and the server cannot do yet belongs to later tickets: the yes to an idea, move up, pause, releases, features, the hive, rules and languages. Do not build buttons that do nothing.
- Tailwind is a tool for building only. Commit the finished stylesheet and the settings it was made from, and give the command that makes it, with an exact version of Tailwind, in `mission-control/README.md`. For line 12, keep a list of the class names the page uses, or a similar check by ordinary code, so that a class without a style is found.
- `mission-control/public/index.html` is one file of about 150 KB with everything in it. Splitting it into a page, a stylesheet and a few scripts is welcome. The server hands out only files it names, so add each one there.
- The colours carry one meaning each: amber needs the owner, blue is being built, violet is being checked, green is finished or fine, red is broken or stuck, grey waits. The word always stands beside the dot.
- The browser check in `tools/verify/flows.mjs` drives the old page. Rewrite each flow for the new one and keep what it proves. A flow may go only when the thing it proves is gone, and the report names it.

Preview: /#/overview

Short name: The new look

In one sentence: Mission control is now one calm page with only what matters, on your phone and on your computer.

Change: improved

## Constraints
- What works today keeps working while this is built. A project that is not touched behaves as before after the next release.
- An agent that is unsure takes the most likely meaning, says so in its report and goes on.
- Nothing on the line ever writes a GitHub issue. Issues are only read.
- No key, password or private detail in the code, a ticket, a log or a picture.
- The one place that starts an agent stays the only one, so that another AI can be added there later. Build nothing for other AIs now.
- Every screen works on a phone, a tablet and a computer, with a finger and with a mouse. Clear before pretty.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch the orchestrator checked out. Do not push.
- Do not weaken or drop a test to get through. Tests about the old drawings go together with the drawings.

## What was decided

The owner decided this while looking at the design.

- **Extremely simple.** Standard Tailwind, and the mine theme goes. When in doubt, leave it out or put it behind a press.
- **Home** has what needs the owner and what is happening right now.
- **The queue** has a tab of its own.
- **Releases, Projects and Settings** are the other three. Features, the hive and health are tabs of a project. Agents, pausing, rules, languages, the machine and the use of the Claude plan are in Settings.

## The picked design

Three files. Put together, they are the page the owner looked at.

### Styles, the source for Tailwind

```css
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
```

### The frame of the page

```html
<header class="mx-auto flex max-w-2xl items-center justify-between px-5 pt-[max(1.5rem,env(safe-area-inset-top))] sm:pt-8">
<a href="#home" aria-label="Achentic, home" class="flex min-h-11 items-center gap-2 font-semibold"><svg viewBox="0 20 240 200" class="h-5 w-6" aria-hidden="true"><path fill="light-dark(#b8862d,#d9b15f)" d="M42.8 210L9.2 126L53.2 126L64.8 155L114.8 30L158.8 30L86.8 210Z"/><path fill="currentColor" d="M164.8 45L230.8 210L186.8 210L142.8 100Z"/></svg>Achentic</a>
<nav id="nav" aria-label="Pages" class="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-line bg-page pb-[env(safe-area-inset-bottom)] text-sm sm:static sm:gap-6 sm:border-0 sm:pb-0"></nav>
</header>
<main id="main" class="mx-auto max-w-2xl px-5 pt-10 pb-32 sm:pt-16"></main>
<p class="mx-auto max-w-2xl px-5 pb-28 text-sm text-soft sm:pb-10">Design draft. Everything shown is made up.</p>
<dialog id="dlg" aria-labelledby="dlgt" class="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-line bg-page p-6 text-ink sm:m-auto sm:max-w-xl sm:rounded-2xl sm:p-8"></dialog>
<div id="toast" role="status" class="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-5 sm:bottom-8"></div>
```

### Pages, rows and pop-ups, with made-up data

```js
{
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const apps=[
{id:'second',name:'Second app',version:'3.2.0',next:'3.3.0',limit:5,up:'99.9%',errors:0,cost:'$21.40',news:[],past:[['3.2.0','Today','Add a payment by photo'],['3.1.0','12 December','Search in all payments']],features:[['See payments','Live',1],['Search','Live',1],['Add a payment','Live',2],['Spending per month','Building',2],['Sort payments','Planned',1],['Log in','Live',2]]},
{id:'first',name:'First app',version:'1.4.0',next:'1.5.0',limit:2,up:'99.8%',errors:1,cost:'$12.10',news:[['Save your cards to a file','New'],['Cards open faster','Improved'],['The streak stays after midnight','Fixed']],past:[['1.4.0','20 December','Count the streak'],['1.3.0','8 December','Listen to each card']],features:[['Review cards','Live',1],['Count the streak','Live',2],['Listen to cards','Live',1],['Sort cards by date','Ready',1],['Export my cards','Building',5],['Choose a deck','Planned',1]]},
{id:'achentic',name:'Achentic',version:'5.1.0',next:'5.2.0',limit:1,up:'100%',errors:0,cost:'$6.10',news:[['A page for the queue','New']],past:[['5.1.0','28 December','Limits for each project']],features:[['Queue','Ready',1],['Releases','Live',2],['Alerts','Live',1],['Agent limits','Live',1],['Rules','Planned',2]]}];
const app=id=>apps.find(a=>a.id===id);
const steps=['Queued','Building','Checking','Merged','Live'];
let tickets=[
{id:'SA-28',app:'second',t:'Read payments from a PDF',s:'Stuck',time:'2 h 10 min',cost:'$14.30',why:'Three tries failed. Some banks send the PDF as a picture, and the app cannot read those yet.',fix:'Try again with a tool that reads pictures. The finished work is kept.',no:'You keep typing these payments in by hand.'},
{id:'FA-52',app:'first',t:'Remember the last deck',s:'ask',why:'The app always opens on the first deck, so you look for yours each time.',fix:'It opens on the deck you used last. One small ticket.',no:'You keep choosing your deck by hand.'},
{id:'SA-31',app:'second',t:'Show spending per month',s:'Building',time:'22 min',cost:'$4.10',who:[['Builder','Sonnet, medium effort','Writing the chart'],['Researcher','Sonnet, medium effort','Reading how payments are stored'],['Researcher','Sonnet, medium effort','Comparing two layouts']],check:[['Each month shows one total',1],['It works on a phone',0],['Old payments are counted',0]]},
{id:'FA-49',app:'first',t:'Export my cards',s:'Building',time:'9 min',cost:'$1.80',who:[['Builder','Sonnet, medium effort','Adding the export button']],check:[['The file opens in Excel',0],['Every deck is in it',0]]},
{id:'SA-30',app:'second',t:'Edit a payment',s:'Checking',time:'48 min',cost:'$7.90',who:[['Judge','Opus, medium effort','Trying it on a phone'],['Helper','Sonnet, medium effort','Reading the tests']],check:[['A changed amount is saved',1],['The total follows',1],['Cancel changes nothing',0]]},
{id:'SA-33',app:'second',t:'The login page does not open',s:'Queued',note:'Breaking bug, always first',bug:1},
{id:'FA-50',app:'first',t:'Save cards to a file',s:'Queued'},
{id:'SA-32',app:'second',t:'Sort by amount',s:'Queued'},
{id:'FA-51',app:'first',t:'Choose which deck to save',s:'Queued',needs:'FA-50'},
{id:'FA-48',app:'first',t:'The streak stays after midnight',s:'Merged',time:'31 min',cost:'$3.20',day:'Today'},
{id:'AC-12',app:'achentic',t:'A page for the queue',s:'Merged',time:'1 h 5 min',cost:'$6.10',day:'Yesterday'},
{id:'SA-29',app:'second',t:'Add a payment by photo',s:'Live',time:'1 h 20 min',cost:'$9.40',day:'Today'}];
let rule={t:'A button cannot be pressed twice while it is saving',why:'Two tickets made this mistake: "Save a card" and "Add a payment".',fix:'The judge checks for it in every project.',no:'It can happen again.'};
const rules=[['No comments in the code','All projects'],['No copied code','All projects'],['Remove before you add','All projects'],['The database layout may not change','First app']];
const paused=new Set(), waiting=new Set();
const tk=id=>tickets.find(t=>t.id===id), of=s=>tickets.filter(t=>t.s===s);

const btn='inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium sm:min-h-9 ', solid=btn+'bg-ink text-page hover:opacity-85', plain=btn+'border border-line hover:bg-hover', quiet='-mx-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-soft hover:text-ink sm:min-h-9';
const h1=(t,sub='')=>`<h1 tabindex="-1" class="text-2xl font-semibold tracking-tight">${t}</h1>${sub?`<p class="mt-1 text-soft">${sub}</p>`:''}`;
const sec=(t,body)=>`<section class="mt-10"><h2 class="mb-1 text-sm text-soft">${t}</h2>${body}</section>`;
const list=rows=>`<ul class="divide-y divide-line">${rows.join('')}</ul>`;
const dot=c=>`<span class="size-2 flex-none rounded-full ${c}"></span>`;
const colour={Stuck:'bg-red-500',Building:'bg-blue-500',Checking:'bg-violet-500',Queued:'bg-neutral-400',Merged:'bg-emerald-500',Live:'bg-emerald-500',ask:'bg-amber-500',Ready:'bg-amber-500',Planned:'bg-neutral-400'};
const word={ask:'Needs your yes',Ready:'Ready for release'};
const row=(attr,title,sub,right='')=>`<li class="flex items-center gap-3"><button ${attr} class="-mx-3 min-w-0 flex-1 rounded-lg px-3 py-3.5 text-left hover:bg-hover"><span class="block">${title}</span><span class="mt-0.5 block text-sm text-soft">${sub}</span></button>${right}</li>`;
const link=(href,title,sub,right='')=>`<li><a href="#${href}" class="-mx-3 flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 py-3.5 hover:bg-hover"><span><span class="block">${title}</span>${sub?`<span class="mt-0.5 block text-sm text-soft">${sub}</span>`:''}</span><span class="flex flex-none items-center gap-2 text-sm text-soft">${right}<span aria-hidden="true">›</span></span></a></li>`;
const status=s=>`<span class="flex flex-none items-center gap-2 text-sm text-soft">${dot(colour[s])}${word[s]||s}</span>`;
const back=(href,t)=>`<a href="#${href}" class="${quiet} mb-3"><span aria-hidden="true" class="mr-1">‹</span>${t}</a>`;

const needs=()=>[...[...of('Stuck'),...of('ask')].map(t=>row(`data-ask="${t.id}"`,t.t,app(t.app).name+(t.s==='Stuck'?' · Stuck after three tries':' · An idea from Claude'),`<button data-ask="${t.id}" tabindex="-1" class="${plain}">Decide</button>`)),...(rule?[row('data-ask="rule"','A new rule','All projects · A button cannot be pressed twice',`<button data-ask="rule" tabindex="-1" class="${plain}">Decide</button>`)]:[])];

const pages={
home(){
 const now=[...of('Building'),...of('Checking')],need=needs();
 return h1(need.length?`${need.length} ${need.length>1?'things need':'thing needs'} you`:'Nothing needs you')+(need.length?`<div class="mt-4">${list(need)}</div>`:'')+
 sec('Building now',now.length?list(now.map(t=>row(`data-open="${t.id}"`,t.t,`${app(t.app).name} · ${t.time}`,status(t.s)))):'<p class="py-3">Nothing is being built.</p>')},
queue(){
 const q=of('Queued');
 return h1('Queue')+`<div class="mt-4">${q.length?list(q.map((t,i)=>row(`data-open="${t.id}"`,t.t,app(t.app).name+(paused.has(t.app)?' · Paused':t.needs&&tk(t.needs)?.s==='Queued'?` · After "${tk(t.needs).t}"`:t.note?' · '+t.note:''),canUp(i,q)?`<button data-up="${t.id}" aria-label="Move up: ${t.t}" class="${quiet} mx-0">Move up</button>`:''))):'<p class="py-3 text-soft">Nothing is waiting.</p>'}</div><a href="#tickets" class="${quiet} mt-6">All tickets</a>`},
tickets(){return back('queue','Queue')+h1('All tickets')+`<label class="sr-only" for="find">Search tickets</label><input id="find" type="search" placeholder="Search" class="mt-5 h-11 w-full rounded-lg border border-line bg-page px-3 text-base"><div id="found" class="mt-3">${found('')}</div>`},
releases(){return h1('Releases')+apps.map(a=>`<section class="mt-10"><div class="flex items-center justify-between gap-4"><div><h2 class="font-medium">${a.name}</h2><p class="text-sm text-soft">${a.version} is live</p></div>${waiting.has(a.id)?`<button data-cancel="${a.id}" class="${plain}">Cancel</button>`:a.news.length?`<button data-release="${a.id}" class="${solid}">Release ${a.next}</button>`:''}</div>
 ${waiting.has(a.id)?'<p class="mt-3 text-sm">Waits for "Export my cards", 3 of 5 tickets finished. It then goes live by itself.</p>':''}
 ${a.news.length?`<ul class="mt-3 divide-y divide-line border-y border-line">${a.news.map(n=>`<li class="flex justify-between gap-4 py-3"><span>${n[0]}</span><span class="text-sm text-soft">${n[1]}</span></li>`).join('')}</ul>`:'<p class="mt-3 border-y border-line py-3 text-soft">Nothing new yet.</p>'}
 <button data-past="${a.id}" class="${quiet} mt-1">Past versions</button></section>`).join('')},
projects(){return h1('Projects')+`<div class="mt-4">${list(apps.map(a=>link(a.id,a.name,paused.has(a.id)?'Paused':`${tickets.filter(t=>t.app===a.id&&/ing$/.test(t.s)).length||'Nothing'} being built`,a.errors?dot('bg-red-500')+a.errors+' error':dot('bg-emerald-500')+'Fine')))}</div>`},
controls(){const used=apps.reduce((n,a)=>n+a.limit,0);return h1('Settings')+
 sec(`Agents, ${used} of 8 given out`,list(apps.map(a=>`<li class="flex items-center justify-between py-2.5"><span>${a.name}</span><span class="flex items-center"><button data-less="${a.id}" ${a.limit?'':'disabled'} aria-label="Fewer agents for ${a.name}" class="size-11 rounded-lg text-xl hover:bg-hover disabled:opacity-30">−</button><span class="w-8 text-center tabular-nums">${a.limit}</span><button data-more="${a.id}" aria-label="More agents for ${a.name}" class="size-11 rounded-lg text-xl hover:bg-hover">+</button></span></li>`)))+
 sec('Building',list([{id:'all',name:'All projects'},...apps].map(a=>{const off=a.id==='all'?paused.size===apps.length:paused.has(a.id);return `<li class="flex items-center justify-between py-2.5"><span>${a.name}${off?'<span class="ml-2 text-sm text-soft">Paused</span>':''}</span><button data-pause="${a.id}" aria-label="${off?'Resume':'Pause'} ${a.name}" class="${plain}">${off?'Resume':'Pause'}</button></li>`})))+
 sec('More',list([link('rules','Rules','',rule?dot('bg-amber-500')+'1 waits for you':''),link('languages','Languages','',''),link('computer','Computer and usage','',dot('bg-emerald-500')+'Fine')]))},
rules(){return back('controls','Settings')+h1('Rules')+(rule?`<div class="mt-4">${list([row('data-ask="rule"',rule.t,'New',`<button data-ask="rule" tabindex="-1" class="${plain}">Decide</button>`)])}</div>`:'')+sec('These count now',list(rules.map(r=>`<li class="py-3.5">${r[0]}<span class="mt-0.5 block text-sm text-soft">${r[1]}</span></li>`)))},
languages(){return back('controls','Settings')+h1('Languages')+`<div class="mt-4">${list([`<li><details class="py-3.5"><summary class="flex min-h-11 list-none items-center justify-between gap-4"><span>TypeScript</span><span class="flex items-center gap-2 text-sm text-soft">${dot('bg-amber-500')}Has gaps</span></summary><ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-soft"><li>Twelve new rules are not switched on yet.</li><li>Comments in styles and scripts are not checked yet.</li></ul></details></li>`])}</div>`},
computer(){const m=(t,v,p)=>`<li class="py-4"><div class="flex justify-between gap-4"><span>${t}</span><span class="text-sm text-soft">${v}</span></div><div class="mt-2.5 h-1 rounded-full bg-line"><div class="h-1 rounded-full bg-ink" style="width:${p}%"></div></div></li>`;return back('controls','Settings')+h1('Computer and usage')+sec('This machine',list([m('Memory','11 of 16 GB',69),m('Processor','55% busy',55),m('Disk','48 GB free of 256',81)]))+sec('Claude plan',list([m('These five hours','40% used',40),m('This week','62% used',62)]))}
};
const views=[['','Features'],['-hive','Hive'],['-health','Health']];
function project(a,v){
 const tabs=`<div class="mt-5 flex gap-6 border-b border-line text-sm">${views.map(x=>`<a href="#${a.id}${x[0]}" ${x[0]===v?'aria-current="page"':''} class="-mb-px flex min-h-11 items-center border-b-2 ${x[0]===v?'border-ink':'border-transparent text-soft hover:text-ink'}">${x[1]}</a>`).join('')}</div>`;
 const body={'':()=>list(a.features.map((f,i)=>row(`data-feature="${a.id}/${i}"`,f[0],f[1]==='Building'?`${a.id==='first'?3:1} of ${f[2]} tickets finished`:f[2]+(f[2]>1?' tickets':' ticket'),status(f[1])))),
 '-hive':()=>`<canvas id="hive" role="img" aria-label="Features of ${a.name} and how they connect. The Features tab lists them." class="mt-2 h-[46vh] max-h-[460px] w-full cursor-grab touch-pan-y"></canvas><div class="flex items-center justify-between"><p class="text-sm text-soft">Drag to turn. Press a dot to open it.</p><span class="flex"><button id="zo" aria-label="Zoom out" class="size-11 rounded-lg text-xl hover:bg-hover">−</button><button id="zi" aria-label="Zoom in" class="size-11 rounded-lg text-xl hover:bg-hover">+</button></span></div>`,
 '-health':()=>list([['App',dot('bg-emerald-500')+'Running'],['Working, last 7 days',a.up],['Open errors',a.errors?dot('bg-red-500')+'1, sound does not play':'None'],['Cost, last 7 days',a.cost]].map(r=>`<li class="flex justify-between gap-4 py-3.5"><span>${r[0]}</span><span class="flex items-center gap-2 text-soft">${r[1]}</span></li>`))}[v]();
 return back('projects','Projects')+h1(a.name,a.version+' is live')+tabs+`<div class="mt-2">${body}</div>`}
const found=q=>{const r=tickets.filter(t=>(t.t+t.id+app(t.app).name).toLowerCase().includes(q.toLowerCase()));return r.length?list(r.map(t=>row(t.why?`data-ask="${t.id}"`:`data-open="${t.id}"`,t.t,app(t.app).name+(t.day?' · '+t.day:''),status(t.s)))):'<p class="py-4 text-soft">No ticket matches.</p>'};
function canUp(i,q){return i>0&&!q[i].bug&&!q[i-1].bug}

const nav=[['home','Home'],['queue','Queue'],['releases','Releases'],['projects','Projects'],['controls','Settings']];
const parent={tickets:'queue',rules:'controls',languages:'controls',computer:'controls'};
let stop=()=>{};
function draw(focus){
 stop();stop=()=>{};
 const key=location.hash.slice(1)||'home', m=key.match(/^([a-z]+)(-hive|-health)?$/), a=m&&app(m[1]), page=a?'project':pages[key]?key:'home';
 $('#main').innerHTML=a?project(a,m[2]||''):pages[page]();
 const on=a?'projects':parent[page]||page;
 $('#nav').innerHTML=nav.map(n=>`<a href="#${n[0]}" ${n[0]===on?'aria-current="page"':''} class="flex min-h-14 items-center px-3 sm:min-h-11 sm:px-0 ${n[0]===on?'font-medium':'text-soft hover:text-ink'}">${n[1]}</a>`).join('');
 if($('#hive'))stop=hive($('#hive'),a);
 if(focus){scrollTo(0,0);$('h1').focus({preventScroll:true})}}
const dlg=$('#dlg');
function show(title,body){dlg.innerHTML=`<div class="flex items-start justify-between gap-4"><h2 id="dlgt" class="text-xl font-semibold tracking-tight">${title}</h2><button data-close aria-label="Close" class="-mt-2 -mr-2 size-11 flex-none rounded-lg text-xl text-soft hover:bg-hover">×</button></div>${body}`;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
let timer;
function toast(t,undo){clearTimeout(timer);$('#toast').innerHTML=`<div class="pointer-events-auto flex min-h-11 items-center gap-4 rounded-lg bg-ink px-4 text-sm text-page"><span>${t}</span>${undo?'<button id="undo" class="min-h-11 font-medium underline">Undo</button>':''}</div>`;if(undo)$('#undo').onclick=()=>{undo();$('#toast').innerHTML='';draw()};timer=setTimeout(()=>$('#toast').innerHTML='',6000)}
const facts=rows=>`<dl class="mt-6 space-y-4">${rows.map(r=>`<div><dt class="text-sm text-soft">${r[0]}</dt><dd class="mt-0.5">${r[1]}</dd></div>`).join('')}</dl>`;
const foot=b=>`<div class="mt-8 flex flex-wrap gap-2">${b}</div>`;
const more=(t,b)=>`<details class="border-t border-line"><summary class="flex min-h-12 list-none items-center justify-between">${t}<span aria-hidden="true" class="text-soft">+</span></summary><div class="pb-4">${b}</div></details>`;
function ticket(t){
 const i=steps.indexOf(t.s), q=t.s==='Queued';
 show(t.t,`<p class="mt-1 text-sm text-soft">${t.id} · ${app(t.app).name}</p>
 <div class="mt-6 grid grid-cols-5 gap-1.5">${steps.map((s,n)=>`<div><div class="h-1 rounded-full ${n<=i?'bg-ink':'bg-line'}"></div><span class="mt-2 block text-xs ${n===i?'font-medium':'text-soft'}">${s}</span></div>`).join('')}</div>
 ${t.who?`<ul class="mt-6 mb-6 space-y-3">${t.who.map(w=>`<li class="flex items-baseline gap-3">${dot(colour[t.s]+' relative -top-px')}<span>${w[2]}<span class="block text-sm text-soft">${w[0]}</span></span></li>`).join('')}</ul>`:q?`<p class="my-6">${t.needs?`Waits for "${tk(t.needs).t}", because it needs the file that ticket makes.`:'Waits for a free agent.'}</p>`:`<p class="my-6">${t.s==='Live'?'Finished and live.':'Finished. It goes live with the next release.'}</p>`}
 ${t.check?more(`Checklist, ${t.check.filter(c=>c[1]).length} of ${t.check.length}`,`<ul class="space-y-2">${t.check.map(c=>`<li class="flex gap-3 ${c[1]?'':'text-soft'}"><span aria-hidden="true">${c[1]?'✓':'○'}</span>${c[0]}<span class="sr-only">${c[1]?', passed':', not checked yet'}</span></li>`).join('')}</ul>`):''}
 ${t.time?more('Details',`<dl class="space-y-2 text-sm">${[['Time',t.time],['Cost',t.cost],...(t.who||[]).slice(0,1).map(w=>[w[0],w[1]])].map(r=>`<div class="flex justify-between"><dt class="text-soft">${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl>`):''}
 ${i>=3?foot(`<button data-say="This opens the finished screen in the real app" class="${solid}">Preview</button>`):''}`)}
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
 if(d.release){const a=app(d.release);show(`Release ${a.name} ${a.next}?`,`<ul class="mt-4 space-y-2">${a.news.map(n=>`<li>${n[0]}</li>`).join('')}</ul>${a.id==='first'?'<p class="mt-4 text-sm text-soft">"Export my cards" is half finished, so the release waits for it and then goes live by itself.</p>':''}${foot(`<button data-go="${a.id}" class="${solid}">Release</button><button data-close class="${plain}">Cancel</button>`)}`)}
 if(d.go){const a=app(d.go);dlg.close();if(a.id==='first'){waiting.add(a.id);draw();toast('The release waits')}else{a.past.unshift([a.next,'Today',a.news.map(n=>n[0]).join(', ')]);a.version=a.next;a.news=[];draw();toast(a.name+' '+a.version+' is live')}}
 if(d.cancel){waiting.delete(d.cancel);draw();toast('Release cancelled')}
 if(d.past){const a=app(d.past);show(a.name,`<ul class="mt-4 divide-y divide-line">${a.past.map((p,i)=>`<li class="flex items-center justify-between gap-4 py-3.5"><span>${p[0]}<span class="mt-0.5 block text-sm text-soft">${p[1]} · ${p[2]}</span></span>${i===1?`<button data-goback="${a.id}" class="${plain} flex-none">Go back to this</button>`:''}</li>`).join('')}</ul>`)}
 if(d.goback){const a=app(d.goback),v=a.past[1][0];show(`Go back to ${v}?`,`<p class="mt-4">${a.name} ${a.version} is taken offline and ${v} runs again. The changes return to the list for the next release.</p>${foot(`<button data-dogoback="${a.id}" class="${solid}">Go back</button><button data-close class="${plain}">Cancel</button>`)}`)}
 if(d.dogoback){const a=app(d.dogoback),p=a.past.shift();a.next=p[0];a.news.push([p[2],'Taken back']);a.version=a.past[0][0];dlg.close();draw();toast(`${a.name} ${a.version} is live again`)}
 if(d.less){app(d.less).limit--;draw();$(`[data-less=${d.less}]`).focus()}
 if(d.more){const a=app(d.more);if(apps.reduce((n,x)=>n+x.limit,0)<8){a.limit++;draw();$(`[data-more=${d.more}]`).focus()}else show('All 8 are given out',`<p class="mt-4">Which project gives one to ${a.name}?</p>${foot(apps.filter(x=>x!==a&&x.limit).map(x=>`<button data-from="${x.id}" data-to="${a.id}" class="${plain}">${x.name} (${x.limit})</button>`).join(''))}`)}
 if(d.from){app(d.from).limit--;app(d.to).limit++;dlg.close();draw()}
 if(d.pause){const all=d.pause==='all',off=all?paused.size===apps.length:paused.has(d.pause);for(const a of all?apps:[app(d.pause)])off?paused.delete(a.id):paused.add(a.id);draw();toast(off?'Building again':'Paused. Agents finish their step first.');$(`[data-pause=${d.pause}]`).focus()}
 if(d.feature)feature(...d.feature.split('/'))
});
const order=q=>{tickets=[...tickets.filter(t=>t.s!=='Queued'),...q]};
function feature(id,i){const f=app(id).features[i];show(f[0],`<p class="mt-3">${status(f[1])}</p>${facts([['Tickets',f[1]==='Building'?`${id==='first'?3:1} of ${f[2]} finished`:f[2]],['Connected to',links(app(id)).filter(l=>l.includes(+i)).map(l=>app(id).features[l[0]==i?l[1]:l[0]][0]).join(', ')]])}`)}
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
```
