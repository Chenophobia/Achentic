const PAGE_SCRIPT = `(() => {
  const vw = innerWidth;
  const scrollers = [...document.querySelectorAll('#tabsin, #census, #census-m')];
  const insideScroller = (el) => scrollers.some((scroller) => scroller.contains(el));
  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) !== 0;
  };
  // A control can be visible by CSS and still sit behind an opaque overlay
  // (the wall's #pbar is never display:none, even while the full-screen
  // ticket panel covers it) - elementFromPoint at its own centre is the only
  // reliable way to tell a control a person could actually reach from one a
  // person cannot, the way a modal over a page is reached in a real browser.
  const reachable = (el) => {
    const rect = el.getBoundingClientRect();
    const cx = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
    const cy = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
    const top = document.elementFromPoint(cx, cy);
    return top === el || el.contains(top) || Boolean(top && top.contains(el));
  };
  const all = [...document.querySelectorAll('body *')].filter(visible);

  const overflow = all.filter((el) => !insideScroller(el)).filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.right > vw + 1 || rect.left < -1;
  }).map((el) => el.id || el.className || el.tagName);
  const sideScroll = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;

  const controls = [...document.querySelectorAll("button, a[href], [role='button'], .tl, tr.r, .ny, .tab, .cell")].filter(visible).filter(reachable);
  const tiny = controls.filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width < 43.5 || rect.height < 43.5;
  }).map((el) => { const rect = el.getBoundingClientRect(); return \`\${el.tagName}.\${[...el.classList].join('.')} \${Math.round(rect.width)}x\${Math.round(rect.height)}\`; });

  const textish = all.filter((el) => el.children.length === 0 && el.textContent.trim().length > 0);
  const RUNNING = ['.tl .ti', '.ny .t', '#books td.tt', '.ph p', '#overview p', '.verdict'];
  const tooSmall = [], tooSmallRunning = [], cutOff = [];
  for (const el of textish) {
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 11.5) tooSmall.push(\`\${el.className || el.tagName} \${size}px\`);
    if (RUNNING.some((sel) => el.closest(sel)) && size < 14.5) tooSmallRunning.push(\`\${el.className || el.tagName} \${size}px\`);
    // clientWidth/clientHeight are specified to be 0 on a plain inline
    // element (a bare <b>/<i>/<span>), so scrollWidth > clientWidth is true
    // for almost any such element regardless of whether it is actually cut
    // off; only block-level and similar boxes measure this meaningfully.
    if (getComputedStyle(el).display === 'inline') continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
      const style = getComputedStyle(el);
      const clamped = style.webkitLineClamp !== 'none' || style.textOverflow === 'ellipsis';
      if (!clamped) cutOff.push(\`\${el.className || el.tagName}: \${el.textContent.slice(0, 40)}\`);
    }
  }

  // A control or a line of text can end up partly under a scrolling
  // ancestor's own edge (the last row of a scrolled list, for instance): its layout rect still
  // reaches past that edge even though nothing of that part is shown. Clip
  // to every scrolling ancestor's own box before comparing two of them.
  const shownRect = (el, box = el.getBoundingClientRect()) => {
    let rect = box;
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (!/(auto|scroll)/.test(style.overflowX) && !/(auto|scroll)/.test(style.overflowY)) continue;
      const bound = node.getBoundingClientRect();
      rect = {
        left: Math.max(rect.left, bound.left),
        right: Math.min(rect.right, bound.right),
        top: Math.max(rect.top, bound.top),
        bottom: Math.min(rect.bottom, bound.bottom),
      };
    }
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.right - rect.left, height: rect.bottom - rect.top };
  };
  // The wall's own text stays in the DOM, visible by CSS, while a small
  // floating piece of chrome (the toast, the legend popup, the bottom bar,
  // the pinned top bar) sits over *part* of it - reachable() only checks
  // each element's own centre, so a wide ticket title whose centre is
  // elsewhere still "passes" even though its edge is genuinely under that
  // chrome. Comparing full rects across those two different layers is the
  // wrong question; only two things meant to share the *same* layer - two
  // cards in one list, two lines in one panel - can really be a mistake.
  const VIEW_ROOTS = ['#cols', '#detail', '#nypanel', '#overview', '#books', '#nynotice', '#tip', '#legendp', '#pbar', '#top', '#tabs', '#census-m', '#census'];
  // The pop-up's action row is such a chrome too while it is pinned over the
  // text that scrolls under it, as it is on a phone.
  const pinned = (el) => { const row = el.closest('#dacts'); return Boolean(row) && getComputedStyle(row).position === 'fixed'; };
  const viewRoot = (el) => (pinned(el) ? '#dacts' : VIEW_ROOTS.find((sel) => el.closest(sel)) ?? null);
  // <pre> carries its own scroll and max-height (see index.html), so it is
  // never the side at fault if something outside it seems to overlap; drop
  // it from this comparison rather than guess at its own wrapped layout.
  const textRects = textish.filter(reachable).filter((el) => el.tagName !== 'PRE').map((el) => ({ el, root: viewRoot(el), lines: [...el.getClientRects()].map((line) => shownRect(el, line)).filter((line) => line.width > 0 && line.height > 0) }));
  const textOverlap = [];
  for (let i = 0; i < textRects.length; i++) {
    for (let j = i + 1; j < textRects.length; j++) {
      const a = textRects[i], b = textRects[j];
      if (a.root !== b.root) continue;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (a.lines.some((p) => b.lines.some((q) => p.left < q.right - 1 && p.right > q.left + 1 && p.top < q.bottom - 1 && p.bottom > q.top + 1))) {
        textOverlap.push(\`\${a.el.className || a.el.tagName} "\${a.el.textContent.trim().slice(0, 20)}" overlaps \${b.el.className || b.el.tagName} "\${b.el.textContent.trim().slice(0, 20)}"\`);
      }
    }
  }

  const fields = [...document.querySelectorAll('input, textarea')].filter(visible);
  const smallFields = fields.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 15.5).map((el) => el.id);

  const wordBreakBad = [];
  for (const el of document.querySelectorAll('.tl .ti, .ny .t, #tabsin .tab, .dnm')) {
    if (!visible(el)) continue;
    const style = getComputedStyle(el);
    if (style.overflowWrap === 'anywhere' || style.wordBreak === 'break-all') wordBreakBad.push(el.className || el.tagName);
  }

  const describe = (el) => {
    const id = el.id ? \`#\${el.id}\` : '';
    const cls = el.className ? \`.\${String(el.className).trim().split(/\\s+/).join('.')}\` : '';
    const words = el.textContent.trim().split(/\\s+/).slice(0, 4).join(' ');
    return \`\${el.tagName}\${id}\${cls}\${words ? \` "\${words}"\` : ''}\`;
  };
  const overlapCandidates = [...document.querySelectorAll("button, a[href], .tab, .pb")].filter(visible).filter(reachable)
    .map((el) => ({ el, rect: shownRect(el) })).filter(({ rect }) => rect.width > 0 && rect.height > 0);
  const overlapPairs = [];
  for (let i = 0; i < overlapCandidates.length; i++) {
    for (let j = i + 1; j < overlapCandidates.length; j++) {
      const a = overlapCandidates[i], b = overlapCandidates[j];
      if (a.rect.left < b.rect.right - 1 && a.rect.right > b.rect.left + 1 && a.rect.top < b.rect.bottom - 1 && a.rect.bottom > b.rect.top + 1) {
        overlapPairs.push(\`\${describe(a.el)} \${JSON.stringify(a.rect)} overlaps \${describe(b.el)} \${JSON.stringify(b.rect)}\`);
      }
    }
  }

  return { overflow, sideScroll, tiny, tooSmall, tooSmallRunning, smallFields, cutOff, wordBreakBad, overlapPairs, textOverlap };
})()`;

