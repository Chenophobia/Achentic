export const HIVE_COLOURS = {
  Live: "16,185,129", "Ready for release": "245,158,11", Building: "59,130,246", Planned: "163,163,163",
};

function connections(features) {
  const indexes = new Map(features.map(({ name }, i) => [name.toLowerCase(), i]));
  const neighbours = features.map(() => new Set());
  features.forEach((feature, i) => {
    for (const name of feature.connections) {
      const j = indexes.get(name.toLowerCase());
      if (j === undefined || j === i) continue;
      neighbours[i].add(j);
      neighbours[j].add(i);
    }
  });
  const near = neighbours.map((set) => [...set].sort((a, b) => a - b));
  return { near, lines: near.flatMap((list, i) => list.filter((j) => j > i).map((j) => [i, j])) };
}

function spread({ near, lines }, previous, pinned) {
  const count = near.length;
  const groups = new Array(count);
  for (let i = 0; i < count; i++) {
    if (groups[i] !== undefined) continue;
    const pending = [i];
    groups[i] = i;
    for (const point of pending) {
      for (const neighbour of near[point]) {
        if (groups[neighbour] !== undefined) continue;
        groups[neighbour] = i;
        pending.push(neighbour);
      }
    }
  }
  const updating = previous.some(Boolean);
  const scale = updating ? Math.sqrt(count) * .8 : 1;
  const positions = Array.from({ length: count }, (_, i) => {
    if (previous[i]) return previous[i].map((value) => value * scale);
    const y = 1 - 2 * (i + .5) / count;
    const radius = Math.sqrt(1 - y * y);
    return [Math.cos(i * 2.4) * radius, y, Math.sin(i * 2.4) * radius];
  });
  for (let step = 0; step < 260; step++) {
    const forces = positions.map((point) => point.map((value) => -value * .05));
    const cool = .12 * (1 - step / 260) + .01;
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < i; j++) {
        if (pinned[i] && pinned[j]) continue;
        const delta = positions[i].map((value, k) => value - positions[j][k]);
        const distance = delta[0] ** 2 + delta[1] ** 2 + delta[2] ** 2 + .01;
        const repulsion = groups[i] === groups[j] ? .09 : .0045;
        for (let k = 0; k < 3; k++) {
          const force = repulsion * delta[k] / distance;
          forces[i][k] += force;
          forces[j][k] -= force;
        }
      }
    }
    for (const [i, j] of lines) {
      for (let k = 0; k < 3; k++) {
        const force = (positions[j][k] - positions[i][k]) * .16;
        forces[i][k] += force;
        forces[j][k] -= force;
      }
    }
    for (let i = 0; i < count; i++) {
      if (pinned[i]) continue;
      for (let k = 0; k < 3; k++) positions[i][k] += Math.max(-cool, Math.min(cool, forces[i][k]));
    }
  }
  if (updating) return positions.map((point, i) => {
    if (pinned[i]) return previous[i];
    const radius = Math.max(scale, Math.hypot(...point));
    return point.map((value) => value / radius);
  });
  const middle = [0, 1, 2].map((k) => {
    const values = positions.map((point) => point[k]);
    return (Math.max(...values) + Math.min(...values)) / 2;
  });
  const centered = positions.map((point) => point.map((value, k) => value - middle[k]));
  const far = Math.max(.001, ...centered.map((point) => Math.hypot(...point)));
  return centered.map((point) => {
    const normalized = point.map((value) => value / far);
    const radius = Math.hypot(...normalized);
    return normalized.map((value) => value * Math.max(radius, .001) ** -.35);
  });
}

