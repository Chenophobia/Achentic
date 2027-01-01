'use strict';
const $ = (selector) => document.querySelector(selector);
const PH = ['Plan', 'Design', 'Build', 'Test', 'Deploy', 'Done'];
const STEPS = ['Queued', 'Building', 'Checking', 'Merged', 'Live'];
const WORDS = { waiting: 'Idea', queued: 'Queued', paused: 'Paused', building: 'Building', checking: 'Checking', merging: 'In pull request', proposed: 'Waits for its pull request', review: 'Ready to merge', blocked: 'Stuck', merged: 'Merged', done: 'Done earlier', rejected: 'Rejected' };
const CHOSEN = { merge: 'Merge', retry: 'Try again', reject: 'Reject', restart: 'Start over' };
const ORDER = { review: 0, blocked: 1, merging: 2, paused: 3, building: 4, queued: 5, proposed: 6, waiting: 7, merged: 8, done: 9, rejected: 10 };
const C = {
  btn: 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium sm:pointer-fine:min-h-9',
  solid: 'bg-ink text-page hover:opacity-85',
  plain: 'border border-line hover:bg-hover',
  quiet: '-mx-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-soft hover:text-ink sm:pointer-fine:min-h-9',
  a: 'inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-2 sm:pointer-fine:min-h-0 sm:pointer-fine:min-w-0',
  row: '-mx-3 block min-h-11 min-w-0 flex-1 rounded-lg px-3 py-3.5 text-left hover:bg-hover',
  list: 'divide-y divide-line',
  sub: 'mt-0.5 block text-sm text-soft',
  soft: 'text-sm text-soft',
  fold: 'border-t border-line',
  summary: 'flex min-h-12 list-none items-center justify-between gap-4',
  pre: 'my-2 max-h-80 overflow-auto rounded-lg border border-line p-3 text-xs',
  long: 'my-2 rounded-lg border border-line p-3 text-xs',
  field: 'mt-3 w-full rounded-lg border border-line bg-page px-3 text-base',
  note: 'mt-6 text-sm',
  waits: 'mt-1 text-sm text-soft [&_i]:block [&_i]:not-italic [&_span]:block',
  red: 'bg-red-500',
  blue: 'bg-blue-500',
  violet: 'bg-violet-500',
  amber: 'bg-amber-500',
  green: 'bg-emerald-500',
  grey: 'bg-neutral-400',
  on: 'border-ink',
  off: 'border-transparent text-soft hover:text-ink',
  done: 'bg-ink',
  todo: 'bg-line',
  strong: 'font-medium',
  toast: 'toast pointer-events-auto flex min-h-11 items-center rounded-lg px-4 py-2 text-sm',
  bad: 'bad bg-red-700 text-white',
  good: 'bg-ink text-page',
};
const DOT = { waiting: C.grey, queued: C.grey, paused: C.grey, proposed: C.grey, rejected: C.grey, building: C.blue, checking: C.violet, merging: C.violet, review: C.amber, blocked: C.red, merged: C.green, done: C.green };
const S = { giveTo: null, mac: null,loaded: false, apps: [], tickets: [], wf: null, machines: [], watch: {}, app: '', view: '', sel: null, selNumber: null, detail: null, asking: null, asked: {}, det: {}, find: '', ovErr: new Set(), error: '', live: null, runLog: {}, scrollLive: false, build: null, staleBuild: null, limits: null, limitsSeq: 0 };

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (value) => '$' + (Number(value) || 0).toFixed(2);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '');
const day = (iso) => (iso ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
const when = (iso) => (iso ? `${day(iso)} ${clock(iso)}` : '');
const waitPhrase = (run) => (run.reason === 'daily cap' ? `Daily cap reached, goes on at ${clock(run.until)}` : `Paused until ${clock(run.until)}, ${run.reason}`);
const pausedText = (t) => (t.heldUntil ? `Held until ${clock(t.heldUntil)}, tries again ${clock(t.resumesAt)}` : `Continues ${clock(t.resumesAt)}`);
const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);
const queuedText = (t) => (t.held ? t.held + (t.continuesAt ? `, continues ${clock(t.continuesAt)}` : '') : t.reason ? 'Continues its earlier work' : 'Waiting for a free place');
function ago(iso) {
  if (!iso) return '';
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} d`;
}
const since = (iso) => { const text = ago(iso); return text === '' || text === 'just now' ? 'just now' : `${text} ago`; };
function span(start, end) {
  if (!start || !end) return '';
  const seconds = Math.round((Date.parse(end) - Date.parse(start)) / 1000);
  return seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}
function setH(el, html) {
  if (!el || el._h === html) return false;
  el._h = html;
  el.innerHTML = html;
  return true;
}
const put = (selector, html) => setH($(selector), html);
function showBox(el, on) {
  el.classList.toggle('hidden', !on);
  el.classList.toggle('flex', on);
}

const keyOf = (t) => `${t.app}/${t.id}`;
const appOf = (key) => key.slice(0, key.indexOf('/'));
const idOf = (key) => key.slice(key.indexOf('/') + 1);
const label = (t) => t.forecastId ?? t.id;
const visible = (chosen = S.app) => (chosen ? S.tickets.filter((t) => t.app === chosen) : S.tickets);
const shownApps = (chosen = S.app) => (chosen ? S.apps.filter((app) => app.name === chosen) : S.apps);
const titleFor = (appName) => S.apps.find((app) => app.name === appName)?.title ?? appName;
const find = (key) => S.tickets.find((t) => keyOf(t) === key);
const many = () => !S.app && S.apps.length > 1;
const stateOf = (t) => (t.status === 'building' && t.phase >= 3 ? 'checking' : t.status);
const nowOf = (t) => S.apps.find((app) => app.name === t.app)?.now.find((now) => now.ticket === t.id);
const roleName = (id) => S.wf?.roles.find((role) => role.id === id)?.name ?? capital(String(id));
const memberRole = (member) => (member.auto ? 'gates' : member.role ?? 'dev');
const atWork = (t, state = 'working') => (t.crew ?? []).filter((member) => member.state === state);

const dot = (colour) => `<span class="size-2 flex-none rounded-full ${colour}"></span>`;
const status = (colour, word) => `<span class="flex flex-none items-center gap-2 text-sm text-soft">${dot(colour)}${esc(word)}</span>`;
const stateChip = (t) => status(DOT[stateOf(t)] ?? C.grey, WORDS[stateOf(t)] ?? t.status);
const h1 = (title, sub = '') => `<h1 tabindex="-1" class="text-2xl font-semibold tracking-tight">${title}</h1>${sub ? `<p class="mt-1 text-soft">${sub}</p>` : ''}`;
const section = (title, body) => `<section class="mt-10"><h2 class="mb-1 text-sm text-soft">${title}</h2>${body}</section>`;
const list = (rows, empty = '') => (rows.length ? `<ul class="${C.list}">${rows.join('')}</ul>` : empty ? `<p class="py-3 text-soft">${empty}</p>` : '');
const button = (kind, attrs, text) => `<button type="button" class="${C.btn} ${kind}" ${attrs}>${text}</button>`;
const row = (attrs, title, sub, right = '', below = '') => `<li><div class="flex items-center gap-3"><button type="button" ${attrs} class="${C.row}"><span class="block">${title}</span><span class="${C.sub}">${sub}</span></button>${right}</div>${below}</li>`;
const linkRow = (href, title, sub, right = '') => `<li><a href="${esc(href)}" class="-mx-3 flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 py-3.5 hover:bg-hover"><span class="min-w-0"><span class="block">${title}</span><span class="${C.sub}">${sub}</span></span><span class="flex flex-none items-center gap-2 text-sm text-soft">${right}<span aria-hidden="true">›</span></span></a></li>`;
const out = (url, text, extra = '') => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="${C.a}"${extra}>${text}</a>`;
function fold(key, name, body, open = false) {
  const k = `${S.sel ?? S.view}|${key}`;
  return `<details class="${C.fold}" data-d="${esc(k)}"${(S.det[k] ?? open) ? ' open' : ''}><summary class="${C.summary}"><span>${name}</span><span aria-hidden="true" class="${C.soft}">+</span></summary><div class="pb-4">${body}</div></details>`;
}
const tabs = (items, current) => `<div class="mt-5 flex flex-wrap gap-x-6 border-b border-line text-sm">${items.map((item) => `<a href="${esc(item.href)}" data-tab="${esc(item.id)}"${item.id === current ? ' aria-current="page"' : ''} class="-mb-px flex min-h-11 min-w-11 items-center justify-center border-b-2 ${item.id === current ? C.on : C.off}">${esc(item.text)}</a>`).join('')}</div>`;

