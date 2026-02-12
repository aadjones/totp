// ── Configuration ────────────────────────────────────────────────
const PERIOD = 30; // seconds per code
const ART_W = 520;
const ART_H = 130;
const RING_R = 16;
const CIRC = 2 * Math.PI * RING_R;
const SVG_NS = 'http://www.w3.org/2000/svg';

// ── System Catalog ──────────────────────────────────────────────
// Each system bundles identity + visuals + renderer into one unit.
const SYSTEMS = {
  'Dept. of Clouds': {
    name: 'Dept. of Clouds',
    account: 'cirrus@gov.sky',
    offset: 0,
    hue: 215,
    color: '#4a9eff',
    secret: 48271,
    renderer: 'renderFlowField',
  },
  "Nat'l Pixel Authority": {
    name: "Nat'l Pixel Authority",
    account: 'raster@npa.gov',
    offset: 8,
    hue: 14,
    color: '#ff6b4a',
    secret: 16807,
    renderer: 'renderMandala',
  },
  'Bureau of Echoes': {
    name: 'Bureau of Echoes',
    account: 'resonance@boe.int',
    offset: 15,
    hue: 148,
    color: '#4aff8b',
    secret: 65539,
    renderer: 'renderWaves',
  },
  'Form 27-B/6': {
    name: 'Form 27-B/6',
    account: 'requisition@void.gov',
    offset: 23,
    hue: 310,
    color: '#ff4adb',
    secret: 75253,
    renderer: 'renderCells',
  },
  'AutoCat': {
    name: 'AutoCat',
    account: 'meow@autocat.io',
    offset: 5,
    hue: 35,
    color: '#ffb84a',
    secret: 31337,
    renderer: 'renderCats',
  },
};

const SYSTEM_NAMES = Object.keys(SYSTEMS);

// Which systems occupy the 4 active slots
let activeSlots = ['Dept. of Clouds', "Nat'l Pixel Authority", 'Bureau of Echoes', 'Form 27-B/6'];


// ── Seeded PRNG (Mulberry32) ─────────────────────────────────────
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── TOTP Code Generation (splitmix32 finalizer) ──────────────────
function totpCode(secret, step) {
  let h = secret ^ Math.imul(step, 2654435761);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 13), 0x45d9f3b);
  h = (h ^ (h >>> 16)) >>> 0;
  return h % 1000000;
}

// ── State ────────────────────────────────────────────────────────
let buffers = [];
let currentSteps = [];
let refs = [];
let layoutMode = 'phone'; // 'phone' | 'grid'
let debugOpen = false;

// ── DOM helpers ──────────────────────────────────────────────────
function el(tag, className, parent) {
  let e = document.createElement(tag);
  if (className) e.className = className;
  if (parent) parent.appendChild(e);
  return e;
}

