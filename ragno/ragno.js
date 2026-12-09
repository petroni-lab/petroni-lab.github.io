// Swarm of RAGNOs: spiders crawl over a grid of papers ("Literature"), light up the ones
// they pick, leave a thread back to their search loop, then carry the result home to the
// extraction line. Click a cell to send the nearest spider there.

(() => {
  const stage = document.querySelector(".ragno-stage");
  const canvas = stage?.querySelector("canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const PITCH = 18; // grid step
  const CELL = 12; // cell size
  const BAND = 150; // space under the grid for loops, spiders and the extraction line
  const GRID_TOP = 34;
  const SPEED = 75; // px/s
  const HOLD = 7; // seconds a picked cell stays lit before fading
  const FADE = 5;
  const THREAD_LIFE = 14;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let W = 0, H = 0, cols = 0, rows = 0, gx = 0, gridW = 0, gridBottom = 0;
  let litAt, nests, spiders, threads, pulses, busY, busEnd, colors;
  let t = 0;

  function readColors() {
    const style = getComputedStyle(document.documentElement);
    const v = (name) => style.getPropertyValue(name).trim();
    const dark = document.documentElement.dataset.theme === "dark";
    colors = {
      cell: v("--line"),
      blue: dark ? "#7aa7f0" : "#2f63c0",
      green: v("--accent"),
      ink: v("--ink"),
      muted: v("--muted"),
      dot: dark ? "#1f5d47" : "#3fbf6f",
    };
  }

  const cellX = (i) => gx + (i % cols) * PITCH + CELL / 2;
  const cellY = (i) => GRID_TOP + Math.floor(i / cols) * PITCH + CELL / 2;

  function layout() {
    const box = stage.getBoundingClientRect();
    W = box.width;
    H = box.height;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const containerW = Math.min(1040, W - 32);
    cols = Math.floor((containerW + PITCH - CELL) / PITCH);
    gridW = cols * PITCH - (PITCH - CELL);
    gx = (W - gridW) / 2;
    rows = Math.max(6, Math.floor((H - BAND - GRID_TOP) / PITCH));
    gridBottom = GRID_TOP + rows * PITCH;
    litAt = new Float64Array(cols * rows).fill(-1e9);

    const n = clamp(Math.round(gridW / 170), 3, 6);
    const loopY = gridBottom + 34;
    const homeY = loopY + 50;
    busY = homeY + 32;
    busEnd = gx + gridW;
    nests = Array.from({ length: n }, (_, k) => ({
      x: gx + ((k + 0.5) * gridW) / n,
      loopY,
      homeY,
      rot: rand(0, Math.PI * 2),
    }));
    spiders = nests.map((nest) => ({
      nest,
      x: nest.x,
      y: nest.homeY,
      a: -Math.PI / 2,
      state: "home",
      wait: rand(0.3, 2.5),
      targets: [],
      phase: rand(0, 6),
      moving: 0,
    }));
    threads = [];
    pulses = [];
  }

  function pickCell(nest) {
    for (let k = 0; k < 40; k++) {
      const col = clamp(Math.round((nest.x - gx) / PITCH + rand(-0.3, 0.3) * cols), 0, cols - 1);
      const row = Math.floor(rand(0, rows));
      const i = row * cols + col;
      if (t - litAt[i] > HOLD + FADE) return i;
    }
    return null;
  }

  function send(s, cell) {
    if (s.state === "catch") s.targets.splice(1, 0, cell);
    else if (s.state === "out") s.targets.unshift(cell);
    else {
      s.targets = [cell];
      s.state = "out";
    }
  }

  // Walk towards (tx, ty); returns true on arrival.
  function walk(s, tx, ty, dt) {
    const dx = tx - s.x;
    const dy = ty - s.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return true;
    const want = Math.atan2(dy, dx);
    let diff = want - s.a;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    s.a += clamp(diff, -5 * dt, 5 * dt);
    const speed = SPEED * (0.35 + 0.65 * Math.max(0, Math.cos(diff)));
    const step = Math.min(dist, speed * dt);
    if (dist < 16) {
      s.x += (dx / dist) * step;
      s.y += (dy / dist) * step;
    } else {
      s.x += Math.cos(s.a) * step;
      s.y += Math.sin(s.a) * step;
    }
    // Stay on the grid while turning, so spiders don't wander over the labels.
    s.x = clamp(s.x, gx, gx + gridW);
    s.y = Math.max(s.y, GRID_TOP + 4);
    s.phase += step * 0.35;
    s.moving = 1;
    return false;
  }

  function update(dt) {
    t += dt;
    for (const s of spiders) {
      const nest = s.nest;
      s.moving = 0;
      nest.rot += dt * (s.state === "home" ? 0.7 : 3.2);

      if (s.state === "home") {
        s.wait -= dt;
        if (s.wait <= 0) {
          const count = Math.floor(rand(2, 5));
          s.targets = [];
          for (let k = 0; k < count; k++) {
            const c = pickCell(nest);
            if (c !== null) s.targets.push(c);
          }
          s.state = s.targets.length ? "out" : "home";
          s.wait = rand(1, 3);
        }
      } else if (s.state === "out") {
        const c = s.targets[0];
        if (walk(s, cellX(c), cellY(c), dt)) {
          s.state = "catch";
          s.wait = 0.45;
          litAt[c] = t;
          threads.push({ nest, cell: c, born: t });
        }
      } else if (s.state === "catch") {
        s.wait -= dt;
        if (s.wait <= 0) {
          s.targets.shift();
          s.state = s.targets.length ? "out" : "back";
        }
      } else if (s.state === "back") {
        if (walk(s, nest.x, nest.homeY, dt)) {
          s.state = "home";
          s.wait = rand(1.5, 4.5);
          pulses.push({ nest, born: t });
        }
      }

      if (s.state === "home") {
        let diff = -Math.PI / 2 - s.a;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        s.a += clamp(diff, -3 * dt, 3 * dt);
      }
    }
    threads = threads.filter((th) => t - th.born < THREAD_LIFE);
    pulses = pulses.filter((p) => (t - p.born) * 180 < busY - p.nest.homeY + busEnd - p.nest.x + 40);
  }

  function drawGrid() {
    ctx.fillStyle = colors.cell;
    ctx.beginPath();
    for (let i = 0; i < cols * rows; i++) {
      ctx.rect(cellX(i) - CELL / 2, cellY(i) - CELL / 2, CELL, CELL);
    }
    ctx.fill();

    ctx.fillStyle = colors.blue;
    for (let i = 0; i < cols * rows; i++) {
      const age = t - litAt[i];
      if (age > HOLD + FADE) continue;
      const pop = age < 0.25 ? 1 + 0.35 * Math.sin((age / 0.25) * Math.PI) : 1;
      ctx.globalAlpha = age < HOLD ? 1 : 1 - (age - HOLD) / FADE;
      const s = CELL * pop;
      ctx.fillRect(cellX(i) - s / 2, cellY(i) - s / 2, s, s);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = colors.muted;
    ctx.font = "600 13px 'Public Sans', sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("Literature", gx + gridW, GRID_TOP - 10);
    ctx.font = "400 13px 'Public Sans', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Click a cell to send a spider", gx, GRID_TOP - 10);
  }

  function drawThreads() {
    ctx.strokeStyle = colors.blue;
    ctx.lineWidth = 0.8;
    for (const th of threads) {
      ctx.globalAlpha = 0.55 * (1 - (t - th.born) / THREAD_LIFE);
      ctx.beginPath();
      ctx.moveTo(th.nest.x, th.nest.loopY - 16);
      ctx.lineTo(cellX(th.cell), cellY(th.cell));
      ctx.stroke();
    }
    // Live silk from the loop to every spider that is out.
    ctx.globalAlpha = 0.7;
    for (const s of spiders) {
      if (s.state === "home") continue;
      ctx.beginPath();
      ctx.moveTo(s.nest.x, s.nest.loopY - 16);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawStructure() {
    ctx.strokeStyle = colors.green;
    ctx.fillStyle = colors.green;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Extraction line: down from each nest, then right.
    const r = 10;
    ctx.beginPath();
    for (const nest of nests) {
      ctx.moveTo(nest.x, nest.loopY + 16);
      ctx.lineTo(nest.x, busY - r);
      ctx.quadraticCurveTo(nest.x, busY, nest.x + r, busY);
    }
    ctx.moveTo(nests[0].x + r, busY);
    ctx.lineTo(busEnd, busY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(busEnd + 8, busY);
    ctx.lineTo(busEnd - 2, busY - 6);
    ctx.lineTo(busEnd - 2, busY + 6);
    ctx.closePath();
    ctx.fill();

    ctx.font = "700 12px 'Public Sans', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0.14em";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("EXTRACTION", busEnd, busY + 10);
    ctx.textBaseline = "alphabetic";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    // Search loops: a rotating open circle with an arrowhead.
    for (const nest of nests) {
      const R = 15;
      const end = nest.rot + Math.PI * 1.65;
      ctx.beginPath();
      ctx.arc(nest.x, nest.loopY, R, nest.rot, end);
      ctx.stroke();
      const hx = nest.x + Math.cos(end) * R;
      const hy = nest.loopY + Math.sin(end) * R;
      const dir = end + Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(dir) * 5, hy + Math.sin(dir) * 5);
      ctx.lineTo(hx + Math.cos(dir + 2.4) * 5, hy + Math.sin(dir + 2.4) * 5);
      ctx.lineTo(hx + Math.cos(dir - 2.4) * 5, hy + Math.sin(dir - 2.4) * 5);
      ctx.closePath();
      ctx.fill();
    }

    // Results travelling to extraction.
    for (const p of pulses) {
      let d = (t - p.born) * 180;
      const down = busY - p.nest.homeY;
      let x, y;
      if (d < down) {
        x = p.nest.x;
        y = p.nest.homeY + d;
      } else {
        x = Math.min(busEnd, p.nest.x + (d - down));
        y = busY;
      }
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Leg layout, front to back: hip angle and how much the lower leg bends.
  const LEGS = [
    [0.55, -0.55],
    [1.25, -0.25],
    [1.9, 0.25],
    [2.55, 0.5],
  ];
  const DOTS = [[-8.5, -1.6], [-5.5, 2.2], [-4.2, -2.4], [-7.6, 2.6], [-10.6, 0.6], [-3.4, 0.2], [-6.6, -0.2]];

  function drawSpider(s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.a);
    ctx.scale(1.25, 1.25);
    ctx.strokeStyle = colors.ink;
    ctx.fillStyle = colors.ink;
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    for (const side of [-1, 1]) {
      LEGS.forEach(([hip, bend], i) => {
        const swing = Math.sin(s.phase + (i % 2 ? Math.PI : 0) + (side > 0 ? Math.PI : 0)) * 0.25 * s.moving;
        const a = hip + swing;
        const bx = 2.5 - i * 1.3;
        const kx = bx + Math.cos(a) * 8;
        const ky = side * Math.sin(a) * 8;
        const fx = kx + Math.cos(a + bend) * 9;
        const fy = ky + side * Math.sin(a + bend) * 9;
        ctx.moveTo(bx, 0);
        ctx.lineTo(kx, ky);
        ctx.lineTo(fx, fy);
      });
    }
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-6.5, 0, 6.8, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(2.6, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.dot;
    for (const [x, y] of DOTS) {
      ctx.beginPath();
      ctx.arc(x, y, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawGrid();
    drawThreads();
    drawStructure();
    spiders.forEach(drawSpider);
  }

  // Reduced motion: run the swarm for a while off-screen and show one still frame.
  function still() {
    for (let k = 0; k < 600; k++) update(1 / 30);
    draw();
  }

  let last = null;
  function frame(now) {
    if (reduceMotion.matches) {
      last = null;
      return;
    }
    const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // Set up once fonts are ready, so canvas labels use the site font.
  function start() {
    readColors();
    layout();
    if (reduceMotion.matches) still();
    else requestAnimationFrame(frame);

    canvas.addEventListener("click", (event) => {
      const box = canvas.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const col = Math.floor((x - gx) / PITCH);
      const row = Math.floor((y - GRID_TOP) / PITCH);
      if (col < 0 || col >= cols || row < 0 || row >= rows) return;
      const cell = row * cols + col;
      let best = spiders[0];
      for (const s of spiders) {
        if (Math.hypot(s.x - x, s.y - y) < Math.hypot(best.x - x, best.y - y)) best = s;
      }
      send(best, cell);
      if (reduceMotion.matches) still();
    });

    new MutationObserver(() => {
      readColors();
      if (reduceMotion.matches) draw();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    let resizeTimer;
    new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const box = stage.getBoundingClientRect();
        if (box.width === W && box.height === H) return;
        layout();
        if (reduceMotion.matches) still();
      }, 100);
    }).observe(stage);

    reduceMotion.addEventListener("change", () => (reduceMotion.matches ? still() : requestAnimationFrame(frame)));
  }

  if (document.fonts?.ready) document.fonts.ready.then(start);
  else start();
})();