function toast(message, bad) {
  const node = document.createElement('div');
  node.className = `${C.toast} ${bad ? C.bad : C.good}`;
  node.textContent = message;
  $('#toasts').appendChild(node);
  setTimeout(() => node.remove(), 6000);
}
async function call(path, body) {
  const response = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  if (response.status === 401) {
    showBox($('#login'), true);
    if (document.activeElement !== $('#l-token')) $('#l-token').focus();
    throw new Error('Sign in first.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'That did not work.');
  return data;
}
const api = (app, rest) => `/api/apps/${encodeURIComponent(app)}/${rest}`;
const VIEW_ONLY = document.body.classList.contains('viewonly');
const previewHref = (app, id) => `/?preview=${encodeURIComponent(app)}/${encodeURIComponent(id)}`;
const previewLink = (app, id, kind, text) => (VIEW_ONLY ? '' : `<a class="${C.btn} ${kind}" data-preview target="_blank" rel="noopener noreferrer" href="${esc(previewHref(app, id))}">${esc(text)}</a>`);

function newErrors(chosen) {
  return shownApps(chosen).flatMap((app) => (S.watch[app.name]?.bugs ?? []).filter((bug) => bug.source === 'errors' && bug.status === 'unresolved' && bug.tickets.length === 0).map((bug) => ({ app: app.name, bug })));
}
function needs(chosen = S.app) {
  const found = visible(chosen).filter((t) => t.status === 'review' || t.status === 'blocked').map((t) => ({ k: t.status === 'review' ? 'ready' : 'blk', t, at: t.updatedAt ?? '' }));
  for (const t of visible(chosen).filter((one) => one.twice)) found.push({ k: 'twice', t, at: '' });
  for (const { app, bug } of newErrors(chosen)) found.push({ k: 'err', app, bug, at: bug.firstSeen ?? bug.lastSeen ?? '' });
  for (const app of shownApps(chosen).filter((one) => one.run?.state === 'stopped')) found.push({ k: 'stopped', app: app.name, run: app.run, at: app.run.endedAt ?? '' });
  return found.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
const needKey = (x) => (x.k === 'err' ? `err:${x.app}:${x.bug.id}` : x.k === 'stopped' ? `stopped:${x.app}` : keyOf(x.t));
function needsCountFor(appName) {
  const tickets = S.tickets.filter((t) => t.app === appName && (t.status === 'review' || t.status === 'blocked' || t.twice)).length;
  const errs = (S.watch[appName]?.bugs ?? []).filter((bug) => bug.source === 'errors' && bug.status === 'unresolved' && bug.tickets.length === 0).length;
  const stopped = S.apps.find((app) => app.name === appName)?.run?.state === 'stopped' ? 1 : 0;
  return tickets + errs + stopped;
}
const twiceText = (t) => (t.twice.length ? `Same number as pull request ${t.twice.map((n) => `#${n}`).join(', ')}` : 'Number already used by another ticket');
function needRow(x) {
  if (x.k === 'err') return linkRow(`#${encodeURIComponent(x.app)}`, esc(x.bug.title), `${esc(titleFor(x.app))} · New error${Number.isFinite(x.bug.count) ? ` · ${plural(x.bug.count, 'event')}` : ''} · no ticket yet`, status(C.red, x.bug.lastSeen ? since(x.bug.lastSeen) : 'New'));
  if (x.k === 'stopped') return linkRow(`#${encodeURIComponent(x.app)}`, `${esc(titleFor(x.app))}: run stopped`, `${esc(x.run.endedReason ?? 'No reason recorded')} · ${plural(x.run.ready, 'ticket')} waiting${x.run.endedAt ? ` · ${esc(since(x.run.endedAt))}` : ''}<code class="mt-1 block text-xs">${esc(x.run.command ?? '')}</code>`, dot(C.red));
  const t = x.t, key = esc(keyOf(t)), app = esc(titleFor(t.app));
  if (x.k === 'twice') return row(`data-open="${key}"`, `${esc(label(t))} · ${esc(t.title)}`, `${app} · Number filed twice · ${t.pr ? `pull request #${esc(t.pr.number)} · ` : ''}${esc(twiceText(t))}`, dot(C.amber));
  const reason = x.k === 'ready' ? [t.verdict ? `Verdict ${t.verdict}` : 'Passed review', t.cost > 0 ? usd(t.cost) : ''] : [t.reason || 'No reason recorded', t.attempts ? `attempt ${t.attempts}` : ''];
  const press = t.decision
    ? `<span class="${C.soft}">${esc(CHOSEN[t.decision.action] ?? t.decision.action)} requested…</span>`
    : `${x.k === 'blk' && !VIEW_ONLY ? button(C.solid, `data-act="retry" data-key="${key}"`, 'Try again') : ''}${t.previewable ? previewLink(t.app, t.id, C.plain, 'Preview') : ''}${button(C.plain, `data-open="${key}"`, 'Open')}`;
  return row(`data-open="${key}"`, esc(t.title), `${app} · ${x.k === 'ready' ? 'Ready to merge' : 'Stuck'} · ${esc(reason.filter(Boolean).join(' · '))}`, dot(x.k === 'ready' ? C.amber : C.red), `<div class="mb-3 flex flex-wrap items-center gap-2">${press}</div>`);
}

function warnings() {
  const level = S.mac?.data?.level;
  return [S.error, S.wf?.disk, S.wf?.ask, level === 'tight' || level === 'critical' ? `Memory of the computer that builds is ${level}.` : ''].filter(Boolean);
}
function workLine(t) {
  const now = nowOf(t), crew = atWork(t), next = crew.length ? [] : atWork(t, 'next');
  const roles = [...new Set((crew.length ? crew : next).map((member) => roleName(memberRole(member))))];
  const time = now?.since ? ago(now.since) : t.updatedAt ? since(t.updatedAt) : '';
  return [titleFor(t.app), time, t.cost > 0 ? usd(t.cost) : '', roles.length ? `${next.length ? 'next: ' : ''}${roles.join(', ')}` : ''].filter(Boolean).map(esc).join(' · ');
}
const waitsOn = (stuck) => (stuck ? `${esc(stuck.text)} · since ${esc(clock(stuck.since))}` : "waiting for GitHub's checks");
const prLink = (pr) => out(pr.url, `#${esc(pr.number)}`);
const prLine = (pr, stuck) => (pr ? `Pull request ${prLink(pr)} · ${waitsOn(stuck)}` : "Waiting for GitHub's checks");
const prRef = (pr) => (pr ? (pr.url ? out(pr.url, `Pull request #${esc(pr.number)}`) : `Pull request #${esc(pr.number)}`) : '');
function homeHtml() {
  const need = needs();
  const running = S.tickets.filter((t) => t.status === 'building' || t.status === 'merging');
  const rows = running.map((t) => row(`data-open="${esc(keyOf(t))}" data-live`, esc(t.title), workLine(t), stateChip(t), t.status === 'merging' ? `<p class="mb-3 ${C.soft}">${prLine(t.pr, t.stuck)}</p>` : ''));
  const paused = S.apps.filter((app) => app.run?.state === 'waiting').map((app) => `<p class="py-3 ${C.soft}">${esc(titleFor(app.name))}: ${esc(waitPhrase(app.run))}</p>`).join('');
  return { head: !S.loaded ? 'Loading…' : need.length ? `${need.length} ${need.length > 1 ? 'things need' : 'thing needs'} you` : 'Nothing needs you', needs: list(need.map(needRow)), now: !S.loaded ? '' : !S.apps.length ? '<p class="py-3">No project has run yet. Run the orchestrator once for a project and it appears here.</p>' : `${list(rows, 'Nothing is being built.')}${paused}` };
}

const WAIT_WORDS = { needed: () => 'Whole result needed', part: (w) => `Only a part needed: ${w.part}`, 'not needed': () => 'Not needed, it is taken out at the next run' };
const waitWord = (w) => (w.coveredBy ? `Not needed, ${w.coveredBy} waits for it already` : (WAIT_WORDS[w.checked]?.(w) ?? 'Not checked yet'));
const waitRow = (w, why) => `<div><b>${esc(w.on)}</b>: ${esc(w.needs ?? 'the ticket does not say what it needs.')}<i>${esc(waitWord(w))}</i>${why && w.reason ? `<span>${esc(w.reason)}</span>` : ''}</div>`;
const neverRow = (t) => (t.neverStarts ? `<div>Can never start: ${esc(t.neverStarts)}</div>` : '');
const waitsOnScreen = (t) => (t.waits?.length ? `<div class="${C.note} ${C.waits}"><b>Waits for</b>${neverRow(t)}${t.waits.map((w) => waitRow(w, true)).join('')}</div>` : '');
const removedWaits = (t) => (t.removed?.length ? `<div class="${C.note} ${C.waits}"><b>No longer waits for</b>${t.removed.map((w) => `<div><b>${esc(w.on)}</b>: ${esc(w.reason)}</div>`).join('')}</div>` : '');
const filedLine = (t) => `<div>Waits for pull request ${prLink(t.pr)}</div>${t.twice ? `<div>${esc(twiceText(t))}</div>` : ''}`;
function longestChain(all) {
  const waits = new Map(all.map((t) => [label(t), t.waitsFor ?? []])), known = new Map();
  const longest = (chains) => chains.reduce((a, b) => (b.length > a.length ? b : a), []);
  const upTo = (id) => {
    if (!known.has(id)) {
      known.set(id, []);
      known.set(id, [...longest((waits.get(id) ?? []).map(upTo)), id]);
    }
    return known.get(id);
  };
  return longest([...waits.keys()].map(upTo));
}
function waitsLine(app) {
  const all = S.tickets.filter((t) => t.app === app.name), open = all.filter((t) => t.status === 'queued' || t.status === 'waiting');
  const held = open.filter((t) => t.waitsFor?.length).length;
  return held ? `<div><b>${esc(titleFor(app.name))}</b>: ${open.length - held} can start now · ${held} wait · longest chain ${longestChain(all).map((id) => `<span>${esc(id)}</span>`).join(' → ')}</div>` : '';
}
function queueReason(t) {
  if (t.status === 'waiting') return 'Idea, not yet a ticket';
  if (t.status === 'paused') return `${pausedText(t)}${t.reason ? ` · ${t.reason}` : ''}`;
  if (t.status === 'proposed') return 'Waits for its pull request';
  if (t.status === 'queued' && (t.held || !t.waits?.length)) return queuedText(t);
  return 'Waits for another ticket';
}
function queueRow(t) {
  const below = t.status === 'proposed' ? filedLine(t) : t.waits?.length ? (neverRow(t) || `<span>Waits for</span>${t.waits.map((w) => waitRow(w)).join('')}`) : '';
  return row(`data-open="${esc(keyOf(t))}"`, esc(t.title), [label(t), many() ? titleFor(t.app) : '', queueReason(t)].filter(Boolean).map(esc).join(' · '), stateChip(t), below ? `<div class="mb-3 ${C.waits}">${below}</div>` : '');
}
function queued() {
  const left = visible().filter((t) => ['queued', 'paused', 'proposed', 'waiting'].includes(t.status)).sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9) || String(a.app).localeCompare(String(b.app)));
  const unplaced = new Set(left.map((t) => `${t.app}/${label(t)}`)), order = [];
  const free = (t) => !t.waitsFor?.some((on) => unplaced.has(`${t.app}/${on}`));
  while (left.length) {
    const next = left.find((t) => t.status === 'queued' && !t.waitsFor?.length) ?? left.find(free) ?? left[0];
    unplaced.delete(`${next.app}/${label(next)}`);
    order.push(...left.splice(left.indexOf(next), 1));
  }
  return order;
}
function projectTabs(seg) {
  if (S.apps.length < 2) return '';
  return tabs([{ id: '', text: 'All', href: `#/${seg}` }, ...[...S.apps].sort((a, b) => a.name.localeCompare(b.name)).map((app) => ({ id: app.name, text: titleFor(app.name), href: `#${encodeURIComponent(app.name)}/${seg}` }))], S.app);
}

const GROUP = { new: 'New', improved: 'Improved', fixed: 'Fixed' };
const factLine = (t) => [t.change ? `Release notes: ${GROUP[t.change]}` : '', t.models?.length ? t.models.join('; ') : ''].filter(Boolean).map(esc).join(' · ');
const entryText = (log) => [log.sentence, ...log.decided.map((line) => `• ${line}`)].map(esc).join('<br>');
function ticketLine(t) {
  const facts = [label(t), titleFor(t.app), t.attempts ? plural(t.attempts, 'try').replace('trys', 'tries') : '', t.updatedAt ? when(t.updatedAt) : '', t.cost > 0 ? usd(t.cost) : '', t.status === 'paused' ? lowerFirst(pausedText(t)) : '', t.decision ? `${CHOSEN[t.decision.action] ?? ''} requested` : ''];
  return `${facts.filter(Boolean).map(esc).join(' · ')}${t.log ? `<span class="block">${entryText(t.log)}</span><span class="block">${factLine(t)}${t.pr ? ` · Pull request #${esc(t.pr.number)}` : ''}</span>` : ''}`;
}
function foundHtml() {
  if (!S.loaded) return '<p class="py-4 text-soft">Loading…</p>';
  const all = [...visible()].sort((a, b) => ORDER[a.status] - ORDER[b.status] || String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
  const want = S.find.trim().toLowerCase();
  const hits = all.filter((t) => `${label(t)} ${t.title} ${titleFor(t.app)}`.toLowerCase().includes(want));
  const pull = (t) => (t.status === 'merging' && t.pr ? `<p class="mb-3 ${C.soft}">${prLine(t.pr, t.stuck)}</p>` : '');
  return list(hits.map((t) => row(`data-open="${esc(keyOf(t))}"`, esc(t.title), ticketLine(t), stateChip(t), pull(t))), all.length ? 'No ticket matches.' : 'No tickets yet.');
}

const HEALTH = { up: 'up', down: 'down', pending: 'not sure yet', maintenance: 'in maintenance', unknown: 'no checks yet' };
const HEALTH_DOT = { up: C.green, down: C.red };
const percent = (value) => (typeof value === 'number' ? `${(value * 100).toFixed(value >= 0.9995 ? 0 : 2)}%` : '–');
function overall(monitors) {
  for (const word of ['down', 'pending', 'maintenance', 'up']) if (monitors.some((monitor) => monitor.status === word)) return word;
  return 'unknown';
}
function appHealth(appName) {
  const report = S.watch[appName];
  if (!report) return status(C.grey, 'Reading…');
  const open = report.bugs.filter((bug) => bug.open).length;
  const errors = open ? status(C.red, plural(open, 'error')) : '';
  if (report.uptime.state === 'unset') return errors || status(C.grey, 'Not watched');
  if (report.uptime.state !== 'ok' || !report.uptime.monitors.length) return `${errors}${status(C.grey, 'Uptime not readable')}`;
  const word = overall(report.uptime.monitors);
  return `${errors}${status(HEALTH_DOT[word] ?? C.grey, word === 'up' ? (open ? 'Up' : 'Fine') : capital(HEALTH[word]))}`;
}
function projectState(app) {
  const need = needsCountFor(app.name);
  const state = app.run?.state === 'waiting' ? waitPhrase(app.run) : app.now.length ? `${app.now.length} being built` : app.run?.state === 'stopped' ? 'Run stopped' : 'Nothing being built';
  return `${esc(state)}${need ? ` · ${need} ${need > 1 ? 'need' : 'needs'} you` : ''}`;
}
function projectsHtml() {
  if (!S.loaded) return '<p class="py-3 text-soft">Loading…</p>';
  return list([...S.apps].sort((a, b) => a.name.localeCompare(b.name)).map((app) => linkRow(`#${encodeURIComponent(app.name)}`, esc(titleFor(app.name)), projectState(app), appHealth(app.name))), 'No project has run yet.');
}
function uptimeBlock(report) {
  const up = report.uptime, live = report.liveCheck;
  const liveNote = live.state === 'ok' && live.lastRun ? `<p>The hourly live check last ran ${esc(since(live.lastRun.at))} (${esc(live.lastRun.result)}). It found the app ${live.down ? 'unreachable' : 'answering'}${live.streak ? `, with ${live.streak} failed check(s) in a row` : ''}.</p>` : '';
  if (up.state === 'unset') return `<p><b>Uptime not watched yet.</b> No uptime check is connected to this project. Start Uptime Kuma, make a status page holding this app's monitor, then add <code>"uptime": { "url": "http://127.0.0.1:3011", "statusPage": "&lt;slug&gt;" }</code> to <code>${esc(report.settings.file)}</code>. See sensors/uptime-kuma/README.md.</p>${liveNote || '<p>The hourly live check has not run for this project either.</p>'}`;
  if (up.state === 'unreachable') return `<p><b>Uptime check not answering.</b> Uptime Kuma did not answer: ${esc(up.message)}. Is its container running, and does the status page exist?</p>${liveNote}`;
  if (up.monitors.length === 0) return "<p>The status page has no monitors on it. Add this app's monitor to it in Uptime Kuma.</p>";
  return up.monitors.map((monitor) => {
    const stamp = monitor.since ? ` since ${esc(when(monitor.since))}` : monitor.sameSince ? ` for every check since ${esc(when(monitor.sameSince))}` : '';
    const down = monitor.history.filter((beat) => beat.status === 'down').length;
    const checks = monitor.history.length ? `<div class="mt-2 flex h-4 gap-px" role="img" aria-label="Last ${monitor.history.length} checks: ${down} down">${monitor.history.map((beat) => `<span class="min-w-0 flex-1 ${HEALTH_DOT[beat.status] ?? C.grey}"></span>`).join('')}</div><p class="${C.soft}">Last ${monitor.history.length} checks, ${down} down, from ${esc(when(monitor.history[0].at))}</p>` : '';
    return `<div class="py-3"><div class="flex items-center justify-between gap-4"><b>${esc(monitor.name)}</b>${status(HEALTH_DOT[monitor.status] ?? C.grey, `${capital(HEALTH[monitor.status] ?? monitor.status)}`)}</div><p class="${C.soft}">${capital(HEALTH[monitor.status] ?? monitor.status)}${stamp} · checked ${esc(since(monitor.checkedAt))}</p><p class="${C.soft}">Uptime ${percent(monitor.uptime.day)} 24 h · ${percent(monitor.uptime.week)} 7 days · ${percent(monitor.uptime.month)} 30 days</p>${checks}</div>`;
  }).join('') + liveNote;
}
function errorsNote(report) {
  const errors = report.errors, ran = errors.lastRun ? ` The error sensor last ran ${esc(since(errors.lastRun.at))} (${esc(errors.lastRun.result)}).` : '';
  if (errors.state === 'unset') return `<p>No error tracker is connected to this project, so only errors that already became tickets are listed. Add <code>"errors": { "url": "http://127.0.0.1:8000", "org": "&lt;org&gt;", "project": "&lt;project&gt;" }</code> to <code>${esc(report.settings.file)}</code>. See sensors/glitchtip/README.md.${ran}</p>`;
  if (errors.state === 'no-token') return `<p>The error tracker is set up, but mission control has no token to read it. Put <code>ACHENTIC_GLITCHTIP_TOKEN</code> in <code>~/.achentic/env</code> for the user that runs mission control, then restart it.${ran}</p>`;
  if (errors.state === 'unreachable') return `<p>GlitchTip did not answer: ${esc(errors.message)}. Only errors that already became tickets are listed.${ran}</p>`;
  return ran ? `<p class="${C.soft}">${ran.trim()}</p>` : '';
}
function bugRows(bugs, app) {
  return list(bugs.map((bug) => {
    const seen = bug.lastSeen ? `last seen ${when(bug.lastSeen)}` : bug.firstSeen ? `first seen ${when(bug.firstSeen)}` : '';
    const facts = [Number.isFinite(bug.count) ? `${bug.count}×` : '', bug.source === 'live' ? 'live check' : 'error tracker', bug.shortId, bug.status, bug.open ? '' : 'closed', seen].filter(Boolean).join(' · ');
    const tickets = bug.tickets.length ? bug.tickets.map((item) => button(C.plain, `data-open="${esc(`${app}/${item.id}`)}"`, `${esc(item.id)} · ${esc(WORDS[item.status] ?? item.status)}`)).join('') : `<span class="${C.soft}">No ticket</span>`;
    return `<li class="py-3"><span class="block">${esc(bug.title)}</span>${bug.where ? `<span class="${C.sub}">${esc(bug.where)}</span>` : ''}<span class="${C.sub}">${esc(facts)}</span><div class="mt-1 flex flex-wrap items-center gap-3">${bug.link ? out(bug.link, 'Open in GlitchTip') : ''}${tickets}</div></li>`;
  }), 'No bugs or errors recorded for this project.');
}
function releaseBlock({ version, deploys, unknown, waiting }) {
  const takenBack = waiting.filter((one) => one.takenBack), fresh = waiting.filter((one) => !one.takenBack), count = fresh.length;
  const names = (all) => (all.length ? `<ul class="list-disc pl-5 ${C.soft}">${all.map((one) => `<li>${esc(one.name)}</li>`).join('')}</ul>` : '');
  const head = unknown ? `<p><b>It is not known what is live</b></p><p>${esc(unknown)}</p>` : version ? `<p><b>${esc(version)}</b> ${deploys ? 'is live' : 'released'}</p>` : '<p>No version yet</p>';
  const waits = version || unknown ? (count ? `${plural(count, 'change')} waiting for the next release` : `Nothing ${takenBack.length ? 'new ' : ''}waits for the next release`) : (count ? `${plural(count, 'change')} merged so far` : 'Nothing merged yet');
  return `${head}<p>${waits}</p>${names(fresh)}${takenBack.length ? `<p><b>${plural(takenBack.length, 'change')} taken back</b></p>${names(takenBack)}` : ''}`;
}
function developmentBlock({ url, up, ticket, commit, note }) {
  const at = ticket ? ` at <b>${esc(ticket)}</b>` : commit ? ` at <b>${esc(commit.slice(0, 7))}</b>` : '';
  return `<p>${up ? 'Up' : 'Down'}${at}</p>${note ? `<p>${esc(note)}</p>` : ''}<p>${out(url, 'Open the development copy', ' data-development')}</p>`;
}
const TOTAL_TIP = 'What these runs would cost at list prices, as Claude reports it.';
const facts = (rows) => `<dl class="${C.list}">${rows.map(([name, value]) => `<div class="flex justify-between gap-4 py-2.5"><dt>${name}</dt><dd class="text-right ${C.soft}">${value}</dd></div>`).join('')}</dl>`;
const moneyRows = (apps) => {
  const sum = (pick) => apps.reduce((total, app) => total + pick(app), 0);
  return [['Cost today', `${usd(sum((a) => a.today.usd))} · ${plural(sum((a) => a.today.runs), 'run')}`], ['Cost, last 7 days', `${usd(sum((a) => a.week.usd))} · ${plural(sum((a) => a.week.runs), 'run')}`], ['Cost in total', `${usd(sum((a) => a.total.usd))} · ${plural(sum((a) => a.total.runs), 'run')}`]];
};
function projectBody(app) {
  const report = S.watch[app.name];
  const health = report ? `${report.settings.broken ? `<p><code>${esc(report.settings.file)}</code> is not valid JSON, so the uptime check and the error tracker are not read.</p>` : ''}${uptimeBlock(report)}` : '<p>Reading the uptime check and the error tracker…</p>';
  const own = S.tickets.filter((t) => t.app === app.name && t.status !== 'rejected');
  const perPhase = PH.map((name, i) => [name, own.filter((t) => t.phase === i).length]).filter(([, n]) => n);
  const days = app.days.map((d) => [esc(d.date), `${usd(d.usd)} · ${plural(d.runs, 'run')}`]);
  const tickets = `<p>${perPhase.map(([name, n]) => `${name} ${n}`).join(' · ') || 'No tickets yet.'}</p><p class="${C.soft}">${app.now.length} running · ${needsCountFor(app.name)} need you${app.run?.state === 'waiting' ? ` · ${esc(waitPhrase(app.run))}` : ''}</p><p><a class="${C.a}" href="#${encodeURIComponent(app.name)}/tickets">All tickets of this project</a></p>`;
  let errors = '';
  if (report) {
    const open = report.bugs.filter((bug) => bug.open).length;
    const sorted = [...report.bugs].sort((a, b) => String(b.lastSeen ?? b.firstSeen ?? '').localeCompare(String(a.lastSeen ?? a.firstSeen ?? '')));
    const all = S.ovErr.has(app.name);
    errors = section('Errors', `${errorsNote(report)}<p><b>${open}</b> open</p>${bugRows(all ? sorted : sorted.slice(0, 3), app.name)}${sorted.length > 3 ? `<button type="button" class="${C.quiet}" data-ov-err="${esc(app.name)}">${all ? 'Show fewer' : 'All errors'}</button>` : ''}`);
  }
  return `${section('App', health)}${errors}${section('Version', releaseBlock(app.release))}${app.development ? section('Development copy', developmentBlock(app.development)) : ''}${section('Cost', `${facts(moneyRows([app]))}${fold('days', 'Day by day', facts(days))}<p class="${C.soft}">${TOTAL_TIP}</p>`)}${section('Tickets', tickets)}`;
}

function limitRow(name, title, text, note, presses = '') {
  return `<li class="flex flex-wrap items-center justify-between gap-2 py-2.5" data-row="${esc(name)}"><div class="min-w-0"><b class="font-medium">${esc(title)}</b><span class="${C.sub}">${esc(text)}</span>${note ? `<span class="${C.sub}">${esc(note)}</span>` : ''}</div>${VIEW_ONLY ? '' : presses}</li>`;
}
function projectPresses(one) {
  const press = (step, sign, word, off) => `<button type="button" class="size-11 rounded-lg text-xl hover:bg-hover disabled:opacity-30" data-limit="${esc(one.name)}" data-step="${step}" aria-label="${word}: ${esc(one.title)}"${off ? ' disabled' : ''}>${sign}</button>`;
  return `<div class="flex flex-none">${press(-1, '−', 'Fewer', one.cap <= 0)}${press(1, '+', 'More', S.limits.total.set && S.limits.total.value === 0)}</div>`;
}
function pickRow(one) {
  const others = S.limits.projects.filter((other) => other.name !== one.name && other.cap > 0);
  const press = (from, text) => button(C.plain, `data-to="${esc(one.name)}" data-from="${esc(from)}"`, esc(text));
  const ask = others.length ? `All agents are given out. Which project gives one to ${one.title}?` : 'No other project has an agent to give.';
  return `<li class="flex flex-wrap items-center gap-2 py-2.5" data-row="pick"><b class="w-full font-medium">${esc(ask)}</b>${others.map((other) => press(other.name, `${other.title} (${other.cap})`)).join('')}${press('', 'Cancel')}</li>`;
}
function renderWorkers() {
  if (!S.limits || S.view !== 'settings') return;
  const { total, projects, notice } = S.limits;
  const paused = total.set && total.value === 0;
  const all = total.set ? `${total.given} of ${total.value} given out · ${total.busy} working` : `${plural(total.busy, 'agent')} working, no total yet`;
  const rows = [limitRow('total', total.set ? 'All projects · total set by Achentic' : 'All projects', all, paused ? 'Paused: the total is 0' : '')];
  if (notice) rows.unshift(limitRow('notice', 'Your numbers were changed', notice, '', button(C.plain, 'data-seen', 'OK')));
  for (const one of projects) {
    const note = one.paused ? "Paused: this project's cap is 0" : paused ? 'Paused: the total is 0' : '';
    rows.push(limitRow(one.name, one.title, `${plural(one.cap, 'agent')} · ${one.working} working`, note, projectPresses(one)));
    if (S.giveTo === one.name && !VIEW_ONLY) rows.push(pickRow(one));
  }
  const focused = document.activeElement?.dataset;
  const again = focused?.limit ? `#wlist [data-limit="${CSS.escape(focused.limit)}"][data-step="${focused.step}"]` : '';
  if (put('#wlist', list(rows)) && again) $(again)?.focus();
}
function totsHtml(wf) {
  const waiting = shownApps().filter((app) => app.run?.state === 'waiting');
  if (waiting.length) return esc(waiting.map((app) => `${many() ? `${titleFor(app.name)}: ` : ''}${waitPhrase(app.run)}`).join(' · '));
  const running = S.tickets.filter((t) => t.status === 'building').length;
  const hand = wf.byHand?.working > 0 ? ` · ${wf.byHand.working} by hand on ${esc(wf.byHand.machines.map((machine) => machine.name).join(', '))}` : '';
  return `${plural(running, 'ticket')} running${hand}`;
}
function censusHtml() {
  const wf = S.wf;
  if (!wf) return '<p class="py-3 text-soft">Loading…</p>';
  const rows = wf.roles.map((role) => {
    const on = role.tickets.map((t) => (S.apps.length > 1 ? `${titleFor(t.app)} ${label(t)}` : label(t)));
    const most = Math.max(0, ...(wf.history ?? []).map((sample) => sample.roles?.[role.id] ?? 0));
    return `<li class="flex justify-between gap-4 py-2.5" data-role="${esc(role.id)}"><span>${esc(role.name)}<span class="${C.sub}">${on.length ? `on ${esc(on.join(', '))}` : 'on nothing'}${most ? ` · most lately ${most}` : ''}</span></span><b class="font-medium tabular-nums">${role.working}</b></li>`;
  });
  return `<p><b>${wf.total}</b> working · ${totsHtml(wf)}</p>${fold('roles', 'By role', `${list(rows)}<p class="${C.soft}">Roles are inferred from what each agent touches.</p>`)}`;
}
function sessionRow(one) {
  const busy = one.helpers.filter((helper) => helper.state === 'working');
  return `<li class="py-2"><b>${esc(one.project || 'Unknown folder')}</b> <span class="${C.soft}">${one.state === 'working' ? 'working' : `idle, last active ${esc(since(one.lastAt))}`}${one.model ? ` · ${esc(one.model)}` : ''}</span>${one.title ? `<div>${esc(one.title)}</div>` : ''}${one.last ? `<div class="${C.soft}">${esc(since(one.last.at))} › ${esc(one.last.tool)} ${esc(one.last.text)}</div>` : ''}${busy.map((helper) => `<div class="${C.soft}">helper · ${esc(helper.kind)}: ${esc(helper.description)}${helper.last ? ` › ${esc(helper.last.tool)} ${esc(helper.last.text)}` : ''}</div>`).join('')}</li>`;
}
function machinesHtml() {
  if (!S.loaded) return '<p>Loading…</p>';
  if (!S.machines.length) return `<p>No other machine reports here yet. Copy <code>mission-control/reporter.mjs</code> to that machine and run <code>node reporter.mjs ${esc(location.origin)}</code>. It sends what Claude Code is doing there every five seconds.</p>`;
  return S.machines.map((machine) => `<div class="py-2"><b>${esc(machine.name)}</b> <span class="${C.soft}">${machine.online ? `online · ${plural(machine.working, 'session')} working, ${plural(machine.helpers, 'helper agent')} at work, ${plural(machine.sessions.length - machine.working, 'session')} idle` : `not reporting · last heard from ${esc(since(machine.seenAt))}. The reporter there has stopped or cannot reach this page.`}</span>${machine.online && !machine.sessions.length ? `<div class="${C.soft}">No Claude Code session has been active there in the last 30 minutes.</div>` : ''}${list([...machine.sessions].sort((a, b) => (a.state === b.state ? 0 : a.state === 'working' ? -1 : 1)).map(sessionRow))}</div>`).join('');
}
const stepRow = (step) => `<li class="flex gap-3 py-1"><time class="flex-none text-soft">${esc(clock(step.at))}</time><span class="min-w-0"><b class="font-medium">${esc(step.who)}</b> ${esc(step.text)}</span></li>`;
const stepList = (steps) => (steps?.length ? `<ol class="steps text-sm">${steps.map(stepRow).join('')}</ol>` : `<p class="${C.soft}">No steps yet.</p>`);
function activityHtml() {
  if (!S.loaded) return '<p>Loading…</p>';
  const running = S.apps.flatMap((app) => app.now.map((now) => ({ app, now })));
  const lines = S.apps.flatMap((app) => [app.lastLine, ...(app.sensors ?? [])].filter(Boolean).map((line) => ({ app: app.name, ...line })));
  const unique = [...new Map(lines.map((line) => [`${line.app}|${line.at}|${line.text}`, line])).values()].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);
  const rows = running.map(({ app, now }) => `<div class="py-2"><button type="button" class="${C.quiet} font-medium" data-open="${esc(`${app.name}/${now.ticket}`)}" data-live>${esc(now.ticket)}</button> <span class="${C.soft}">${esc(now.phase)} in ${esc(titleFor(app.name))} · running ${esc(ago(now.since))}</span><div class="${C.soft}">${esc(now.step)}</div>${now.log?.length ? stepList(now.log) : ''}</div>`).join('');
  return `${rows || '<p>Nothing is running.</p>'}${unique.map((line) => `<p class="${C.soft}">${esc(when(line.at))} · ${many() ? `<b>${esc(titleFor(line.app))}</b> ` : ''}${esc(line.text)}</p>`).join('')}`;
}

const MAC_STALE_MS = 15000;
const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;
const lasted = (ms) => ms < 60000 ? 'under a minute' : ms < 3600000 ? `${Math.floor(ms / 60000)} min` : `${Math.floor(ms / 3600000)} h ${Math.floor(ms % 3600000 / 60000)} min`;
function macAgents(app) {
  return S.tickets.filter((t) => t.app === app).flatMap((t) => t.crew ?? []).filter((member) => member.state === 'working' && !member.auto).length;
}
const macRows = (rows) => facts(rows.map(([name, value]) => [esc(name), esc(value)]));
function macDetails(data, fresh) {
  if (!data?.at) return '<p>No reading has arrived yet.</p>';
  const now = [['Memory in use', `${gb(data.used)} of ${gb(data.total)}`], ['Moved to the disk', data.swapped == null ? 'not known' : gb(data.swapped)], ['Processor busy', data.cpu == null ? 'not known' : `${data.cpu}%`], ['Free on the disk', `${data.disk} GB`]];
  if (fresh && data.since) now.push([`${capital(data.level)} since`, when(data.since)]);
  const builds = data.builds.map((build) => [`Building ${titleFor(build.app)} · ${plural(macAgents(build.app), 'agent')} at work`, gb(build.bytes)]);
  const uses = [...builds, ...data.programs.map((program) => [program.name, gb(program.bytes)]), ['The rest: system, compressed and smaller programs', gb(data.rest)], ['Total in use', gb(data.used)]];
  const past = [...data.history].reverse().map((one) => [`${capital(one.level)} from ${when(one.from)} · ${plural(one.tickets, 'ticket')} being built`, lasted(Date.parse(one.to) - Date.parse(one.from))]);
  return `${fresh ? '' : `<p><b>No reading since ${esc(clock(data.at))}.</b> What follows is what was read then.</p>`}${macRows(now)}<h3 class="mt-4 text-sm text-soft">What uses the memory</h3>${data.programs.length ? '' : '<p>The list of programs could not be read.</p>'}${macRows(uses)}<h3 class="mt-4 text-sm text-soft">Tight or critical in the last 24 hours</h3>${past.length ? macRows(past) : `<p>${data.level === null ? 'This system gives no judgement, so none is recorded.' : 'Never.'}</p>`}`;
}
const MAC_DOT = { fine: C.green, tight: C.amber, critical: C.red };
function renderMac() {
  const data = S.mac?.data, chip = $('#bmac');
  if (!chip) return;
  const fresh = Boolean(data?.at) && data.age + performance.now() - S.mac.got <= MAC_STALE_MS;
  const level = fresh && data.level ? data.level : 'none';
  const word = !data?.at ? 'No reading' : !fresh ? `No reading since ${clock(data.at)}` : data.level ?? `${(data.used / 1024 ** 3).toFixed(1)} of ${gb(data.total)}`;
  chip.dataset.level = level;
  setH(chip, `<span class="flex items-center gap-2">${dot(MAC_DOT[level] ?? C.grey)}<span>${fresh ? 'Memory ' : ''}${esc(word)}</span></span><span aria-hidden="true" class="${C.soft}">+</span>`);
  if (S.det['settings|mac']) put('#mbody', macDetails(data, fresh));
}
let macAsking = false;
async function pollMac() {
  if (macAsking) return;
  macAsking = true;
  const asked = performance.now();
  try {
    S.mac = { data: await call('/api/memory'), got: asked };
  } catch {
  } finally {
    macAsking = false;
    renderMac();
  }
}

const VIEWS = { overview: 'home', home: 'home', queue: 'queue', tickets: 'tickets', projects: 'projects', settings: 'settings', workers: 'settings' };
const PAGES = {
  home: {
    nav: 'home', seg: 'overview',
    frame: () => `<div id="htitle"></div><div id="nyl" class="mt-4"></div>${section('Building now', '<div id="now"></div>')}`,
    fill: () => {
      const home = homeHtml();
      put('#htitle', h1(home.head));
      put('#nyl', home.needs);
      put('#now', home.now);
    },
  },
  queue: {
    nav: 'queue', seg: 'queue',
    frame: () => `${h1('Queue')}<div id="tabs"></div><div id="waits" class="mt-3 ${C.soft}"></div><div id="qlist" class="mt-2"></div><a id="alltickets" class="${C.quiet} mt-6">All tickets</a>`,
    fill: () => {
      put('#tabs', projectTabs('queue'));
      put('#waits', shownApps().map(waitsLine).join(''));
      put('#qlist', S.loaded ? list(queued().map(queueRow), 'Nothing is waiting.') : '<p class="py-3 text-soft">Loading…</p>');
      $('#alltickets').href = `#${encodeURIComponent(S.app)}/tickets`;
    },
  },
  tickets: {
    nav: 'queue', seg: 'tickets',
    frame: () => `<a href="#${encodeURIComponent(S.app)}/queue" class="${C.quiet} mb-3">‹ Queue</a>${h1('All tickets')}<div id="tabs"></div><label class="sr-only" for="find">Search tickets</label><input id="find" type="search" placeholder="Search" value="${esc(S.find)}" class="${C.field} h-11"><div id="found" class="mt-3"></div>`,
    fill: () => {
      put('#tabs', projectTabs('tickets'));
      put('#found', foundHtml());
    },
  },
  projects: {
    nav: 'projects', seg: 'projects',
    frame: () => `${h1('Projects')}<div id="plist" class="mt-4"></div>`,
    fill: () => put('#plist', projectsHtml()),
  },
  project: {
    nav: 'projects', seg: '',
    frame: () => `<a href="#/projects" class="${C.quiet} mb-3">‹ Projects</a><div id="phead"></div><div id="pbody"></div>`,
    fill: () => {
      const app = S.apps.find((one) => one.name === S.app);
      put('#phead', h1(esc(titleFor(S.app)), app?.release.version ? `${esc(app.release.version)} is ${app.release.deploys ? 'live' : 'released'}` : ''));
      put('#pbody', app ? projectBody(app) : '<p class="py-3 text-soft">Loading…</p>');
    },
  },
  settings: {
    nav: 'settings', seg: 'settings',
    frame: () => `${h1('Settings')}${section('Agent limits', '<div id="wlist"></div>')}${section('Agents at work', '<div id="census"></div>')}${section('Claude plan', '<div id="plan"></div>')}${section('This machine', `<div id="machine"></div><details class="${C.fold}" data-d="settings|mac"${S.det['settings|mac'] ? ' open' : ''}><summary id="bmac" class="${C.summary}"></summary><div id="mbody" class="pb-4"></div></details>`)}${section('Other machines', '<div id="ovmachines"></div>')}${section('More', '<div id="activity"></div>')}`,
    fill: () => {
      const limited = S.apps.find((app) => app.run?.state === 'waiting' && app.run.reason === 'account limit');
      put('#plan', `<p class="py-3">${!S.loaded ? 'Loading…' : limited ?`No room for more work. It starts again ${esc(when(limited.run.until))}.` : "No run is held by the plan's limit."}</p>`);
      renderWorkers();
      put('#census', censusHtml());
      put('#machine', S.loaded ? facts([['Disk', S.wf?.free === undefined ? 'not known' : `${esc(S.wf.free)} GB free`], ...moneyRows(S.apps)]) : '<p>Loading…</p>');
      renderMac();
      put('#ovmachines', machinesHtml());
      put('#activity', fold('activity', 'Activity', activityHtml()));
    },
  },
};
const NAV = [['home', 'Home', '#/'], ['queue', 'Queue', '#/queue'], ['projects', 'Projects', '#/projects'], ['settings', 'Settings', '#/settings']];
function navHtml() {
  const on = PAGES[S.view]?.nav;
  return NAV.map(([id, text, href]) => `<a href="${href}" data-nav="${id}"${id === on ? ' aria-current="page"' : ''} class="flex min-h-14 min-w-11 items-center justify-center px-3 sm:min-h-11 sm:px-0 ${id === on ? C.strong : C.off}">${text}</a>`).join('');
}
function settleRoute() {
  if (!S.loaded || !S.app || S.apps.some((app) => app.name === S.app)) return;
  if (S.view === 'project') showPage('projects', '');
  else S.app = '';
}
function renderAll() {
  settleRoute();
  put('#warn', (S.view === 'home' ? warnings() : [S.error].filter(Boolean)).map((text) => `<p class="mb-4 flex items-baseline gap-2">${dot(C.amber)}<span>${esc(text)}</span></p>`).join(''));
  PAGES[S.view]?.fill();
}

function file(key, name, text) {
  return text ? fold(key, esc(name), `<pre class="${C.pre}">${esc(text)}</pre>`) : '';
}
function longBlock(key, name, text) {
  if (!text) return '';
  const lines = text.split('\n'), k = `${S.sel}|long-${key}`, open = S.det[k] ?? false, fits = lines.length <= 12;
  const shown = fits || open ? text : lines.slice(0, 12).join('\n');
  return `<p class="${C.soft}">${esc(name)}</p><pre class="${C.long}">${esc(shown)}</pre>${fits ? '' : `<button type="button" class="${C.quiet}" data-long="${esc(k)}">${open ? 'Show less' : 'Show all'}</button>`}`;
}
function checks(found) {
  if (!found) return '';
  const mark = { pass: '✓ pass', fail: '✗ fail', na: '– n.a.', missing: '? not reported' };
  return `<p class="${C.soft}">Review checklist${found.verdict ? ` · ${esc(found.verdict)}` : ''}</p><table class="checklist w-full text-sm">${found.rows.map((line) => `<tr class="border-t border-line ${esc(line.state)}"><td class="py-2 pr-3">${esc(line.label)}<div class="${C.soft}">${esc(line.reason)}</div></td><td class="py-2 text-right align-top whitespace-nowrap">${mark[line.state] ?? esc(line.state)}</td></tr>`).join('')}</table><p class="${C.soft}">${esc(found.spent)}</p>`;
}
function runName(run) {
  if (run.role === 'researcher') return `${capital(String(run.lens ?? '').replace(/-/g, ' '))} researcher`;
  return { builder: 'Builder', verifier: 'Verifier', judge: 'Arena judge' }[run.role] ?? run.role;
}
const runFacts = (run) => [run.round ?? `attempt ${run.attempt}`, run.model, run.effort && `${run.effort} effort`, run.wallMs ? `${Math.round(run.wallMs / 60000) || 1} min` : '', usd(run.costUsd), when(run.at)].filter(Boolean).join(' · ');
function arenaStory(arena) {
  if (!arena) return '';
  const head = `<p>${arena.winner ? `The arena decided: <b>${esc(arena.winner)}</b>` : arena.proposals.length ? 'The arena reached no decision; the builder chose among the proposals.' : 'The arena is at work, or was skipped.'} ${esc(runTotals(arena.runs))}</p>`;
  const papers = arena.proposals.map((entry) => file(`arena-${entry.lens}`, `${entry.lens} proposal`, entry.proposal) + (entry.critique ? file(`arena-${entry.lens}-critique`, `${entry.lens} critique and revised proposal`, entry.critique) : '')).join('');
  return head + file('arena-decision', 'arena decision', arena.decision) + file('arena-record', 'decision record (ADR)', arena.record) + papers + arena.runs.map(agentCard).join('');
}
function agentCard(run, index) {
  const act = run.activity, id = `${run.role}-${run.attempt}-${index}`;
  const kv = (name, text) => (text ? `<p class="${C.soft}">${name}: ${text}</p>` : '');
  const tools = (counts) => esc(Object.entries(counts ?? {}).map(([tool, n]) => `${tool} ${n}`).join(' · '));
  const helpers = act?.subagents?.length ? `<p class="${C.soft}">Helper agents it started: ${act.subagents.length}</p><ul class="list-disc pl-5 ${C.soft}">${act.subagents.map((agent) => `<li><b>${esc(agent.description || agent.kind)}</b> · ${esc(agent.model ?? 'same model')}${agent.endedAt ? ` · ${esc(span(agent.startedAt, agent.endedAt))}` : ''}${Object.keys(agent.tools ?? {}).length ? `<br>${tools(agent.tools)}${agent.files?.length ? ` · wrote ${agent.files.length} file(s)` : ''}` : ''}</li>`).join('')}</ul>` : '';
  const logKey = `${run.role}:${run.attempt}`, shown = S.runLog[`${S.sel}|${logKey}`];
  const log = `<button type="button" class="${C.quiet}" data-showlog="${esc(logKey)}">${shown ? 'Hide log' : 'Show log'}</button>${shown ? `<div class="max-h-60 overflow-y-auto">${stepList(shown)}</div>` : ''}`;
  return `<div class="agent py-3"><p><b class="font-medium">${esc(runName(run))}</b>${run.verdict ? ` · ${esc(run.verdict)}` : ''}${run.ok === false ? ' · failed' : ''}</p><p class="${C.soft}">${esc(runFacts(run))}</p>${act ? kv('skills', esc((act.skills ?? []).join(', '))) + kv('tools', tools(act.tools)) + kv('files', esc((act.files ?? []).join(', '))) : `<p class="${C.soft}">No detailed record of this run was found on this machine.</p>`}${helpers}${act?.commands?.length ? file(`cmd-${id}`, `Commands it ran (${act.commands.length})`, act.commands.map((command) => `${clock(command.at)}  ${command.text}`).join('\n')) : ''}${run.report ? file(`rep-${id}`, run.role === 'builder' ? 'Its report' : 'Its verdict, in full', run.report) : ''}${log}</div>`;
}
function runTotals(runs) {
  if (!runs?.length) return '';
  const ms = runs.reduce((total, run) => total + (run.wallMs ?? 0), 0), cost = runs.reduce((total, run) => total + (run.costUsd ?? 0), 0);
  return [ms ? `${Math.round(ms / 60000) || 1} min` : '', cost ? usd(cost) : ''].filter(Boolean).join(' · ');
}
function story(t) {
  const p = t.phases, over = t.status === 'merged' || t.status === 'done';
  const state = (i) => (over || i < t.phase ? 'done' : i === t.phase ? (t.status === 'blocked' ? 'stopped here' : t.status === 'building' || t.status === 'merging' ? 'in progress' : 'next') : '');
  const part = (i, extra, body) => {
    const skills = t.skills?.[PH[i]] ?? [];
    return fold(`phase-${i}`, `<span>${PH[i]}</span> <span class="${C.soft}">${[state(i), extra].filter(Boolean).map(esc).join(' · ')}</span>`, `${skills.length ? `<p class="${C.soft}">pstack used here: ${esc(skills.join(', '))}</p>` : ''}${body}`);
  };
  const q = (text) => `<p class="${C.soft}">${esc(text)}</p>`;
  const parts = [part(0, '', `${q(`Asked for by: ${p.Plan?.origin ?? 'unknown'}.${t.status === 'waiting' ? ' The orchestrator gives it a number and starts at its next run.' : ''}`)}${longBlock('ticket', 'ticket.md', p.Plan?.text)}`)];
  if (p.Design) parts.push(part(1, '', arenaStory(p.Design.arena) + (p.Design.note ? longBlock('design', 'design.md', p.Design.note) : q(t.phase > 1 ? 'No design note was saved for this ticket (it was built before notes were required).' : 'The builder writes its design note here before it changes any code.'))));
  if (p.Build) parts.push(part(2, runTotals(p.Build.runs), p.Build.runs.map(agentCard).join('') + longBlock('report', 'report.md', p.Build.note) + (p.Build.changed.length ? file('changed', `Files changed (${Math.max(0, p.Build.changed.length - 1)})`, p.Build.changed.join('\n')) : '') + (p.Build.runs.length === 0 && !p.Build.note ? q('Nothing built yet.') : '')));
  if (p.Test) parts.push(part(3, runTotals(p.Test.runs), checks(p.Test.checklist) + file('gates', 'gates.txt', p.Test.gates) + file('check', 'check.txt', p.Test.check) + p.Test.runs.map(agentCard).join('') + longBlock('verdict', 'verdict.md', p.Test.verdict) + (!p.Test.gates && !p.Test.verdict && p.Test.runs.length === 0 ? q("Gates, the project's check and the second agent's verdict land here.") : '')));
  if (p.Deploy) parts.push(part(4, '', (p.Deploy.merged ? `<p>Merged ${esc(when(p.Deploy.merged.at))} as ${esc(p.Deploy.merged.commit)} ${esc(p.Deploy.merged.subject)}</p>` : t.status === 'merging' ? `<p>${prLine(t.pr, t.stuck)}</p>` : p.Deploy.ready ? '<p>Waiting for your decision.</p>' : q('Not reached yet.')) + (p.Deploy.mergedBy ? q(`Merged by ${p.Deploy.mergedBy}.`) : '') + q(t.prMerge ? 'This ticket gets its own pull request. GitHub merges it when its checks pass.' : t.publish ? `The orchestrator merges on this machine only. The end of a run pushes ${t.base ?? 'the base branch'} to ${t.publish} and opens the pull request. Pulling the running copy and restarting the app are still done by a person.` : 'The orchestrator merges on this machine only. Pushing and restarting the app are done by you. GitHub Actions reruns the gates after the push.')));
  if (p.Maintain) parts.push(part(5, '', p.Maintain.sensors.length ? p.Maintain.sensors.map((event) => `<p>${esc(when(event.at))} · ${esc(event.text)}</p>`).join('') : q(t.status === 'merged' ? 'No sensor has reported on this project since the merge.' : 'After the merge, the live check, the error tracker and the uptime check watch the running app.')));
  return parts.join('');
}
function mergedWork(t) {
  const rows = t.runs.map((run) => `<li class="py-2"><b class="font-medium">${esc(runName(run))}</b><span class="${C.sub}">${esc(runFacts(run))}</span></li>`);
  return longBlock('ticket', 'ticket.md', t.description) + fold('runs', 'Models and runs', t.models.length ? `<p class="${C.soft}">${esc(t.models.join('; '))}</p>${list(rows)}` : `<p class="${C.soft}">No run of this ticket was recorded on this machine.</p>`);
}
const memberRow = (one) => `<li class="flex items-baseline gap-3 py-1">${dot(one.state === 'working' ? C.blue : C.grey)}<span class="min-w-0">${esc(one.name)}${one.task ? ` › ${esc(one.task)}` : ''}<span class="${C.sub}">${esc(roleName(memberRole(one)))}${one.model ? ` · ${esc(one.model)}` : ''}${one.state === 'working' ? '' : ` · ${esc(one.state)}`}</span></span></li>`;
function isLive(t) {
  const release = S.apps.find((app) => app.name === t.app)?.release;
  return Boolean(release?.version && release.deploys && !release.waiting.some((one) => one.id === t.id));
}
function stepOf(t) {
  if (t.status === 'merged' || t.status === 'done') return isLive(t) ? 4 : 3;
  if (t.status === 'review' || t.status === 'merging' || t.phase >= 3) return 2;
  return t.status === 'building' || t.phase >= 1 ? 1 : 0;
}
function stepper(t) {
  if (t.status === 'rejected') return '';
  const at = stepOf(t);
  return `<ol class="mt-6 grid grid-cols-5 gap-1.5" aria-label="Where the ticket stands">${STEPS.map((name, n) => `<li${n === at ? ' aria-current="step"' : ''}><div class="h-1 rounded-full ${n <= at ? C.done : C.todo}"></div><span class="mt-2 block text-xs ${n === at ? C.strong : 'text-soft'}">${name}</span></li>`).join('')}</ol>`;
}
const AUTO_MERGE_LINE = 'Automatic merging is off. Run <code>ACHENTIC_AUTO_MERGE=1 node orchestrator/orchestrator.mjs run --repo &lt;app-repo&gt;</code> to merge plain passes without asking.';
const DIALOG_SLOTS = ['#dstep', '#dverd', '#dacts', '#dagainwrap', '#dchosen', '#dprev', '#dwork', '#dfolds'];
function verdictBlock(t) {
  const call = Boolean(t.needsDecision), note = (body) => `<div class="${C.note}">${body}</div>`;
  if (t.log) return note(`<b>Decision log</b><p>${entryText(t.log)}</p>${t.pr ? `<p>${prRef(t.pr)}</p>` : ''}`);
  if (t.status === 'proposed') return note(filedLine(t));
  if (t.status === 'merging') return note(prLine(t.pr, t.stuck));
  if (!call) {
    if (t.status === 'paused') return note(`<b>Paused, ${esc(lowerFirst(pausedText(t)))}.</b>${t.reason ? `<p>${esc(t.reason)}</p>` : ''}`);
    return (t.held || (t.status === 'queued' && !t.waits?.length) ? note(`${esc(queuedText(t))}.`) : '') + waitsOnScreen(t);
  }
  if (t.status === 'blocked') return note(`<b>Stopped in ${PH[t.phase]}: your call.</b><p>${esc(t.reason ?? 'No reason recorded.')}</p>`);
  const text = t.phases?.Test?.verdict;
  return note(`<b>Verdict ${esc(text?.match(/VERDICT: (\S+)/)?.[1] ?? t.verdict ?? '')}: your call.</b>${text ? `<p class="whitespace-pre-wrap">${esc(text.trim())}</p>` : ''}<p class="mt-2">${AUTO_MERGE_LINE}</p>`);
}
function actionsHtml(d) {
  const t = d.ticket, preview = t.preview, finished = t.status === 'merged' || t.status === 'done';
  const open = !finished && find(d.key)?.previewable ? previewLink(d.app, t.id, C.plain, 'Preview') : '';
  if (t.status === 'blocked' && !VIEW_ONLY) return S.asking === S.sel
    ? `<p class="w-full text-sm">Start over sets the work of ${t.attempts ? plural(t.attempts, 'try').replace('trys', 'tries') : 'this ticket'} aside.</p>${button(C.plain, 'data-act="restart"', 'Start over')}${button(C.solid, 'data-act="keepwork"', 'Keep the work')}`
    : `${button(C.solid, 'data-act="retry"', 'Try again')}${button(C.plain, 'data-act="startover"', 'Start over')}${open}`;
  if (finished && t.developmentUrl) return `<a class="${C.btn} ${C.solid}" data-development target="_blank" rel="noopener noreferrer" href="${esc(t.developmentUrl)}">Preview</a>`;
  if (finished && preview?.configured) return previewLink(d.app, t.id, C.solid, preview.path ? 'Preview' : 'Preview (home page)');
  return open;
}
function previewNote(t) {
  const preview = t.preview;
  if (!preview || VIEW_ONLY || t.developmentUrl) return '';
  const note = !preview.configured ? `No live preview is set up for this project. See "Previews" in mission-control/README.md, then add ${esc(preview.file)}.` : preview.showing && preview.showing !== t.id ? `The preview is showing ${esc(preview.showing)} now. Starting this one replaces it.` : '';
  const merge = t.log ? '' : t.prMerge ? 'This ticket gets its own pull request. GitHub merges it when its checks pass.' : `Merging happens on this machine only, into ${esc(t.base ?? 'the base branch')}. ${t.publish ? `The end of a run pushes it to ${esc(t.publish)} and opens the pull request.` : 'Nothing is pushed.'}`;
  return [note, merge].filter(Boolean).map((text) => `<p>${text}</p>`).join('');
}
function detailsHtml(t, now) {
  const rows = t.log
    ? [['Release notes', esc(GROUP[t.change] ?? '–')], ['Merged', esc(t.log.date)]]
    : [['Phase', t.status === 'rejected' ? 'Rejected' : PH[t.phase]], [now?.since ? 'Running' : 'Updated', esc(now?.since ? ago(now.since) : t.updatedAt ? ago(t.updatedAt) : '–')]];
  return fold('facts', 'Details', facts([...rows, ['Cost', t.cost > 0 ? usd(t.cost) : '–'], ['Attempts', t.attempts || '–']]));
}
function workHtml(t, now) {
  if (t.log) return '';
  const crew = t.crew ?? [], at = atWork(t), next = atWork(t, 'next'), earlier = atWork(t, 'left');
  const people = `<h3 class="mt-6 text-sm text-soft">Working on it now</h3>${at.length ? `<ul>${at.map(memberRow).join('')}</ul>` : '<p class="text-soft">No one</p>'}${next.length ? `<h3 class="mt-3 text-sm text-soft">Next, when a worker is free</h3><ul>${next.map(memberRow).join('')}</ul>` : ''}`;
  const step = now ? `<p class="${C.soft}">${esc(now.step)}${now.action ? ` · last action ${esc(since(now.action.at))}: ${esc(`${now.action.tool} ${now.action.text}`)}` : ''}</p>` : '';
  return `${people}${step}${crew.length && earlier.length ? fold('earlier', 'Worked on it earlier', `<ul>${earlier.map(memberRow).join('')}</ul>`) : ''}`;
}
function renderDetail() {
  const d = S.detail;
  if (!S.sel) return;
  if (!d || d.key !== S.sel) {
    const known = find(S.sel);
    put('#dhead', `<h2 id="dtitle" class="text-xl font-semibold tracking-tight">${known ? esc(known.title) : 'Loading…'}</h2><p class="mt-1 ${C.soft}">${esc(known ? label(known) : idOf(S.sel))} · ${esc(titleFor(appOf(S.sel)))}</p>`);
    for (const id of DIALOG_SLOTS) put(id, '');
    return;
  }
  const t = d.ticket, blocked = t.status === 'blocked', now = t.status === 'building' ? nowOf({ app: d.app, id: t.id }) : undefined;
  put('#dhead', `<h2 id="dtitle" class="text-xl font-semibold tracking-tight">${esc(t.title)}</h2><div class="mt-1 flex flex-wrap items-center gap-x-3 ${C.soft}"><span>${esc(label(t))} · ${esc(titleFor(d.app))}</span>${stateChip(t)}${t.verdict ? `<span>${esc(t.verdict)}</span>` : ''}</div>`);
  put('#dstep', stepper({ ...t, app: d.app }));
  put('#dverd', verdictBlock(t) + removedWaits(t));
  put('#dacts', actionsHtml(d));
  put('#dagainwrap', blocked && !VIEW_ONLY ? `<textarea id="dagainnote" aria-label="Note" rows="3" placeholder="Optional note for the builder." class="${C.field} py-2"></textarea>` : '');
  put('#dchosen', t.decision ? `You chose <b>${esc((CHOSEN[t.decision.action] ?? t.decision.action).toLowerCase())}</b> at ${esc(clock(t.decision.at))}.${t.decision.note ? ` Note: ${esc(t.decision.note)}` : ''} The orchestrator carries it out when it is not busy. You can change your mind until then.` : '');
  put('#dprev', previewNote(t));
  put('#dwork', workHtml(t, now));
  const live = t.status === 'building' ? fold('live', 'Live', `<div id="dlive" class="max-h-60 overflow-y-auto"></div><button type="button" id="djump" class="${C.quiet}" hidden>Jump to newest ↓</button>`, true) : '';
  const rest = t.log ? mergedWork(t) : `${live}${story(t)}${t.timeline?.length ? fold('steps', 'Every step, in order', t.timeline.map((event) => `<p class="py-1 text-sm"><span class="text-soft">${esc(when(event.at))}</span> ${esc(event.text)}</p>`).join('')) : ''}`;
  const read = $('#dlive')?.scrollTop;
  put('#dfolds', `${rest}${detailsHtml(t, now)}`);
  renderLive();
  if (read && S.live && !S.live.stuck) $('#dlive').scrollTop = read;
  if (S.scrollLive) {
    S.scrollLive = false;
    if (t.status === 'building') requestAnimationFrame(() => document.getElementById('dlive')?.scrollIntoView({ block: 'nearest' }));
  }
}
function renderLive() {
  const el = $('#dlive');
  if (!el) return;
  const steps = S.live && S.live.key === S.sel ? S.live.steps : [];
  setH(el, stepList(steps));
  const stuck = !S.live || S.live.stuck;
  const jump = $('#djump');
  if (jump) jump.hidden = stuck || steps.length === 0;
  if (stuck) el.scrollTop = el.scrollHeight;
}
async function pollLive() {
  if (!S.sel) { S.live = null; return; }
  const t = find(S.sel);
  if (!t || t.status !== 'building') { S.live = null; return; }
  if (!$('#dlive')) return;
  if (!S.live || S.live.key !== S.sel) S.live = { key: S.sel, cursor: '', steps: [], stuck: true, busy: false };
  if (S.live.busy) return;
  S.live.busy = true;
  const key = S.sel, cursor = S.live.cursor;
  try {
    const path = `${api(t.app, `tickets/${encodeURIComponent(t.id)}/log`)}${cursor ? `?after=${encodeURIComponent(cursor)}` : ''}`;
    const fresh = await call(path);
    if (S.sel !== key || !S.live || S.live.key !== key) return;
    if (Array.isArray(fresh) && fresh.length) {
      S.live.steps.push(...fresh);
      if (S.live.steps.length > 200) S.live.steps = S.live.steps.slice(-200);
      S.live.cursor = S.live.steps[S.live.steps.length - 1].at;
      renderLive();
    }
  } catch {
  } finally {
    if (S.live && S.live.key === key) S.live.busy = false;
  }
}
async function showRunLog(run) {
  const key = S.sel;
  if (!key) return;
  const store = `${key}|${run}`;
  if (S.runLog[store]) { delete S.runLog[store]; renderDetail(); return; }
  try {
    const steps = await call(`${api(appOf(key), `tickets/${encodeURIComponent(idOf(key))}/log`)}?run=${encodeURIComponent(run)}`);
    if (S.sel !== key) return;
    S.runLog[store] = Array.isArray(steps) ? steps : [];
    renderDetail();
  } catch (error) {
    toast(error.message, true);
  }
}
async function loadDetail() {
  const key = S.sel;
  if (!key) return;
  const app = appOf(key), id = idOf(key);
  try {
    const ticket = await call(api(app, `tickets/${encodeURIComponent(id)}`));
    if (S.sel !== key) return;
    S.detail = { key, app, ticket };
    renderDetail();
    if (S.sel === key && find(key)?.status === 'building') pollLive();
  } catch (error) {
    if (S.sel !== key) return;
    if (S.detail?.key === key) return renderDetail();
    toast(`${id}: ${error.message}`, true);
    closeTicket();
  }
}
let returnFocus = null;
function said(text) { put('#dsaid', esc(text)); }
function openDetail(key, { push = true } = {}) {
  const dialog = $('#detail');
  if (S.sel !== key) { S.asking = null; said(''); S.live = null; S.runLog = {}; if (S.detail?.key !== key) S.detail = null; }
  S.sel = key;
  S.selNumber = find(key)?.number ?? null;
  if (!dialog.open) { returnFocus = document.activeElement; dialog.showModal(); dialog.scrollTop = 0; }
  renderDetail();
  loadDetail();
  if (push) history.pushState({ under: true }, '', `#${encodeURIComponent(appOf(key))}/${idOf(key)}`);
}
function closeDetailUI() {
  const dialog = $('#detail');
  if (dialog.open) dialog.close();
  S.sel = null; S.detail = null; S.live = null; S.runLog = {}; S.asking = null;
  if (returnFocus?.isConnected) returnFocus.focus();
  returnFocus = null;
}
const hashFor = (app, seg) => (app ? `#${encodeURIComponent(app)}${seg ? `/${seg}` : ''}` : `#/${seg === 'overview' ? '' : seg}`);
function closeTicket() {
  if (history.state?.under) return history.back();
  closeDetailUI();
  history.replaceState(null, '', hashFor(S.app, PAGES[S.view]?.seg ?? ''));
}

async function sendAgain(key, note, action) {
  const t = find(key);
  if (!t) return;
  try {
    const answer = await call(api(t.app, `tickets/${encodeURIComponent(t.id)}/decision`), { action, note });
    S.asked[key] = answer.decision.at;
    toast(`${label(t)}: ${CHOSEN[action].toLowerCase()} requested. ${answer.message}`);
    if (S.sel === key) said(answer.message);
    await refresh();
  } catch (error) {
    toast(error.message, true);
    if (S.sel === key) said(error.message);
  }
}
function act(action, key) {
  S.asking = action === 'startover' ? key : null;
  if (action === 'startover' || action === 'keepwork') return renderDetail();
  return sendAgain(key, S.sel === key ? ($('#dagainnote')?.value ?? '') : '', action);
}
function tellAnswers() {
  for (const [key, at] of Object.entries(S.asked)) {
    const t = find(key);
    if (t?.answer?.at !== at) continue;
    delete S.asked[key];
    toast(`${label(t)}: ${t.answer.text}`, !t.answer.ok);
    if (S.sel === key) said(t.answer.text);
  }
}
async function loadLimits() {
  const seq = ++S.limitsSeq;
  try {
    const limits = await call('/api/limits');
    if (seq !== S.limitsSeq) return;
    S.limits = limits;
    renderWorkers();
  } catch (error) {
    toast(error.message, true);
  }
}
async function sendLimits(change) {
  S.limitsSeq++;
  renderWorkers();
  try {
    await call('/api/limits', change);
  } catch (error) {
    toast(error.message, true);
  }
  await loadLimits();
  refresh();
}
function pressLimit(name, step) {
  const { total, projects } = S.limits;
  const line = projects.find((one) => one.name === name);
  S.giveTo = step > 0 && total.set && total.given >= total.value ? name : null;
  if (S.giveTo) return renderWorkers();
  line.cap += step;
  line.paused = line.cap === 0;
  total.given += step;
  return sendLimits({ name, value: line.cap });
}
function giveAgent(name, from) {
  S.giveTo = null;
  return from ? sendLimits({ name, from }) : renderWorkers();
}

let seenNeeds = null, ticketsLoaded = false, watchLoaded = false, noticeTimer = null;
function showNeedsNotice(fresh) {
  if ($('#detail').open) return;
  const node = $('#nynotice');
  const text = fresh.map((x) => (x.k === 'err' ? `${x.bug.title} (new error)` : x.k === 'stopped' ? `${titleFor(x.app)} run stopped` : x.k === 'ready' ? `${label(x.t)} ready to merge` : x.k === 'twice' ? `${label(x.t)} filed twice` : `${label(x.t)} stuck`)).join(' · ');
  setH(node, `<span class="rounded-lg bg-ink px-4 py-3 text-sm text-page">${esc(text)}</span>`);
  showBox(node, true);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => showBox(node, false), 6000);
}
function checkNeedsNotice(found, fromWatch) {
  if (!S.loaded) return;
  const wasComplete = ticketsLoaded && watchLoaded;
  if (fromWatch) watchLoaded = true; else ticketsLoaded = true;
  const complete = ticketsLoaded && watchLoaded;
  const keys = new Set(found.map(needKey));
  if (!complete || !wasComplete) { seenNeeds = keys; return; }
  const fresh = found.filter((x) => !seenNeeds.has(needKey(x)));
  seenNeeds = keys;
  if (fresh.length) showNeedsNotice(fresh);
}

const RELOAD_KEY = 'mcReloadAt';
const RELOAD_GAP_MS = 60000;
const reloadGuarded = () => ($('#dagainnote')?.value ?? '').trim() !== '';
const canReloadNow = () => Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) >= RELOAD_GAP_MS;
function reloadForUpdate() {
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  location.reload();
}
function applyBuild(build) {
  if (!build) return;
  if (!S.build) { S.build = build; return; }
  if (build.hash !== S.build.hash) S.staleBuild = build;
  if (!S.staleBuild) return showBox($('#updatebar'), false);
  if (reloadGuarded() || !canReloadNow()) return showBox($('#updatebar'), true);
  reloadForUpdate();
}

let refreshing = false;
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const [apps, wf, machines] = await Promise.all([call('/api/overview'), call('/api/workforce'), call('/api/machines')]);
    const lists = await Promise.all(apps.map(async (app) => (await call(api(app.name, 'tickets'))).map((ticket) => ({ ...ticket, app: app.name }))));
    S.apps = apps; S.wf = wf; S.machines = machines; S.tickets = lists.flat(); S.loaded = true; S.error = '';
    showBox($('#login'), false);
    applyBuild(wf.build);
    renderAll();
    checkNeedsNotice(needs(''), false);
    tellAnswers();
    if (S.view === 'settings') loadLimits();
    if (S.sel) {
      if (!find(S.sel) && S.selNumber != null) {
        const renumbered = S.tickets.find((t) => t.app === appOf(S.sel) && t.number === S.selNumber);
        if (renumbered) { S.sel = keyOf(renumbered); history.replaceState(history.state, '', `#${encodeURIComponent(renumbered.app)}/${renumbered.id}`); }
      }
      if (find(S.sel) || S.detail?.key === S.sel) loadDetail(); else closeTicket();
    }
    Promise.all(apps.map(async (app) => { try { return [app.name, await call(api(app.name, 'monitoring'))]; } catch { return [app.name, S.watch[app.name]]; } })).then((found) => {
      S.watch = Object.fromEntries(found.filter(([, report]) => report));
      renderAll();
      checkNeedsNotice(needs(''), true);
    });
  } catch (error) {
    S.error = error.message === 'Sign in first.' ? '' : `Mission control is not answering: ${error.message}. Trying again every five seconds.`;
    renderAll();
  } finally {
    refreshing = false;
  }
}