function svgEl(tag, attrs, parent) {
  let e = document.createElementNS(SVG_NS, tag);
  for (let k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

// ── DOM Building ─────────────────────────────────────────────────
function buildUI() {
  let layout = el('div', null, document.body);
  layout.id = 'layout';

  // Phone frame (visual background spanning left column)
  el('div', 'phone-frame', layout);

  // Phone header area (row 1, col 1)
  let headerArea = el('div', 'phone-header-area', layout);
  let bar = el('div', 'status-bar', headerArea);
  let timeSpan = el('span', null, bar);
  let now = new Date();
  timeSpan.textContent =
    now.getHours() + ':' + String(now.getMinutes()).padStart(2, '0');
  let dots = el('span', null, bar);
  dots.style.letterSpacing = '2px';
  dots.textContent = '\u2022\u2022\u2022\u2022';
  let titleDiv = el('div', 'phone-title', headerArea);
  let h1 = el('h1', null, titleDiv);
  h1.textContent = 'Authenticator';

  // Entry + art cell pairs (rows 2–5)
  for (let i = 0; i < activeSlots.length; i++) {
    let e = SYSTEMS[activeSlots[i]];
    let gridRow = String(i + 2);

    // Entry (left column)
    let entry = el('div', 'entry', layout);
    entry.style.gridRow = gridRow;
    entry.style.gridColumn = '1';

    let row = el('div', 'entry-row', entry);

    let icon = el('div', 'entry-icon', row);
    icon.style.background = e.color;
    let iconLetter = el('span', null, icon);
    iconLetter.textContent = e.name[0];

    let main = el('div', 'entry-main', row);

    let codeWrap = el('div', 'entry-code', main);
    let digits = el('span', 'code-digits', codeWrap);
    digits.textContent = '--- ---';

    let nameDiv = el('div', 'entry-name', main);
    nameDiv.textContent = e.name;

    let acctDiv = el('div', 'entry-account', main);
    acctDiv.textContent = e.account;

    // Countdown ring (SVG)
    let timerWrap = el('div', 'entry-timer', row);
    let svg = svgEl('svg', { viewBox: '0 0 40 40' }, timerWrap);

    svgEl(
      'circle',
      { cx: 20, cy: 20, r: RING_R, class: 'ring-bg' },
      svg
    );

    let ringFg = svgEl(
      'circle',
      {
        cx: 20,
        cy: 20,
        r: RING_R,
        class: 'ring-fg',
        stroke: e.color,
        'stroke-dasharray': CIRC,
        'stroke-dashoffset': 0,
      },
      svg
    );

    let ringText = svgEl(
      'text',
      { x: 20, y: 21, class: 'ring-text' },
      svg
    );
    ringText.textContent = '30';

    // Art cell (right column, same row)
    let cell = el('div', 'art-cell', layout);
    cell.id = 'art-' + i;
    cell.style.gridRow = gridRow;
    cell.style.gridColumn = '2';

    let label = el('div', 'art-label', cell);
    label.textContent = e.name;

    refs.push({
      digits: digits,
      codeWrap: codeWrap,
      ring: ringFg,
      ringText: ringText,
      entryDiv: entry,
    });
  }

  // Bottom spacer (rounds out the phone frame)
  let spacer = el('div', 'phone-spacer', layout);
  spacer.style.gridRow = '6';
  spacer.style.gridColumn = '1';
}

// ── Grid Layout Builder ─────────────────────────────────────────
function buildGridUI() {
  let layout = el('div', null, document.body);
  layout.id = 'layout';
  layout.classList.add('layout-grid');

  // App shell
  let shell = el('div', 'grid-shell', layout);

  let titleBar = el('div', 'grid-titlebar', shell);
  let titleText = el('span', null, titleBar);
  titleText.textContent = 'Authenticator';

  let grid = el('div', 'grid-inner', shell);

  for (let i = 0; i < activeSlots.length; i++) {
    let e = SYSTEMS[activeSlots[i]];

    let card = el('div', 'grid-card', grid);

    // Art area (canvas goes here)
    let artArea = el('div', 'grid-art', card);
    artArea.id = 'art-' + i;

    // Countdown ring — top-right overlay
    let timerWrap = el('div', 'grid-timer', card);
    let svg = svgEl('svg', { viewBox: '0 0 40 40' }, timerWrap);

    svgEl(
      'circle',
      { cx: 20, cy: 20, r: RING_R, class: 'ring-bg' },
      svg
    );

    let ringFg = svgEl(
      'circle',
      {
        cx: 20,
        cy: 20,
        r: RING_R,
        class: 'ring-fg',
        stroke: e.color,
        'stroke-dasharray': CIRC,
        'stroke-dashoffset': 0,
      },
      svg
    );

    let ringText = svgEl(
      'text',
      { x: 20, y: 21, class: 'ring-text' },
      svg
    );
    ringText.textContent = '30';

    // Caption area: icon + code + name
    let caption = el('div', 'grid-caption', card);

    let icon = el('div', 'entry-icon grid-icon', caption);
    icon.style.background = e.color;
    let iconLetter = el('span', null, icon);
    iconLetter.textContent = e.name[0];

    let textWrap = el('div', 'grid-text', caption);

    let codeWrap = el('div', 'entry-code', textWrap);
    let digits = el('span', 'code-digits', codeWrap);
    digits.textContent = '--- ---';

    let nameDiv = el('div', 'entry-name', textWrap);
    nameDiv.textContent = e.name;

    refs.push({
      digits: digits,
      codeWrap: codeWrap,
      ring: ringFg,
      ringText: ringText,
      entryDiv: card,
    });
  }
}

// ── Debug Panel ─────────────────────────────────────────────────
function buildDebugPanel() {
  let panel = el('div', 'debug-panel', document.body);
  panel.id = 'debug-panel';

  // Layout section
  let layoutTitle = el('div', 'debug-title', panel);
  layoutTitle.textContent = 'Layout';

  let modes = [
    { id: 'phone', label: 'Phone + Art' },
    { id: 'grid', label: '2\u00d72 Grid' },
  ];

  let layoutRow = el('div', 'debug-row', panel);
  modes.forEach(function (m) {
    let btn = el('button', 'debug-btn', layoutRow);
    btn.textContent = m.label;
    btn.dataset.mode = m.id;
    if (m.id === layoutMode) btn.classList.add('active');
    btn.addEventListener('click', function () {
      if (layoutMode === m.id) return;
      switchLayout(m.id);
      layoutRow
        .querySelectorAll('.debug-btn')
        .forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
    });
  });

  // System assignment section
  let sysTitle = el('div', 'debug-title', panel);
  sysTitle.textContent = 'Systems';
  sysTitle.style.marginTop = '6px';

  for (let i = 0; i < activeSlots.length; i++) {
    let row = el('div', 'debug-assign', panel);

    let label = el('span', 'debug-assign-label', row);
    label.textContent = 'Slot ' + (i + 1);

    let select = document.createElement('select');
    select.className = 'debug-select';
    row.appendChild(select);

    SYSTEM_NAMES.forEach(function (name) {
      let opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      if (name === activeSlots[i]) opt.selected = true;
      select.appendChild(opt);
    });

    (function (idx) {
      select.addEventListener('change', function () {
        activeSlots[idx] = this.value;
        currentSteps[idx] = -1; // force re-render
        switchLayout(layoutMode); // rebuild UI with new names/colors
      });
    })(i);
  }

  let hint = el('div', 'debug-hint', panel);
  hint.textContent = 'Press ` to toggle this panel';
}

function switchLayout(mode) {
  layoutMode = mode;

  // Tear down current layout
  let old = document.getElementById('layout');
  if (old) old.remove();

  // Reset refs but keep buffers
  refs = [];
  currentSteps = currentSteps.map(function () { return -1; });

  // Build new layout
  if (mode === 'grid') {
    buildGridUI();
  } else {
    buildUI();
  }

  // Re-attach canvases to new DOM
  for (let i = 0; i < buffers.length; i++) {
    let canvas = buffers[i].elt;
    if (canvas.parentElement) canvas.parentElement.removeChild(canvas);
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    document.getElementById('art-' + i).appendChild(canvas);
  }
}

// ── Generative Systems ───────────────────────────────────────────
// Renderer lookup by function name (referenced in SYSTEMS[].renderer)
const RENDERERS = {
  renderFlowField: renderFlowField,
  renderMandala: renderMandala,
  renderWaves: renderWaves,
  renderCells: renderCells,
  renderCats: renderCats,
};

// 1. Dept. of Clouds — Perlin noise flow field
function renderFlowField(g, code, entry) {
  let digits = String(code).padStart(6, '0');
  let d0 = parseInt(digits.slice(0, 2));
  let d1 = parseInt(digits.slice(2, 4));
  let d2 = parseInt(digits.slice(4, 6));

  let noiseScl = map(d0, 0, 99, 0.004, 0.025);
  let count = Math.floor(map(d1, 0, 99, 80, 220));
  let hueBase = map(d2, 0, 99, entry.hue - 20, entry.hue + 20);

  g.colorMode(HSB, 360, 100, 100, 100);
  g.background(entry.hue, 25, 8);
  g.noStroke();

  let rng = mulberry32(code);

  for (let i = 0; i < count; i++) {
    let x = rng() * g.width;
    let y = rng() * g.height;

    for (let s = 0; s < 50; s++) {
      let angle = noise(x * noiseScl, y * noiseScl, i * 0.005) * TWO_PI * 2;
      let h = (hueBase + s * 0.5 + 360) % 360;
      g.fill(h, 45 + s * 0.4, 65 + s * 0.6, 12);
      g.ellipse(x, y, 5, 5);
      x += cos(angle) * 2;
      y += sin(angle) * 2;
    }
  }
}

// 2. Nat'l Pixel Authority — Elliptical mandala (wide format)
function renderMandala(g, code, entry) {
  let digits = String(code).padStart(6, '0');
  let d0 = parseInt(digits.slice(0, 2));
  let d1 = parseInt(digits.slice(2, 4));
  let d2 = parseInt(digits.slice(4, 6));

  let sym = Math.floor(map(d0, 0, 99, 6, 18));
  let rings = Math.floor(map(d1, 0, 99, 3, 7));
  let rotOffset = map(d2, 0, 99, 0, TWO_PI);

  let cx = g.width / 2;
  let cy = g.height / 2;
  let maxRx = cx * 0.88; // wide ellipse
  let maxRy = cy * 0.85;

  g.colorMode(HSB, 360, 100, 100, 100);
  g.background((entry.hue + 180) % 360, 15, 8);

  let rng = mulberry32(code);

  // Connecting ellipses
  g.noFill();
  for (let r = 0; r < rings; r++) {
    let frac = (r + 1) / (rings + 0.5);
    g.stroke(entry.hue, 25, 35, 35);
    g.strokeWeight(1);
    g.ellipse(cx, cy, maxRx * frac * 2, maxRy * frac * 2);
  }

  // Shapes orbiting elliptical paths
  g.noStroke();
  for (let r = 0; r < rings; r++) {
    let frac = (r + 1) / (rings + 0.5);
    let rx = maxRx * frac;
    let ry = maxRy * frac;
    let sz = (maxRy / rings) * 0.65;
    let rot = rotOffset + r * 0.2;

    for (let s = 0; s < sym; s++) {
      let angle = (TWO_PI / sym) * s + rot;
      let px = cx + cos(angle) * rx;
      let py = cy + sin(angle) * ry;

      let h = (entry.hue + ((r * 12 + s * 3) % 80 - 40) + 360) % 360;
      let bright = 55 + rng() * 35;
      let sat = 50 + rng() * 35;
      g.fill(h, sat, bright, 75);

      g.push();
      g.translate(px, py);
      g.rotate(angle);

      if (r % 3 === 0) {
        g.ellipse(0, 0, sz, sz * 0.55);
      } else if (r % 3 === 1) {
        g.beginShape();
        g.vertex(0, -sz * 0.45);
        g.vertex(sz * 0.3, 0);
        g.vertex(0, sz * 0.45);
        g.vertex(-sz * 0.3, 0);
        g.endShape(CLOSE);
      } else {
        g.ellipse(0, 0, sz * 0.4, sz * 0.4);
        g.fill(h, sat - 10, bright + 10, 35);
        g.ellipse(sz * 0.3, 0, sz * 0.25, sz * 0.25);
      }

      g.pop();
    }
  }

  // Center dot
  g.fill(entry.hue, 50, 60, 50);
  g.ellipse(cx, cy, 6, 6);
}

// 3. Bureau of Echoes — Wave interference pattern
function renderWaves(g, code, entry) {
  let digits = String(code).padStart(6, '0');
  let d0 = parseInt(digits.slice(0, 2));
  let d1 = parseInt(digits.slice(2, 4));
  let d2 = parseInt(digits.slice(4, 6));

  let sources = Math.floor(map(d0, 0, 99, 2, 6));
  let freq = map(d1, 0, 99, 0.04, 0.14);
  let sharpness = map(d2, 0, 99, 0.6, 2.0);

  let rng = mulberry32(code);

  let srcX = [],
    srcY = [];
  for (let i = 0; i < sources; i++) {
    srcX.push(rng() * g.width);
    srcY.push(rng() * g.height);
  }

  // Parse accent to RGB
  let cr = parseInt(entry.color.slice(1, 3), 16);
  let cg = parseInt(entry.color.slice(3, 5), 16);
  let cb = parseInt(entry.color.slice(5, 7), 16);

  g.loadPixels();
  let w = g.width;
  let h = g.height;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let val = 0;
      for (let s = 0; s < sources; s++) {
        let dx = x - srcX[s];
        let dy = y - srcY[s];
        let d = Math.sqrt(dx * dx + dy * dy);
        val += Math.sin(d * freq);
      }
      val /= sources;
      val = Math.pow((val + 1) / 2, sharpness);

      let idx = (y * w + x) * 4;
      g.pixels[idx] = cr * val * 0.85 + 8;
      g.pixels[idx + 1] = cg * val * 0.85 + 8;
      g.pixels[idx + 2] = cb * val * 0.85 + 8;
      g.pixels[idx + 3] = 255;
    }
  }
  g.updatePixels();
}