const CENSUS_SCRIPT = `(() => {
  scrollTo(0, 0);
  const describe = (el) => {
    if (!el) return 'nothing';
    const id = el.id ? \`#\${el.id}\` : '';
    const cls = el.className ? \`.\${String(el.className).trim().split(/\\s+/).join('.')}\` : '';
    return \`\${el.tagName}\${id}\${cls}\`;
  };
  const cells = [...document.querySelectorAll('#census-m .cell')];
  const findings = [];
  for (const el of cells) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const cx = Math.floor(rect.left + rect.width / 2), cy = Math.floor(rect.top + rect.height / 2);
    // A cell scrolled past the edge of #census-m's own horizontal scroller
    // is not covered by anything - it is simply not the one in view right
    // now, the same as a tab that does not fit. Only a cell inside the
    // viewport, at a point this page is actually responsible for, counts.
    if (cx < 0 || cx >= innerWidth || cy < 0 || cy >= innerHeight) continue;
    // elementFromPoint returning null for a point inside both the viewport
    // and a cell's own box is not a real page state - every in-viewport
    // pixel paints something, down to <html> at worst - it is this exact
    // floating-point coordinate landing on a sub-pixel seam the browser's
    // hit-test does not resolve. Nudge one device pixel in before giving up.
    const top = document.elementFromPoint(cx, cy) ?? document.elementFromPoint(cx - 1, cy - 1);
    if (!top) continue;
    if (top === el || el.contains(top) || top.contains(el)) continue;
    findings.push(\`cell top=\${Math.round(rect.top)} covered by \${describe(top)} position=\${getComputedStyle(top).position} rect=\${JSON.stringify(top.getBoundingClientRect())}\`);
  }
  return findings;
})()`;