function parseRoute(hash) {
  const [app = '', seg = ''] = decodeURIComponent(hash.replace(/^#/, '')).split('/');
  if (seg && !VIEWS[seg]) return { ticket: `${app}/${seg}` };
  const view = seg ? VIEWS[seg] : app ? 'project' : 'home';
  if (view === 'home' && app) return { app, view: 'project' };
  return { app: view === 'home' || view === 'projects' || view === 'settings' ? '' : app, view };
}
function showPage(view, app) {
  if (S.view === view && S.app === app) return false;
  S.view = view;
  S.app = app;
  put('#nav', navHtml());
  const main = $('#main');
  main._h = undefined;
  setH(main, PAGES[view].frame());
  return true;
}
function applyRoute() {
  const route = parseRoute(location.hash);
  if (route.ticket) {
    if (!S.view) showPage('home', '');
    renderAll();
    if (S.sel !== route.ticket) openDetail(route.ticket, { push: false });
    return;
  }
  if (S.sel) closeDetailUI();
  const moved = showPage(route.view, route.app);
  renderAll();
  if (!moved) return;
  if (S.view === 'settings') loadLimits();
  window.scrollTo?.(0, 0);
  $('#main h1')?.focus({ preventScroll: true });
}

function onClick(event) {
  const hit = (name) => event.target.closest(`[data-${name}]`);
  if (event.target.closest('a')) return;
  const open = hit('open'), pressed = hit('act'), limit = hit('limit'), log = hit('showlog'), long = hit('long'), errors = hit('ov-err'), to = hit('to'), told = hit('seen');
  if (pressed) return act(pressed.dataset.act, pressed.dataset.key ?? S.sel);
  if (open) { S.scrollLive = 'live' in open.dataset; return openDetail(open.dataset.open); }
  if (limit) return pressLimit(limit.dataset.limit, Number(limit.dataset.step));
  if (to) return giveAgent(to.dataset.to, to.dataset.from);
  if (told) return sendLimits({ seen: true });
  if (log) return showRunLog(log.dataset.showlog);
  if (long) { S.det[long.dataset.long] = !S.det[long.dataset.long]; return renderDetail(); }
  if (errors) { const name = errors.dataset.ovErr; if (S.ovErr.has(name)) S.ovErr.delete(name); else S.ovErr.add(name); return renderAll(); }
  if (event.target.id === 'dx') return closeTicket();
  if (event.target.id === 'ureload' && S.staleBuild) return reloadForUpdate();
  if (event.target.id === 'djump' && S.live) { const el = $('#dlive'); S.live.stuck = true; el.scrollTop = el.scrollHeight; event.target.hidden = true; }
}
function onInput(event) {
  if (event.target.id === 'find') { S.find = event.target.value; put('#found', foundHtml()); }
  if (event.target.id === 'dagainnote' && S.staleBuild) applyBuild(S.staleBuild);
}
function onToggle(event) {
  const k = event.target.dataset?.d;
  if (!k) return;
  S.det[k] = event.target.open;
  if (k === 'settings|mac') renderMac();
}
function onLiveScroll(event) {
  const el = event.target;
  if (el.id !== 'dlive' || !S.live || S.live.key !== S.sel) return;
  S.live.stuck = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  const jump = $('#djump');
  if (jump) jump.hidden = S.live.stuck || S.live.steps.length === 0;
}
async function signIn(event) {
  event.preventDefault();
  try {
    const response = await fetch('/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(event.target))) });
    if (!response.ok) { $('#login-error').textContent = (await response.json()).error ?? 'That did not work.'; return; }
    event.target.reset(); $('#login-error').textContent = ''; showBox($('#login'), false);
    refresh();
  } catch (error) {
    $('#login-error').textContent = error.message;
  }
}
function wrapTab(event) {
  if (event.key !== 'Tab') return;
  const stops = [...event.currentTarget.querySelectorAll('button, a[href], summary, input, textarea')].filter((el) => el.checkVisibility() && !el.disabled);
  const [from, to] = event.shiftKey ? [stops[0], stops.at(-1)] : [stops.at(-1), stops[0]];
  if (document.activeElement !== from) return;
  event.preventDefault();
  to.focus();
}
function boot() {
  const dialog = $('#detail');
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('toggle', onToggle, true);
  document.addEventListener('scroll', onLiveScroll, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderMac(); pollMac(); } });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeTicket(); });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeTicket();
  });
  dialog.addEventListener('keydown', wrapTab);
  $('#login-form').addEventListener('submit', signIn);
  window.addEventListener('hashchange', applyRoute);
  window.addEventListener('popstate', applyRoute);
  applyRoute();
  refresh();
  setInterval(refresh, 5000);
  pollMac();
  setInterval(pollMac, 5000);
  setInterval(() => { renderMac(); }, 1000);
  setInterval(() => { if (!document.hidden && S.loaded && S.sel) pollLive(); }, 3000);
}
function previewWait(param) {
  const slash = param.indexOf('/');
  const app = slash < 0 ? '' : param.slice(0, slash), id = slash < 0 ? '' : param.slice(slash + 1);
  if (!app || !id) return boot();
  showBox($('#top'), false);
  $('#main').classList.add('hidden');
  const box = $('#pwait');
  const render = (title, note, log) => setH(box, `<div class="pt-16 [&_h1]:text-2xl [&_h1]:font-semibold"><h1>${esc(title)}</h1>${note ? `<p class="mt-2 text-soft">${esc(note)}</p>` : ''}${log ? `<pre class="${C.pre}">${esc(log)}</pre>` : ''}</div>`);
  const tail = (log) => (log ? log.split('\n').slice(-20).join('\n') : '');
  render(`Checking the preview of ${id}…`, '', '');
  const deadline = Date.now() + 600000;
  let timer = null, posted = false, busy = false, done = false;
  const stop = () => { done = true; if (timer) { clearInterval(timer); timer = null; } };
  const tick = async () => {
    if (done || busy) return;
    busy = true;
    try {
      let data;
      try { data = await call(api(app, `tickets/${encodeURIComponent(id)}`)); }
      catch (error) { stop(); render(`Preview of ${id}`, `Could not reach the preview: ${error.message}`, ''); return; }
      if (done) return;
      const pv = data.preview;
      if (!pv) { stop(); render(`Preview of ${id}`, 'This ticket has no preview.', ''); return; }
      if (pv.showing === id && pv.current && pv.answering) { stop(); location.replace(pv.url); return; }
      if (!posted) {
        if (pv.showing !== id || !pv.current) {
          try { await call(api(app, `tickets/${encodeURIComponent(id)}/preview`), {}); }
          catch (error) { stop(); render(`Preview of ${id}`, `The preview did not start: ${error.message}`, ''); return; }
        }
        posted = true;
        if (done) return;
        render(`Starting the preview of ${id}`, 'Building can take a few minutes…', '');
        return;
      }
      if (pv.showing && pv.showing !== id) { stop(); render(`Preview of ${id}`, `Replaced by ${pv.showing}'s preview. Start it again to see this change.`, tail(pv.log)); return; }
      if (Date.now() > deadline) { stop(); render(`Preview of ${id}`, 'Starting is taking longer than ten minutes. It may still finish, but this tab stopped waiting.', tail(pv.log)); return; }
      render(`Starting the preview of ${id}`, `Building can take a few minutes…${pv.commit ? ` Commit ${pv.commit}.` : ''}`, tail(pv.log));
    } finally {
      busy = false;
    }
  };
  tick();
  timer = setInterval(tick, 2000);
}
const previewMatch = /[?&]preview=([^&]*)/.exec(location.search || '');
if (previewMatch) previewWait(decodeURIComponent(previewMatch[1]));
else boot();