// 4. Form 27-B/6 — Cellular grid
function renderCells(g, code, entry) {
  let digits = String(code).padStart(6, '0');
  let d0 = parseInt(digits.slice(0, 2));
  let d1 = parseInt(digits.slice(2, 4));
  let d2 = parseInt(digits.slice(4, 6));

  let rowCount = Math.floor(map(d0, 0, 99, 3, 6));
  let fillRatio = map(d1, 0, 99, 0.25, 0.7);
  let spread = map(d2, 0, 99, 8, 30);

  let cellSize = g.height / rowCount;
  let cols = Math.floor(g.width / cellSize);
  let rows = rowCount;

  g.colorMode(HSB, 360, 100, 100, 100);
  g.background(entry.hue, 15, 6);
  g.noStroke();

  let rng = mulberry32(code);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rng() < fillRatio) {
        let h = (entry.hue + (rng() - 0.5) * spread * 2 + 360) % 360;
        let b = 25 + rng() * 50;
        let s = 35 + rng() * 45;
        g.fill(h, s, b, 80);
        let margin = cellSize * 0.1;
        let cornerR = cellSize * 0.18;
        g.rect(
          c * cellSize + margin,
          r * cellSize + margin,
          cellSize - margin * 2,
          cellSize - margin * 2,
          cornerR
        );
      }
    }
  }
}