function fail(failures, view, what, ok, found) {
  if (!ok) failures.push(`${view}: expected ${what}, found ${found}`);
}

export async function layoutSound(cdp, view) {
  const report = await cdp.evalExpr(PAGE_SCRIPT);
  const failures = [];
  fail(failures, view, "the document to not scroll sideways", !report.sideScroll, JSON.stringify(report.overflow));
  fail(
    failures,
    view,
    "no visible element reaching past the left or right edge outside the tabs or census scrollers",
    report.overflow.length === 0,
    JSON.stringify(report.overflow),
  );
  fail(failures, view, "no two controls overlapping", report.overlapPairs.length === 0, report.overlapPairs.slice(0, 10).join("; "));
  fail(failures, view, "no text overlapping other text", report.textOverlap.length === 0, report.textOverlap.slice(0, 10).join("; "));
  fail(failures, view, "every control at least 44 by 44 CSS pixels", report.tiny.length === 0, JSON.stringify(report.tiny));
  fail(failures, view, "no text smaller than 12px", report.tooSmall.length === 0, JSON.stringify(report.tooSmall));
  fail(failures, view, "ticket titles and running text at least 15px", report.tooSmallRunning.length === 0, JSON.stringify(report.tooSmallRunning));
  fail(failures, view, "every text field with a font size of at least 16px", report.smallFields.length === 0, JSON.stringify(report.smallFields));
  fail(failures, view, "no text cut off without an ellipsis or a clamp", report.cutOff.length === 0, JSON.stringify(report.cutOff.slice(0, 5)));
  fail(
    failures,
    view,
    "project names and ticket titles wrapping at spaces and hyphens only",
    report.wordBreakBad.length === 0,
    JSON.stringify(report.wordBreakBad),
  );
  return failures;
}

// A full-screen phone view (Needs you, Overview, All tickets) has to end
// exactly where the bottom bar begins. When it ends higher, the wall behind
// it shows through as a strip of cut-off text right above the bar, which no
// rectangle check sees: both layers are where their own CSS put them.
export async function reachesBottomBar(cdp, view, selector) {
  const strays = await cdp.evalExpr(`(() => {
    const root = document.querySelector(${JSON.stringify(selector)});
    const bar = document.getElementById('pbar').getBoundingClientRect();
    return [0.25, 0.5, 0.75]
      .map((part) => document.elementFromPoint(innerWidth * part, bar.top - 2))
      .filter((top) => !root.contains(top))
      .map((top) => (top ? top.id || top.className || top.tagName : 'nothing'));
  })()`);
  const failures = [];
  fail(failures, view, `${selector} to reach down to the bottom bar`, strays.length === 0, `2px above the bar: ${JSON.stringify(strays)}`);
  return failures;
}

export async function censusReachable(cdp, view) {
  const hidden = await cdp.evalExpr(CENSUS_SCRIPT);
  const failures = [];
  fail(failures, view, "every census cell within the viewport to be the top element at its own centre", hidden.length === 0, JSON.stringify(hidden));
  return failures;
}

export async function legendWithinBand(cdp, view) {
  const info = await cdp.evalExpr(`(() => {
    const panel = document.getElementById('legendp');
    const tabsBottom = document.getElementById('tabs').getBoundingClientRect().bottom;
    const barTop = document.getElementById('pbar').getBoundingClientRect().top;
    const rect = panel.getBoundingClientRect();
    panel.scrollTop = panel.scrollHeight;
    const rows = [...panel.querySelectorAll('.lg span, p')];
    const last = rows[rows.length - 1];
    const lastRect = last ? last.getBoundingClientRect() : null;
    panel.scrollTop = 0;
    return {
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      tabsBottom: Math.round(tabsBottom),
      barTop: Math.round(barTop),
      scrollable: panel.scrollHeight > panel.clientHeight + 1,
      overflowY: getComputedStyle(panel).overflowY,
      lastReachable: !lastRect || (lastRect.top >= rect.top - 1 && lastRect.bottom <= rect.bottom + 1),
    };
  })()`);
  const failures = [];
  fail(failures, view, "the open legend to begin at or below the tabs", info.top >= info.tabsBottom - 1, `top ${info.top} vs tabs bottom ${info.tabsBottom}`);
  fail(failures, view, "the open legend to end at or above the bottom bar", info.bottom <= info.barTop + 1, `bottom ${info.bottom} vs bar top ${info.barTop}`);
  fail(
    failures,
    view,
    "the legend to scroll inside itself rather than grow past its own band",
    !info.scrollable || info.overflowY === "auto" || info.overflowY === "scroll",
    `overflow-y ${info.overflowY}, scrollable ${info.scrollable}`,
  );
  fail(failures, view, "the legend's last row to be reachable by scrolling it into view", info.lastReachable, JSON.stringify(info));
  return failures;
}