function hive(canvas, dialog, open) {
  const ctx = canvas.getContext("2d");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const night = matchMedia("(prefers-color-scheme: dark)");
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const halos = Object.fromEntries(Object.values(HIVE_COLOURS).map((tone) => {
    const image = document.createElement("canvas");
    image.width = image.height = 128;
    const pen = image.getContext("2d");
    const glow = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [[0, .9], [.18, .42], [.5, .1], [1, 0]]) glow.addColorStop(at, `rgba(${tone},${alpha})`);
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 128, 128);
    return [tone, image];
  }));
  let features = [], lines = [], near = [], positions = [], phases = [], sparks = [], topology, hub = -1;
  let layout = new Map(), nextPhase = 0;
  let points = [], widths = [], ink, dark, width, height, density;
  let yaw = .5, pitch = .25, swingX = 0, swingY = 0, zoom = 1;
  let drag, hovered, focused, light = 0, seen = false, frame = 0, last = 0, clock = 0, born = motion.matches ? 1 : 0;
  const hot = () => features.findIndex(({ name }) => name === (focused ?? hovered));
  const tone = (i) => HIVE_COLOURS[features[i].state] ?? HIVE_COLOURS.Planned;
  const font = (bold) => `${bold ? 600 : 400} 14px ui-sans-serif,system-ui,sans-serif`;

  function measure() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    density = Math.min(2, devicePixelRatio);
    const style = getComputedStyle(canvas);
    ink = style.color;
    dark = style.colorScheme === "dark" || (style.colorScheme !== "light" && night.matches);
  }

  function paint() {
    const w = width, h = height;
    const pixelsWide = Math.round(w * density), pixelsHigh = Math.round(h * density);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    const still = motion.matches;
    const grow = 1 - (1 - born) ** 3;
    const radius = Math.min(w * .4, h * .47) * zoom * grow;
    const wide = Math.min(1.7, Math.max(1, w / h * .8));
    const active = hot();
    const lit = new Set(active < 0 ? [] : [active, ...near[active]]);
    const dim = (i) => lit.size && !lit.has(i) ? 1 - .65 * light : 1;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
    points = positions.map(([x, y, z], i) => {
      const turned = z * cy - x * sy;
      const breath = Math.sin(clock * .8 + phases[i]) * .018;
      const depth = turned * cx + y * sx;
      const scale = 3.4 / (3.4 - depth);
      return [w / 2 + (x * cy + z * sy) * radius * wide * scale, h / 2 + (y * cx - turned * sx + breath) * radius * scale, scale, depth];
    });
    const front = (i) => Math.min(1, .5 + .5 * (points[i][3] + 1) / 1.6);
    const big = Math.max(1, Math.min(1.5, w / 1000));
    const size = (i) => (4 + Math.min(8, near[i].length) * .9) * points[i][2] * big;
    const dotSize = (i) => size(i) * (i === active ? 1 + .35 * light : 1);
    const glow = (i, x, y, r) => ctx.drawImage(halos[tone(i)], x - r, y - r, r * 2, r * 2);
    const dot = (x, y, r, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    };

    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
    for (const [i, j] of lines) {
      const on = i === active || j === active;
      const [x, y] = points[i], [endX, endY] = points[j];
      const gradient = ctx.createLinearGradient(x, y, endX, endY);
      const alpha = (on ? .35 + .6 * light : (dark ? .5 : .6) * (front(i) + front(j)) / 2 * (lit.size ? 1 - .75 * light : 1)) * grow;
      gradient.addColorStop(0, `rgba(${tone(i)},${alpha})`);
      gradient.addColorStop(1, `rgba(${tone(j)},${alpha})`);
      ctx.strokeStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(endX, endY);
      if (on || dark) {
        ctx.globalAlpha = .25;
        ctx.lineWidth = on ? 7 : 4;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.lineWidth = on ? 1.8 : 1;
      ctx.stroke();
    }
    if (!still) for (const spark of sparks) {
      let [i, j] = lines[spark.line];
      if (spark.back) [i, j] = [j, i];
      const t = spark.at;
      const x = points[i][0] + (points[j][0] - points[i][0]) * t;
      const y = points[i][1] + (points[j][1] - points[i][1]) * t;
      ctx.globalAlpha = Math.sin(Math.PI * t) * grow * Math.min(dim(i), dim(j)) * front(i);
      glow(i, x, y, 10 * big);
      dot(x, y, 1.7 * big, dark ? "#fff" : `rgb(${tone(i)})`);
    }
    const order = points.map((_, i) => i).sort((a, b) => points[a][3] - points[b][3]);
    for (const i of order) {
      const beat = features[i].state === "Building" && !still ? 1 + .25 * Math.sin(clock * 3) : 1;
      ctx.globalAlpha = front(i) * dim(i) * grow * (dark ? 1 : .7);
      glow(i, points[i][0], points[i][1], dotSize(i) * (dark ? 6.5 : 5) * beat);
    }
    ctx.globalCompositeOperation = "source-over";
    for (const i of order) {
      const [x, y] = points[i], r = dotSize(i);
      ctx.globalAlpha = front(i) * dim(i) * grow;
      dot(x, y, r, `rgb(${tone(i)})`);
      ctx.globalAlpha *= dark ? .75 : .5;
      dot(x, y, r * .42, "#fff");
    }

    ctx.textAlign = "center";
    ctx.fillStyle = ink;
    const taken = [];
    if (active >= 0) order.splice(order.indexOf(active), 1);
    order.reverse();
    if (active >= 0) order.unshift(active);
    for (const i of order) {
      if (lit.size && !lit.has(i)) continue;
      const bold = i === active || i === hub;
      const max = w - 16;
      const half = Math.min(widths[i][Number(bold)], max) / 2;
      const x = Math.max(half + 2, Math.min(w - half - 2, points[i][0]));
      const y = points[i][1] + size(i) + 18;
      const box = [x - half - 6, y - 15, x + half + 6, y + 6];
      if (i !== active && (taken.some(([l, t, r, b]) => box[0] < r && l < box[2] && box[1] < b && t < box[3])
        || points.some(([px, py, , z], j) => j !== i && z > -.3 && px > box[0] && px < box[2] && py > box[1] && py < box[3]))) continue;
      taken.push(box);
      ctx.font = font(bold);
      ctx.globalAlpha = (lit.size ? 1 : Math.max(.5, front(i))) * Math.max(0, grow * 2 - 1);
      ctx.fillText(features[i].name, x, y, max);
    }
  }

  const visible = () => seen && !document.hidden && !dialog.open && canvas.isConnected;
  function sync() {
    if (!visible()) {
      cancelAnimationFrame(frame);
      frame = last = 0;
    } else if (!frame) {
      frame = requestAnimationFrame(loop);
    }
  }
  function loop(now) {
    frame = 0;
    if (!visible()) return;
    if (motion.matches) {
      born = 1;
      light = hot() < 0 ? 0 : 1;
    } else {
      const t = last ? Math.min(.05, (now - last) / 1000) : 0;
      last = now;
      clock += t;
      born = Math.min(1, born + t / 1.1);
      const active = hot() >= 0;
      light = Math.max(0, Math.min(1, light + (active ? t : -t) * 6));
      if (!drag) {
        const decay = .94 ** (t * 60);
        yaw += swingX * (1 - decay) / .06 + (active ? 0 : t * .1);
        pitch = Math.max(-1, Math.min(1, pitch + swingY * (1 - decay) / .06));
        swingX *= decay;
        swingY *= decay;
      }
      for (const spark of sparks) {
        if ((spark.at += t * spark.speed) <= 1) continue;
        spark.at = 0;
        spark.line = (spark.line + 5) % lines.length;
      }
    }
    if (width > 16 && height > 0) paint();
    if (!motion.matches) sync();
  }

  const eye = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; sync(); });
  const resize = () => { measure(); sync(); };
  const fit = new ResizeObserver(resize);
  const modal = new MutationObserver(sync);
  eye.observe(canvas);
  fit.observe(canvas);
  modal.observe(dialog, { attributes: true, attributeFilter: ["open"] });
  document.addEventListener("visibilitychange", sync, options);
  night.addEventListener("change", resize, options);
  motion.addEventListener("change", () => { swingX = swingY = last = 0; sync(); }, options);

  function at(event) {
    if (born < .3) return;
    const box = canvas.getBoundingClientRect();
    let best, far = 26;
    points.forEach(([x, y, , depth], i) => {
      const distance = Math.hypot(x - event.clientX + box.left, y - event.clientY + box.top) - depth * 4;
      if (distance >= far) return;
      far = distance;
      best = features[i]?.name;
    });
    return best;
  }
  function point(name) {
    if (name === hovered) return;
    hovered = name;
    canvas.style.cursor = hovered ? "pointer" : "";
    sync();
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
    swingX = swingY = 0;
    canvas.setPointerCapture(event.pointerId);
  }, options);
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) {
      if (event.pointerType === "mouse") point(at(event));
      return;
    }
    if (event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && event.pointerType !== "mouse" && Math.abs(dx) <= Math.abs(dy)) return;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    yaw += (swingX = dx * .006);
    pitch = Math.max(-1, Math.min(1, pitch + (swingY = dy * .005)));
    drag.x = event.clientX;
    drag.y = event.clientY;
    point(undefined);
    sync();
  }, options);
  canvas.addEventListener("pointerleave", () => point(undefined), options);
  canvas.addEventListener("lostpointercapture", (event) => {
    if (drag?.id === event.pointerId) drag = undefined;
  }, options);
  canvas.addEventListener("pointerup", (event) => {
    if (drag?.id !== event.pointerId) return;
    const { moved, x, y } = drag;
    drag = undefined;
    if (moved + Math.abs(x - event.clientX) + Math.abs(y - event.clientY) > 6) return;
    const name = at(event);
    if (name) open(name);
  }, options);

  return {
    update(items, graph) {
      features = items;
      near = graph.near;
      const next = JSON.stringify([items.map(({ name }) => name), graph.lines]);
      if (next !== topology) {
        topology = next;
        points = [];
        lines = graph.lines;
        const names = items.map(({ name }) => name);
        const neighbours = near.map((list) => JSON.stringify(list.map((i) => names[i]).sort()));
        const previous = names.map((name) => layout.get(name));
        const pinned = layout.size ? previous.map((entry, i) => entry?.neighbours === neighbours[i]) : [];
        const seeds = previous.map((entry) => entry?.position);
        positions = pinned.length && pinned.every(Boolean) ? seeds : spread(graph, seeds, pinned);
        phases = previous.map((entry) => entry?.phase ?? nextPhase++ * 1.7);
        layout = new Map(names.map((name, i) => [name, { neighbours: neighbours[i], position: positions[i], phase: phases[i] }]));
        const counts = near.map((list) => list.length);
        hub = counts.indexOf(Math.max(...counts));
        widths = items.map(({ name }) => [false, true].map((bold) => {
          ctx.font = font(bold);
          return ctx.measureText(name).width;
        }));
        sparks = Array.from({ length: Math.min(14, lines.length) }, (_, i) => ({
          line: (i * 7) % lines.length, at: i / 14, speed: .25 + (i % 5) * .06, back: i % 2,
        }));
      }
      sync();
    },
    focus(name) { focused = name; sync(); },
    zoom(factor) { zoom = Math.max(.6, Math.min(2, zoom * factor)); sync(); },
    stop() {
      eye.disconnect();
      fit.disconnect();
      modal.disconnect();
      listeners.abort();
      cancelAnimationFrame(frame);
    },
  };
}