// 5. Cats — Procedural abstract cats
function renderCats(g, code, entry) {
  let rng = mulberry32(code);
  let digits = String(code).padStart(6, '0');
  let d0 = parseInt(digits.slice(0, 2));

  let catCount = Math.floor(map(d0, 0, 99, 2, 5));

  g.colorMode(HSB, 360, 100, 100, 100);
  g.background(entry.hue, 12, 8);
  g.strokeCap(ROUND);

  let spacing = g.width / (catCount + 1);

  for (let c = 0; c < catCount; c++) {
    let cx = spacing * (c + 1) + (rng() - 0.5) * spacing * 0.3;
    let baseY = g.height * 0.75;
    let sz = map(rng(), 0, 1, 20, 32);

    // Pose: 0=sitting, 1=loaf, 2=standing
    let pose = Math.floor(rng() * 3);

    // Color — stay in entry's hue neighborhood
    let hue = (entry.hue + (rng() - 0.5) * 40 + 360) % 360;
    let sat = 20 + rng() * 40;
    let bri = 40 + rng() * 35;
    let bodyColor = [hue, sat, bri, 100];

    // Slightly lighter belly
    let bellyColor = [hue, sat * 0.6, bri + 15, 100];

    g.noStroke();

    if (pose === 0) {
      // Sitting — oval body, head on top
      let bodyW = sz * 1.1;
      let bodyH = sz * 1.3;
      g.fill(bodyColor);
      g.ellipse(cx, baseY, bodyW, bodyH);

      // Belly patch
      g.fill(bellyColor);
      g.ellipse(cx, baseY + bodyH * 0.1, bodyW * 0.5, bodyH * 0.5);

      // Head
      let headY = baseY - bodyH * 0.55;
      let headSz = sz * 0.8;
      g.fill(bodyColor);
      g.ellipse(cx, headY, headSz, headSz * 0.85);

      // Ears
      let earW = headSz * 0.3;
      let earH = headSz * 0.4;
      let earSpread = headSz * 0.28;
      let earTilt = (rng() - 0.5) * 0.3;
      g.triangle(
        cx - earSpread - earW / 2, headY - headSz * 0.2,
        cx - earSpread + earW / 2, headY - headSz * 0.2,
        cx - earSpread + earTilt, headY - headSz * 0.2 - earH
      );
      g.triangle(
        cx + earSpread - earW / 2, headY - headSz * 0.2,
        cx + earSpread + earW / 2, headY - headSz * 0.2,
        cx + earSpread - earTilt, headY - headSz * 0.2 - earH
      );

      // Inner ears
      g.fill((hue + 10) % 360, sat + 20, bri + 20, 60);
      let ie = 0.55;
      g.triangle(
        cx - earSpread - earW * ie / 2, headY - headSz * 0.2,
        cx - earSpread + earW * ie / 2, headY - headSz * 0.2,
        cx - earSpread + earTilt * 0.7, headY - headSz * 0.2 - earH * 0.6
      );
      g.triangle(
        cx + earSpread - earW * ie / 2, headY - headSz * 0.2,
        cx + earSpread + earW * ie / 2, headY - headSz * 0.2,
        cx + earSpread - earTilt * 0.7, headY - headSz * 0.2 - earH * 0.6
      );

      // Face
      drawCatFace(g, cx, headY, headSz, rng, hue, sat, bri);

      // Tail — curving up from side
      let tailSide = rng() > 0.5 ? 1 : -1;
      g.noFill();
      g.stroke(bodyColor);
      g.strokeWeight(sz * 0.12);
      let tailCurl = (0.5 + rng() * 0.8) * tailSide;
      g.bezier(
        cx + tailSide * bodyW * 0.4, baseY + bodyH * 0.1,
        cx + tailSide * bodyW * 0.9, baseY - bodyH * 0.2,
        cx + tailSide * bodyW * 0.7 + tailCurl * sz, baseY - bodyH * 0.7,
        cx + tailSide * bodyW * 0.3 + tailCurl * sz * 1.2, baseY - bodyH * 0.9
      );
      g.noStroke();

    } else if (pose === 1) {
      // Loaf — wide low blob, head peeking out
      let bodyW = sz * 1.6;
      let bodyH = sz * 0.7;
      g.fill(bodyColor);
      g.rect(cx - bodyW / 2, baseY - bodyH / 2, bodyW, bodyH, bodyH * 0.4);

      // Head — slightly to one side
      let headOff = (rng() - 0.5) * bodyW * 0.2;
      let headY = baseY - bodyH * 0.6;
      let headSz = sz * 0.75;
      g.fill(bodyColor);
      g.ellipse(cx + headOff, headY, headSz, headSz * 0.8);

      // Ears
      let earW = headSz * 0.28;
      let earH = headSz * 0.38;
      let earSpread = headSz * 0.25;
      g.triangle(
        cx + headOff - earSpread - earW / 2, headY - headSz * 0.18,
        cx + headOff - earSpread + earW / 2, headY - headSz * 0.18,
        cx + headOff - earSpread, headY - headSz * 0.18 - earH
      );
      g.triangle(
        cx + headOff + earSpread - earW / 2, headY - headSz * 0.18,
        cx + headOff + earSpread + earW / 2, headY - headSz * 0.18,
        cx + headOff + earSpread, headY - headSz * 0.18 - earH
      );

      // Face
      drawCatFace(g, cx + headOff, headY, headSz, rng, hue, sat, bri);

    } else {
      // Standing — side view, rectangular-ish body with legs
      let bodyW = sz * 1.5;
      let bodyH = sz * 0.65;
      let legLen = sz * 0.5;
      let legY = baseY - legLen;

      // Legs
      g.fill(bodyColor);
      let legW = sz * 0.18;
      g.rect(cx - bodyW * 0.32 - legW / 2, legY, legW, legLen, legW * 0.3);
      g.rect(cx - bodyW * 0.1 - legW / 2, legY, legW, legLen, legW * 0.3);
      g.rect(cx + bodyW * 0.1 - legW / 2, legY, legW, legLen, legW * 0.3);
      g.rect(cx + bodyW * 0.32 - legW / 2, legY, legW, legLen, legW * 0.3);

      // Body
      g.ellipse(cx, legY, bodyW, bodyH);

      // Head
      let headX = cx + bodyW * 0.4;
      let headY = legY - bodyH * 0.35;
      let headSz = sz * 0.7;
      g.ellipse(headX, headY, headSz, headSz * 0.85);

      // Ears
      let earW = headSz * 0.25;
      let earH = headSz * 0.35;
      g.triangle(
        headX - headSz * 0.2 - earW / 2, headY - headSz * 0.2,
        headX - headSz * 0.2 + earW / 2, headY - headSz * 0.2,
        headX - headSz * 0.15, headY - headSz * 0.2 - earH
      );
      g.triangle(
        headX + headSz * 0.15 - earW / 2, headY - headSz * 0.2,
        headX + headSz * 0.15 + earW / 2, headY - headSz * 0.2,
        headX + headSz * 0.2, headY - headSz * 0.2 - earH
      );

      // Face
      drawCatFace(g, headX, headY, headSz, rng, hue, sat, bri);

      // Tail
      g.noFill();
      g.stroke(bodyColor);
      g.strokeWeight(sz * 0.1);
      let tailUp = rng() * sz * 0.6;
      g.bezier(
        cx - bodyW * 0.45, legY,
        cx - bodyW * 0.7, legY - tailUp * 0.5,
        cx - bodyW * 0.8, legY - tailUp,
        cx - bodyW * 0.6, legY - tailUp - sz * 0.2
      );
      g.noStroke();
    }
  }
}

