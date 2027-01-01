// Measures what is drawn right now. When a dialog is open only the dialog is
// measured, because the page behind it cannot be reached. `touch` adds what a
// finger needs: 44 by 44, no double-tap zoom and a pressed state.

const SCRIPT = (touch) => `(() => {
  const root = document.querySelector('dialog[open], #login:not(.hidden)') ?? document.body;
  const seen = (el) => {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  };
  const all = [root, ...root.querySelectorAll('*')].filter(seen).filter((el) => !el.closest('.sr-only, svg'));
  const name = (el) => [el.tagName, el.id, (el.textContent || el.value || '').trim().slice(0, 30)].filter(Boolean).join(' ');
  const controls = all.filter((el) => el.matches('button, a[href], summary, input, textarea'));
  const active = [];
  const walk = (rules) => [...rules].forEach((rule) => {
    if (rule.selectorText?.includes(':active')) active.push(rule.selectorText.replaceAll(':active', ''));
    if (rule.cssRules) walk(rule.cssRules);
  });
  [...document.styleSheets].forEach((sheet) => walk(sheet.cssRules));
  const texts = all.filter((el) => [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()));

  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (colour) => {
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = colour;
    paint.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const ground = (el) => {
    const layers = [];
    for (let node = el; node; node = node.parentElement) {
      const colour = rgba(getComputedStyle(node).backgroundColor);
      if (colour[3] > 0) layers.push(colour);
      if (colour[3] === 1) break;
    }
    return layers.reduceRight((under, layer) => over(layer, under), [255, 255, 255]);
  };
  const light = (rgb) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (el, colour) => {
    const under = ground(el);
    let alpha = 1;
    for (let node = el; node; node = node.parentElement) alpha *= Number(getComputedStyle(node).opacity);
    const text = rgba(colour);
    const [high, low] = [light(over([...text.slice(0, 3), text[3] * alpha], under)), light(under)].sort((a, b) => b - a);
    return (high + 0.05) / (low + 0.05);
  };
  const faint = texts
    .filter((el) => !el.closest('[aria-hidden="true"], :disabled'))
    .map((el) => [el, ratio(el, getComputedStyle(el).color)])
    .concat(controls.filter((el) => el.placeholder && !el.value).map((el) => [el, ratio(el, getComputedStyle(el, '::placeholder').color)]))
    .filter(([, found]) => found < 4.5)
    .map(([el, found]) => name(el) + ' ' + found.toFixed(2));

  const broken = [];
  for (const el of texts) {
    const room = el.closest('div, li, p, button, dialog')?.clientWidth ?? innerWidth;
    for (const node of el.childNodes) {
      if (node.nodeType !== 3 || el.closest('pre, code, table')) continue;
      for (const word of node.textContent.matchAll(/[A-Za-z]{4,}/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const rects = range.getClientRects();
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (rects.length > 1 && word[0].length * size * 0.65 < room / 2) broken.push(word[0]);
      }
    }
  }

  const overlapping = [];
  const boxes = controls.filter((el) => !el.closest('#nav, #toasts, #nynotice'));
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      if (a.contains(b) || b.contains(a)) continue;
      const one = a.getBoundingClientRect(), two = b.getBoundingClientRect();
      if (one.left < two.right - 1 && one.right > two.left + 1 && one.top < two.bottom - 1 && one.bottom > two.top + 1) overlapping.push(name(a) + ' / ' + name(b));
    }
  }

  const wide = document.querySelector('dialog[open]') ?? document.documentElement;
  const contained = (el) => {
    for (let node = el.parentElement; node && node !== root; node = node.parentElement) if (getComputedStyle(node).overflowX !== 'visible') return true;
    return false;
  };
  return {
    sideways: wide.scrollWidth > wide.clientWidth + 1,
    past: all.filter((el) => !contained(el)).filter((el) => { const box = el.getBoundingClientRect(); return box.right > innerWidth + 1 || box.left < -1; }).map(name),
    small: ${touch} ? controls.filter((el) => { const box = el.getBoundingClientRect(); return box.width < 43.5 || box.height < 43.5; }).map((el) => name(el) + ' ' + Math.round(el.getBoundingClientRect().width) + 'x' + Math.round(el.getBoundingClientRect().height)) : [],
    zooms: ${touch} ? controls.filter((el) => getComputedStyle(el).touchAction !== 'manipulation').map(name) : [],
    silent: ${touch} ? controls.filter((el) => !el.matches('input, textarea') && !active.some((selector) => el.matches(selector))).map(name) : [],
    tiny: texts.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 11.5).map(name),
    fields: controls.filter((el) => el.matches('input, textarea') && parseFloat(getComputedStyle(el).fontSize) < 16).map(name),
    cut: texts.filter((el) => getComputedStyle(el).display !== 'inline' && !el.matches('input, textarea') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto').map(name),
    faint,
    broken,
    overlapping,
  };
})()`;

const WANTED = {
  past: "nothing reaching past the left or right edge",
  small: "everything pressable at least 44 by 44",
  zooms: "no double-tap zoom on anything pressable",
  silent: "a pressed state on everything pressable",
  tiny: "no text under 12px",
  fields: "text fields of at least 16px",
  cut: "no text cut off",
  faint: "text contrast of at least 4.5 to 1",
  broken: "words wrapping at spaces",
  overlapping: "no two controls overlapping",
};

export async function sound(cdp, view, { touch = false } = {}) {
  const report = await cdp.evalExpr(SCRIPT(touch));
  const failures = report.sideways ? [`${view}: expected no sideways scroll`] : [];
  for (const [key, what] of Object.entries(WANTED)) {
    if (report[key].length) failures.push(`${view}: expected ${what}, found ${JSON.stringify([...new Set(report[key])].slice(0, 6))}`);
  }
  return failures;
}