export function projectHive({ make, label, closeButton, dialog, status, points }) {
  const canvas = make("canvas", { "aria-hidden": "true" });
  const keys = make("div", { class: "hive-keys", role: "group", "aria-label": "Features in the hive" });
  const legend = Object.entries(HIVE_COLOURS).map(([state, tone]) => {
    const item = label(state, "");
    item.style.setProperty("--tone", `rgb(${tone})`);
    return item;
  });
  const button = (text, name, factor) => make("button", {
    class: "plain", "aria-label": name, onclick: () => drawing.zoom(factor),
  }, text);
  const root = make("section", { class: "hive", "aria-label": "Hive" }, canvas, keys,
    make("div", { class: "hive-controls" },
      make("p", { class: "soft" }, legend, make("span", {}, "Drag to turn. Press a dot to open it.")),
      make("div", {}, button("−", "Zoom out", 1 / 1.2), button("+", "Zoom in", 1.2))));
  const buttons = new Map();
  let items = [], graph, data, selected, details;
  const drawing = hive(canvas, dialog, open);

  function open(name) {
    const index = items.findIndex((feature) => feature.name === name);
    if (index < 0) return;
    const item = items[index];
    const linked = graph.near[index].map((i) => items[i].name);
    const next = JSON.stringify([name, item.state, item.points, linked]);
    if (next === details && dialog.open) return;
    selected = name;
    details = next;
    const heading = make("h2", { id: "title", tabIndex: -1, autofocus: true }, name);
    const oldFocus = dialog.contains(document.activeElement) && document.activeElement;
    dialog.className = "hive-feature";
    dialog.replaceChildren(
      make("div", { class: "top" }, heading, closeButton()), status(item), points(item),
      make("h3", {}, "Connected to"),
      linked.length ? make("ul", { class: "hive-neighbours" }, linked.map((neighbour) =>
        make("li", {}, make("button", { onclick: () => open(neighbour) }, neighbour))))
        : make("p", { class: "soft" }, "No connections recorded."));
    if (!dialog.open) dialog.showModal();
    else {
      const sameFocus = [...dialog.querySelectorAll("button")].find((one) => oldFocus && one.textContent === oldFocus.textContent);
      (sameFocus ?? heading).focus();
    }
  }

  return {
    root,
    update(features) {
      const next = JSON.stringify(features.map(({ name, state, connections, points }) => [name, state, connections, points]));
      if (data === next) return;
      data = next;
      const order = new Map(items.map(({ name }, i) => [name, i]));
      items = [...features].sort((a, b) => (order.get(a.name) ?? order.size) - (order.get(b.name) ?? order.size));
      graph = connections(items);
      drawing.update(items, graph);
      const names = new Set(items.map(({ name }) => name));
      for (const [name, control] of buttons) {
        if (names.has(name)) continue;
        control.remove();
        buttons.delete(name);
      }
      items.forEach(({ name, state }, i) => {
        let control = buttons.get(name);
        if (!control) {
          control = make("button", {
            "aria-haspopup": "dialog", onfocus: () => drawing.focus(name),
            onblur: () => drawing.focus(undefined), onclick: () => open(name),
          }, name);
          buttons.set(name, control);
        }
        control.setAttribute("aria-label", `${name}, ${state}`);
        if (keys.children[i] !== control) keys.insertBefore(control, keys.children[i] ?? null);
      });
      if (dialog.open && dialog.classList.contains("hive-feature")) {
        if (names.has(selected)) open(selected);
        else dialog.close();
      }
    },
    stop() {
      drawing.stop();
      if (dialog.open && dialog.classList.contains("hive-feature")) dialog.close();
    },
  };
}