function drawCatFace(g, cx, cy, sz, rng, hue, sat, bri) {
  // Eyes — pick expression
  let eyeStyle = Math.floor(rng() * 4); // 0=dots, 1=closed, 2=wide, 3=wink
  let eyeSpacing = sz * 0.18;
  let eyeY = cy - sz * 0.02;

  g.fill(0, 0, 95, 100);

  if (eyeStyle === 0) {
    // Simple dots
    let dotSz = sz * 0.1;
    g.ellipse(cx - eyeSpacing, eyeY, dotSz, dotSz);
    g.ellipse(cx + eyeSpacing, eyeY, dotSz, dotSz);
  } else if (eyeStyle === 1) {
    // Happy closed — little arcs
    g.noFill();
    g.stroke(0, 0, 95, 100);
    g.strokeWeight(sz * 0.04);
    g.arc(cx - eyeSpacing, eyeY, sz * 0.12, sz * 0.08, PI, 0);
    g.arc(cx + eyeSpacing, eyeY, sz * 0.12, sz * 0.08, PI, 0);
    g.noStroke();
  } else if (eyeStyle === 2) {
    // Wide oval eyes with pupils
    let ew = sz * 0.14;
    let eh = sz * 0.16;
    g.fill(0, 0, 95, 100);
    g.ellipse(cx - eyeSpacing, eyeY, ew, eh);
    g.ellipse(cx + eyeSpacing, eyeY, ew, eh);
    g.fill(0, 0, 10, 100);
    g.ellipse(cx - eyeSpacing, eyeY, ew * 0.45, eh * 0.7);
    g.ellipse(cx + eyeSpacing, eyeY, ew * 0.45, eh * 0.7);
  } else {
    // Wink — one dot, one line
    g.ellipse(cx - eyeSpacing, eyeY, sz * 0.1, sz * 0.1);
    g.noFill();
    g.stroke(0, 0, 95, 100);
    g.strokeWeight(sz * 0.04);
    g.line(cx + eyeSpacing - sz * 0.05, eyeY, cx + eyeSpacing + sz * 0.05, eyeY);
    g.noStroke();
  }

  // Nose — tiny triangle
  g.fill((hue + 10) % 360, sat + 25, bri + 25, 80);
  let noseY = cy + sz * 0.1;
  let ns = sz * 0.05;
  g.triangle(cx - ns, noseY, cx + ns, noseY, cx, noseY + ns);

  // Mouth
  g.noFill();
  g.stroke(0, 0, 70, 60);
  g.strokeWeight(sz * 0.025);
  g.line(cx, noseY + ns, cx, noseY + ns * 2.5);
  g.arc(cx - ns * 1.2, noseY + ns * 2.5, ns * 2, ns * 1.5, PI + 0.3, -0.3);
  g.arc(cx + ns * 1.2, noseY + ns * 2.5, ns * 2, ns * 1.5, PI + 0.3, -0.3);

  // Whiskers
  g.stroke(0, 0, 70, 40);
  g.strokeWeight(sz * 0.018);
  let wLen = sz * 0.3;
  let wy = noseY + ns;
  // Left
  g.line(cx - sz * 0.15, wy, cx - sz * 0.15 - wLen, wy - sz * 0.06);
  g.line(cx - sz * 0.15, wy, cx - sz * 0.15 - wLen, wy + sz * 0.04);
  // Right
  g.line(cx + sz * 0.15, wy, cx + sz * 0.15 + wLen, wy - sz * 0.06);
  g.line(cx + sz * 0.15, wy, cx + sz * 0.15 + wLen, wy + sz * 0.04);
  g.noStroke();
}