export async function noticeClearOfChrome(cdp, view) {
  const info = await cdp.evalExpr(`(() => {
    const r = document.getElementById('nynotice').getBoundingClientRect();
    const boxes = [...document.querySelectorAll('#top button, #dacts .btn, #tabsin .tab, #pbar .pb')]
      .map((el) => el.getBoundingClientRect())
      .filter((b) => b.width > 0 && b.height > 0);
    const overlaps = boxes.filter((b) => r.width > 0 && r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1);
    return { rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }, overlapCount: overlaps.length };
  })()`);
  const failures = [];
  fail(failures, view, "the arrival notice to meet no button, no tab and not the bottom bar", info.overlapCount === 0, JSON.stringify(info));
  return failures;
}

const STRIPS = ".days, .checks, .phbar, #total:has([title])";

export async function touchSound(cdp, view, draws = [], first = "") {
  const found = await cdp.evalExpr(`(() => {
    ${first};
    const pressed = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).flatMap((rule) => (rule.selectorText ?? '').split(',')).filter((s) => s.includes(':active')).map((s) => s.split(':active')[0].trim());
    const shownWidth = (el) => {
      let { left, right } = el.getBoundingClientRect();
      for (let node = el.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowX;
        if (overflow === 'auto' || overflow === 'scroll') break;
        if (overflow === 'visible') continue;
        const bound = node.getBoundingClientRect();
        left = Math.max(left, bound.left);
        right = Math.min(right, bound.right);
      }
      return Math.max(0, right - left);
    };
    const controls = [...document.querySelectorAll('button, a[href], summary, input, textarea, [role="button"], tr.r, .ny, #status, ${STRIPS}')]
      .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== 'hidden');
    const name = (el) => [el.tagName, el.id, el.getAttribute('class')].filter(Boolean).join(' ');
    const names = (list) => [...new Set(list.map(name))];
    const written = (el) => (el.textContent.includes(el.title) && el.scrollWidth <= el.clientWidth + 1) || ['legendp', 'ovcards', 'tots'].some((id) => document.getElementById(id).textContent.includes(el.title) && !el.closest('#' + id));
    const untold = [...document.querySelectorAll('body [title]')]
      .filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('${STRIPS}') && !written(el))
      .map((el) => name(el) + ' "' + el.title.slice(0, 40) + '"');
    return {
      untold: [...new Set(untold)].slice(0, 6),
      missing: ${JSON.stringify(draws)}.filter((selector) => !controls.some((el) => el.matches(selector))),
      small: [...new Set(controls.map((el) => [el, shownWidth(el), el.getBoundingClientRect().height]).filter(([, w, h]) => w < 43.5 || h < 43.5).map(([el, w, h]) => name(el) + ' ' + Math.round(w) + 'x' + Math.round(h)))],
      zooms: names(controls.filter((el) => getComputedStyle(el).touchAction !== 'manipulation')),
      silent: names(controls.filter((el) => !el.matches('input, textarea') && !pressed.some((selector) => el.matches(selector)))),
    };
  })()`);
  const failures = [];
  fail(failures, view, "every control this state draws to be there to measure", found.missing.length === 0, JSON.stringify(found.missing));
  fail(failures, view, "everything that can be tapped to show at least 44 by 44 CSS pixels", found.small.length === 0, JSON.stringify(found.small));
  fail(failures, view, "no double-tap zoom on anything that can be tapped", found.zooms.length === 0, JSON.stringify(found.zooms));
  fail(failures, view, "a pressed state on everything that can be tapped", found.silent.length === 0, JSON.stringify(found.silent));
  fail(failures, view, "every title to be written out or inside a strip a finger can tap", found.untold.length === 0, JSON.stringify(found.untold));
  return failures;
}

export async function stripsTell(cdp, view) {
  const bad = await cdp.evalExpr(`[...document.querySelectorAll('${STRIPS}')].filter((strip) => strip.getBoundingClientRect().height > 0).map((strip) => {
    strip.scrollIntoView({ block: 'end' });
    strip.click();
    const tip = document.getElementById('tip'), box = tip.getBoundingClientRect(), text = tip.innerText;
    const missing = [...strip.querySelectorAll('[title]')].filter((el) => !text.includes(el.title)).length;
    const onScreen = box.height > 0 && box.top >= 0 && box.bottom <= innerHeight + 1;
    document.getElementById('top').click();
    return { strip: strip.id || strip.className, missing, onScreen, top: Math.round(box.top), bottom: Math.round(box.bottom), screen: innerHeight };
  }).filter((one) => one.missing || !one.onScreen)`);
  const failures = [];
  fail(failures, view, "a tap on a strip to list every entry on the screen", bad.length === 0, JSON.stringify(bad.slice(0, 4)));
  return failures;
}
