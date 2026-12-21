import { expectThat } from "./expect.mjs";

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
  const all = [...document.querySelectorAll('body *')].filter(visible);

  const overflow = all.filter((el) => !insideScroller(el)).filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.right > vw + 1 || rect.left < -1;
  }).map((el) => el.id || el.className || el.tagName);
  const sideScroll = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;

  const controls = [...document.querySelectorAll("button, a[href], [role='button'], .tl, tr.r, .ny, .tab, .cell")].filter(visible);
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
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
      const style = getComputedStyle(el);
      const clamped = style.webkitLineClamp !== 'none' || style.textOverflow === 'ellipsis';
      if (!clamped) cutOff.push(\`\${el.className || el.tagName}: \${el.textContent.slice(0, 40)}\`);
    }
  }

  const fields = [...document.querySelectorAll('input, textarea')].filter(visible);
  const smallFields = fields.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 15.5).map((el) => el.id);

  const wordBreakBad = [];
  for (const el of document.querySelectorAll('.tl .ti, .ny .t, #tabsin .tab')) {
    if (!visible(el)) continue;
    const style = getComputedStyle(el);
    if (style.overflowWrap === 'anywhere' || style.wordBreak === 'break-all') wordBreakBad.push(el.className || el.tagName);
  }

  const rects = [...document.querySelectorAll("button, a[href], .tab, .pb")].filter(visible).map((el) => el.getBoundingClientRect());
  let overlap = false;
  for (let i = 0; i < rects.length && !overlap; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) { overlap = true; break; }
    }
  }

  return { overflow, sideScroll, tiny, tooSmall, tooSmallRunning, smallFields, cutOff, wordBreakBad, overlap };
})()`;

export async function layoutSound(cdp, view) {
  const report = await cdp.evalExpr(PAGE_SCRIPT);
  expectThat(`${view}: the document does not scroll sideways`, !report.sideScroll, JSON.stringify(report.overflow));
  expectThat(
    `${view}: no visible element reaches past the left or right edge outside the tabs or census scrollers`,
    report.overflow.length === 0,
    JSON.stringify(report.overflow),
  );
  expectThat(`${view}: no two controls overlap`, !report.overlap, "two control rectangles intersect");
  expectThat(`${view}: every control is at least 44 by 44 CSS pixels`, report.tiny.length === 0, JSON.stringify(report.tiny));
  expectThat(`${view}: no text is smaller than 12px`, report.tooSmall.length === 0, JSON.stringify(report.tooSmall));
  expectThat(`${view}: ticket titles and running text are at least 15px`, report.tooSmallRunning.length === 0, JSON.stringify(report.tooSmallRunning));
  expectThat(`${view}: every text field has a font size of at least 16px`, report.smallFields.length === 0, JSON.stringify(report.smallFields));
  expectThat(`${view}: no text is cut off without an ellipsis or a clamp`, report.cutOff.length === 0, JSON.stringify(report.cutOff.slice(0, 5)));
  expectThat(
    `${view}: project names and ticket titles wrap at spaces and hyphens only`,
    report.wordBreakBad.length === 0,
    JSON.stringify(report.wordBreakBad),
  );
}