// ── p5 Setup & Draw ──────────────────────────────────────────────
function setup() {
  noCanvas();
  buildUI();
  buildDebugPanel();
  frameRate(30);

  for (let i = 0; i < activeSlots.length; i++) {
    let g = createGraphics(ART_W, ART_H);
    g.pixelDensity(1);
    buffers.push(g);

    // Move the canvas into the entry's art container
    let canvas = g.elt;
    if (canvas.parentElement) canvas.parentElement.removeChild(canvas);
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    document.getElementById('art-' + i).appendChild(canvas);

    currentSteps.push(-1);
  }

  // Backtick toggles debug panel
  document.addEventListener('keydown', function (ev) {
    if (ev.key === '`') {
      debugOpen = !debugOpen;
      document.getElementById('debug-panel').classList.toggle('open', debugOpen);
    }
  });
}

function draw() {
  let now = Date.now() / 1000;

  for (let i = 0; i < activeSlots.length; i++) {
    let e = SYSTEMS[activeSlots[i]];
    let t = now + e.offset;
    let step = Math.floor(t / PERIOD);
    let elapsed = t % PERIOD;
    let remaining = PERIOD - elapsed;
    let r = refs[i];

    // Detect code change → regenerate
    if (step !== currentSteps[i]) {
      currentSteps[i] = step;
      let code = totpCode(e.secret, step);
      let codeStr = String(code).padStart(6, '0');
      r.digits.textContent = codeStr.slice(0, 3) + ' ' + codeStr.slice(3);

      // Render generative art
      noiseSeed(code);
      RENDERERS[e.renderer](buffers[i], code, e);

      // Flash animation
      r.codeWrap.classList.remove('code-flash');
      void r.codeWrap.offsetWidth; // force reflow to restart animation
      r.codeWrap.classList.add('code-flash');
    }

    // Countdown ring
    let progress = elapsed / PERIOD;
    r.ring.setAttribute('stroke-dashoffset', progress * CIRC);
    r.ringText.textContent = Math.ceil(remaining);

    // Urgency coloring
    if (remaining < 5) {
      r.ring.setAttribute('stroke', '#ff3b30');
      r.codeWrap.classList.add('urgent');
    } else if (remaining < 10) {
      r.ring.setAttribute('stroke', '#ff9500');
      r.codeWrap.classList.remove('urgent');
    } else {
      r.ring.setAttribute('stroke', e.color);
      r.codeWrap.classList.remove('urgent');
    }
  }
}
