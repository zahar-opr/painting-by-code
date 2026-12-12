(() => {
  "use strict";

  const W = 1600, H = 1000;
  const cv = document.getElementById("cv");
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  const $ = id => document.getElementById(id);
  let random = Math.random;
  let frameId = 0;
  let generator = null;
  let currentClip = null;
  let clipped = false;
  let completed = 0;
  let strokes = 0;
  let perFrame = 45;
  let status = {};
  let medium = "paint";
  let scene = "lake";

  const palettes = [
    { name: "Закат над озером", skyTop: "#26375f", skyBottom: "#efad68", glow: "#ffd786", sun: "#fff2c3", hills: ["#b87970", "#8d617f", "#59496f", "#302f55"], water: "#27345c", cloud: "#f6bea0", trees: ["#17243d", "#26334f", "#35405a"], reed: "#171929", stars: false },
    { name: "Туманное утро", skyTop: "#9db9c8", skyBottom: "#edf0e4", glow: "#fffdf2", sun: "#fffaf0", hills: ["#beccca", "#91aaa9", "#668682", "#3e6262"], water: "#78999c", cloud: "#fffef6", trees: ["#294a43", "#3e6559", "#243f3a"], reed: "#1f3935", stars: false },
    { name: "Лунная ночь", skyTop: "#050918", skyBottom: "#263d70", glow: "#91afff", sun: "#eeeeda", hills: ["#293e70", "#1d2e58", "#142146", "#0a1230"], water: "#09142f", cloud: "#7187c1", trees: ["#060d20", "#0c1730", "#101d3a"], reed: "#05091a", stars: true },
    { name: "Осень", skyTop: "#4e7ca2", skyBottom: "#f2dab1", glow: "#ffe9b2", sun: "#fff7dc", hills: ["#dda05b", "#b96b35", "#7f4027", "#502d22"], water: "#3a5c70", cloud: "#fff1d2", trees: ["#a63c20", "#d18a28", "#78321c"], reed: "#392016", stars: false }
  ];

  function mulberry32(seed) {
    return () => {
      seed |= 0;
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function hex(value) {
    return [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
  }

  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function clamp(value, min, max) { return value < min ? min : value > max ? max : value; }
  function color(value, alpha = 1) {
    const c = value.map(v => clamp(v | 0, 0, 255));
    return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }

  function noiseFactory(rng) {
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const values = Array.from({ length: 256 }, () => rng());
    const lattice = (x, y) => values[perm[(perm[x & 255] + y) & 255]];
    const n = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = lattice(ix, iy), b = lattice(ix + 1, iy);
      const c = lattice(ix, iy + 1), d = lattice(ix + 1, iy + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    return (x, y) => {
      let sum = 0, amplitude = .5, scale = 1;
      for (let o = 0; o < 5; o++) {
        sum += amplitude * n(x * scale, y * scale);
        scale *= 2;
        amplitude *= .5;
      }
      return sum;
    };
  }

  function brush(x, y, angle, length, width, c, alpha) {
    if (medium === "pencil") {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      ctx.lineWidth = Math.max(.7, width * .055);
      ctx.strokeStyle = color([c[0] * .72, c[1] * .72, c[2] * .72], alpha * .28);
      ctx.beginPath();
      ctx.moveTo(x - cos * length * .5, y - sin * length * .5);
      ctx.lineTo(x + cos * length * .5 + (random() - .5) * 3, y + sin * length * .5 + (random() - .5) * 3);
      ctx.stroke();
      return;
    }
    if (medium === "marker") {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      ctx.lineCap = "square";
      ctx.lineWidth = Math.max(3, width * .65);
      ctx.strokeStyle = color([clamp(c[0] * 1.12, 0, 255), clamp(c[1] * 1.12, 0, 255), clamp(c[2] * 1.12, 0, 255)], alpha * .58);
      ctx.beginPath();
      ctx.moveTo(x - cos * length * .45, y - sin * length * .45);
      ctx.lineTo(x + cos * length * .45, y + sin * length * .45);
      ctx.stroke();
      ctx.lineCap = "round";
      return;
    }
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const px = -sin, py = cos;
    const bristles = Math.max(3, Math.round(width / 2.2));
    ctx.lineWidth = width / bristles * 1.7 + .35;
    const bend = (random() - .5) * width * .8;
    for (let i = 0; i < bristles; i++) {
      const offset = ((i + .5) / bristles - .5) * width + (random() - .5) * ctx.lineWidth;
      const strokeLength = length * (.68 + random() * .32);
      const shade = 1 + (random() - .5) * .12;
      ctx.strokeStyle = color([c[0] * shade, c[1] * shade, c[2] * shade], alpha * (.72 + random() * .28));
      ctx.beginPath();
      ctx.moveTo(x + px * offset - cos * strokeLength / 2, y + py * offset - sin * strokeLength / 2);
      ctx.quadraticCurveTo(x + px * bend, y + py * bend, x + px * offset + cos * strokeLength / 2, y + py * offset + sin * strokeLength / 2);
      ctx.stroke();
    }
  }

  function reed(x, y, height, bend, width, c) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color(c, .95);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + bend * .2, y - height * .55, x + bend, y - height);
    ctx.stroke();
  }

  const job = (f, clip = null, count = 1) => ({ f, clip, count });

  function* plan(seed, palette, selectedScene) {
    const rng = mulberry32(seed * 9301 + 7);
    const noise = noiseFactory(rng);
    random = mulberry32(seed * 7919 + 13);
    const shore = Math.round(H * .64);
    const sunX = W * (.25 + rng() * .5);
    const sunY = H * (.16 + rng() * .19);
    const sunRadius = H * (.047 + rng() * .018);
    const skyTop = hex(palette.skyTop), skyBottom = hex(palette.skyBottom);
    const glow = hex(palette.glow), sunColor = hex(palette.sun);
    const water = hex(palette.water), hills = palette.hills.map(hex);
    const trees = palette.trees.map(hex), reedColor = hex(palette.reed), cloudColor = hex(palette.cloud);

    status.stage = "Небо";
    yield job(() => {
      const gradient = ctx.createLinearGradient(0, 0, 0, H * .62);
      gradient.addColorStop(0, color(skyTop));
      gradient.addColorStop(.68, color(skyBottom));
      gradient.addColorStop(1, color(mix(skyBottom, glow, .55)));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, W, H);
    });

    for (let i = 0; i < 4200; i++) {
      const x = rng() * W, y = rng() * H * .56;
      const t = Math.pow(y / (H * .56), 1.12);
      let c = mix(skyTop, skyBottom, t);
      const distance = Math.hypot(x - sunX, (y - sunY) * 1.1);
      c = mix(c, glow, Math.exp(-Math.pow(distance / (sunRadius * 6), 2)) * .82);
      c = mix(c, [255, 255, 255], (noise(x * .003, y * .003) - .5) * .08);
      const angle = (noise(x * .002, y * .004) - .5) * .42;
      yield job(() => brush(x, y, angle, 90 + rng() * 130, 12 + rng() * 16, c, .76));
    }

    if (palette.stars) {
      yield job(() => {
        for (let i = 0; i < 170; i++) {
          ctx.fillStyle = `rgba(238,243,255,${.35 + rng() * .65})`;
          const size = .8 + rng() * 2.4;
          ctx.fillRect(rng() * W, rng() * H * .35, size, size);
        }
      });
    }

    status.stage = palette.stars ? "Луна" : "Солнце";
    yield job(() => {
      const halo = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunRadius * 3);
      halo.addColorStop(0, color(sunColor, .8));
      halo.addColorStop(.32, color(glow, .34));
      halo.addColorStop(1, color(glow, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(sunX - sunRadius * 3, sunY - sunRadius * 3, sunRadius * 6, sunRadius * 6);
      ctx.fillStyle = color(sunColor);
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
      ctx.fill();
    });

    status.stage = "Облака";
    const cloudCount = 5 + Math.floor(rng() * 4);
    for (let q = 0; q < cloudCount; q++) {
      const cx = rng() * W, cy = H * (.07 + rng() * .23), span = 160 + rng() * 180;
      for (let i = 0; i < 54; i++) {
        const x = cx + (rng() + rng() + rng() - 1.5) * span;
        const y = cy + (rng() + rng() - 1) * 30;
        const c = mix(cloudColor, skyBottom, .22);
        yield job(() => brush(x, y, (random() - .5) * .12, 100 + random() * 130, 10 + random() * 16, c, .24));
      }
    }

    const ridges = [];
    for (let i = 0; i < 4; i++) {
      const base = shore - H * (.19 - i * .043);
      const amplitude = H * (.055 + i * .008) * (selectedScene === "mountains" ? 1.55 : selectedScene === "field" ? .72 : 1);
      const ridge = new Float32Array(W + 1);
      for (let x = 0; x <= W; x++) {
        ridge[x] = base + (noise(x * (.0012 + i * .0005) + rng() * 20, i * 8) - .5) * amplitude * 2;
      }
      ridges.push(ridge);
    }

    for (let i = 0; i < 4; i++) {
      status.stage = ["Дальние холмы", "Средний рельеф", "Ближние холмы", "Берег"][i];
      const ridge = ridges[i];
      const baseColor = hills[i];
      const clip = new Path2D();
      clip.moveTo(0, shore);
      for (let x = 0; x <= W; x += 4) clip.lineTo(x, ridge[x]);
      clip.lineTo(W, shore);
      clip.closePath();
      yield job(() => {
        ctx.fillStyle = color(baseColor);
        ctx.fill();
      }, clip);

      const detail = i === 3 ? 2300 : 1800;
      for (let k = 0; k < detail; k++) {
        const x = rng() * W, xi = x | 0;
        const y = ridge[xi] + Math.pow(rng(), 1.18) * (shore - ridge[xi]);
        const left = ridge[Math.max(0, xi - 5)], right = ridge[Math.min(W, xi + 5)];
        const angle = Math.atan2(right - left, 10) + (noise(x * .004, y * .01) - .5) * .75;
        let c = mix(baseColor, skyBottom, (i < 3 ? .36 : .12) * Math.pow(rng(), 1.4));
        c = mix(c, glow, Math.exp(-Math.pow((x - sunX) / (W * .28), 2)) * .16);
        yield job(() => brush(x, y, angle, 30 + rng() * 65, 8 + rng() * 15, c, .88), clip);
      }
    }

    status.stage = "Деревья";
    const treeCount = 5 + Math.floor(rng() * 4);
    for (let t = 0; t < treeCount; t++) {
      const x = W * (.04 + rng() * .92);
      const y = ridges[3][x | 0] + 10;
      const height = H * (.045 + rng() * .055);
      const conifer = rng() < .58;
      yield job(() => {
        brush(x, y - height * .12, -Math.PI / 2, height * .48, 4, trees[0], .95);
        for (let i = 0; i < 100; i++) {
          let px, py;
          if (conifer) {
            const u = rng();
            py = y - height * .12 - height * u;
            px = x + (rng() * 2 - 1) * (height * .19 * (1 - u) + 2);
          } else {
            const angle = rng() * Math.PI * 2, radius = Math.sqrt(rng()) * height * .31;
            px = x + Math.cos(angle) * radius;
            py = y - height * .7 + Math.sin(angle) * radius * .9;
          }
          const c = trees[Math.floor(rng() * trees.length)];
          const lit = Math.exp(-Math.pow((px - sunX) / (W * .25), 2)) * .25;
          brush(px, py, rng() * Math.PI, 8 + rng() * 10, 5 + rng() * 5, mix(c, glow, lit), .9);
        }
      });
    }

    status.stage = "Вода";
    const top = H * .64, waterHeight = H - top;
    const snapshot = ctx.getImageData(0, top, W, waterHeight).data;
    const waterClip = new Path2D();
    waterClip.rect(0, top, W, waterHeight);
    yield job(() => {
      const gradient = ctx.createLinearGradient(0, top, 0, H);
      gradient.addColorStop(0, color(mix(water, skyBottom, .36)));
      gradient.addColorStop(1, color(water));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, top, W, waterHeight);
    }, waterClip);

    for (let i = 0; i < 7200; i++) {
      const x = rng() * W;
      const depth = Math.pow(rng(), 1.25) * waterHeight;
      const y = top + depth;
      const wave = Math.sin(depth * .09 + x * .004) * (3 + depth * .05) + (noise(x * .01, y * .05) - .5) * 24;
      const sourceX = clamp(Math.round(x + wave), 0, W - 1);
      const sourceY = clamp(Math.floor(top - depth * .82 - top), 0, waterHeight - 1);
      const index = (sourceY * W + sourceX) * 4;
      const reflected = [snapshot[index], snapshot[index + 1], snapshot[index + 2]];
      const c = mix(reflected, water, .24 + .32 * depth / waterHeight);
      yield job(() => brush(x, y, (noise(x * .003, y * .02) - .5) * .09, (35 + rng() * 85) * (.7 + depth / waterHeight), 4 + rng() * 6, c, .82), waterClip);
    }

    status.stage = "Блики";
    for (let i = 0; i < 560; i++) {
      const depth = Math.pow(rng(), 1.35) * waterHeight * .88;
      const x = sunX + (rng() + rng() + rng() - 1.5) * (10 + depth * .3);
      yield job(() => brush(x, top + depth, (random() - .5) * .03, 18 + rng() * 48, 2 + rng() * 3, mix(glow, [255, 255, 255], .55), .52), waterClip);
    }

    status.stage = "Передний план";
    const bank = x => H * .94 + (noise(x * .004, 77) - .5) * H * .055;
    const foreground = new Path2D();
    foreground.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) foreground.lineTo(x, bank(x));
    foreground.lineTo(W, H);
    foreground.closePath();
    yield job(() => {
      ctx.fillStyle = color(reedColor);
      ctx.fill(foreground);
    });

    for (let i = 0; i < 920; i++) {
      const x = rng() * W, y = bank(x) + rng() * (H - bank(x));
      const shade = .75 + rng() * .35;
      yield job(() => brush(x, y, (random() - .5) * .5, 28 + random() * 42, 6 + random() * 8, [reedColor[0] * shade, reedColor[1] * shade, reedColor[2] * shade], .9));
    }

    if (selectedScene === "field") {
      status.stage = "Цветущий луг";
      const fieldColors = [hex("#f2c64d"), hex("#d85d78"), hex("#7fa44a"), hex("#7da9ff")];
      for (let i = 0; i < 1500; i++) {
        const x = rng() * W;
        const y = shore + rng() * (H - shore);
        const c = fieldColors[Math.floor(rng() * fieldColors.length)];
        yield job(() => brush(x, y, (rng() - .5) * .35, 8 + rng() * 24, 3 + rng() * 5, c, .82));
      }
    }

    if (selectedScene === "sea") {
      status.stage = "Морские линии";
      for (let i = 0; i < 900; i++) {
        const y = top + rng() * waterHeight;
        const x = rng() * W;
        const c = mix(glow, [255, 255, 255], .35);
        yield job(() => brush(x, y, (rng() - .5) * .06, 45 + rng() * 150, 2 + rng() * 5, c, .42), waterClip);
      }
    }
  }

  function applyClip(clip) {
    if (clip === currentClip) return;
    if (clipped) {
      ctx.restore();
      clipped = false;
    }
    if (clip) {
      ctx.save();
      ctx.clip(clip);
      clipped = true;
    }
    currentClip = clip;
  }

  function finish() {
    applyClip(null);
    $("cStatus").textContent = "Готово";
    $("prog").style.width = "100%";
  }

  function tick() {
    if (!generator) return;
    for (let i = 0; i < perFrame; i++) {
      const result = generator.next();
      if (result.done) {
        generator = null;
        finish();
        return;
      }
      const item = result.value;
      applyClip(item.clip);
      item.f();
      completed++;
      strokes += item.count;
    }
    $("cStatus").textContent = "Рисую: " + (status.stage || "").toLowerCase();
    $("cCount").textContent = strokes.toLocaleString("ru-RU");
    frameId = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frameId);
    const seed = clamp(parseInt($("iSeed").value, 10) || 1, 1, 999999);
    $("iSeed").value = seed;
    medium = $("sMedium").value;
    if (medium === "auto") {
      const mediumIndex = Math.floor(mulberry32(seed * 47 + 19)() * 3);
      medium = ["paint", "pencil", "marker"][mediumIndex];
    }
    scene = $("sScene").value;
    if (scene === "auto") {
      const sceneIndex = Math.floor(mulberry32(seed * 53 + 29)() * 4);
      scene = ["lake", "sea", "mountains", "field"][sceneIndex];
    }
    let paletteIndex = parseInt($("sPal").value, 10);
    if (paletteIndex < 0) paletteIndex = Math.floor(mulberry32(seed * 31 + 5)() * palettes.length);
    const palette = palettes[paletteIndex];

    cv.width = W;
    cv.height = H;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.fillStyle = medium === "pencil" ? "#f1eee3" : medium === "marker" ? "#fffdf5" : "#d9d6cf";
    ctx.fillRect(0, 0, W, H);
    cv.dataset.medium = medium;
    currentClip = null;
    clipped = false;
    completed = 0;
    strokes = 0;
    perFrame = parseInt($("sSpeed").value, 10);
    status = { stage: "Холст" };
    generator = plan(seed, palette, scene);
    $("cSeed").textContent = seed;
    const mediumName = medium === "pencil" ? "цветной карандаш" : medium === "marker" ? "фломастеры" : "масляные краски";
    const sceneName = scene === "sea" ? "море" : scene === "mountains" ? "горы" : scene === "field" ? "цветущий луг" : "озеро";
    $("cPal").textContent = `${palette.name} · ${mediumName} · ${sceneName}`;
    $("cCount").textContent = "0";
    $("prog").style.width = "0";
    frameId = requestAnimationFrame(tick);
  }

  function createGrain() {
    const grain = document.createElement("canvas");
    grain.width = grain.height = 220;
    const grainCtx = grain.getContext("2d");
    const image = grainCtx.createImageData(220, 220);
    const rng = mulberry32(99);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = rng() * 255;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
    grainCtx.putImageData(image, 0, 0);
    document.querySelector(".grain").style.backgroundImage = `url(${grain.toDataURL()})`;
  }

  const paletteSelect = $("sPal");
  paletteSelect.innerHTML = '<option value="-1">Выбирает номер картины</option>' +
    palettes.map((palette, i) => `<option value="${i}">${palette.name}</option>`).join("");

  $("bNew").addEventListener("click", () => {
    $("iSeed").value = 1 + Math.floor(Math.random() * 99999);
    start();
  });
  $("bAgain").addEventListener("click", start);
  $("iSeed").addEventListener("change", start);
  paletteSelect.addEventListener("change", start);
  $("sMedium").addEventListener("change", start);
  $("sScene").addEventListener("change", start);
  $("sSpeed").addEventListener("change", start);
  $("bTheme").addEventListener("click", () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  });
  $("bExport").addEventListener("click", () => {
    const link = document.createElement("a");
    link.download = `painting-${$("iSeed").value}.png`;
    link.href = cv.toDataURL("image/png");
    link.click();
  });

  function renderSaved() {
    const saved = JSON.parse(localStorage.getItem("saved-paintings") || "[]");
    const container = $("saved");
    container.classList.toggle("visible", saved.length > 0);
    container.innerHTML = saved.map((item, index) => `
      <figure class="saved-item">
        <img src="${item.image}" alt="Сохранённая картина № ${item.seed}" data-index="${index}">
        <figcaption>№ ${item.seed} · ${item.scene}</figcaption>
      </figure>
    `).join("");
  }

  $("bSave").addEventListener("click", () => {
    const miniature = document.createElement("canvas");
    miniature.width = 480;
    miniature.height = 300;
    miniature.getContext("2d").drawImage(cv, 0, 0, 480, 300);
    const saved = JSON.parse(localStorage.getItem("saved-paintings") || "[]");
    const sceneName = scene === "sea" ? "море" : scene === "mountains" ? "горы" : scene === "field" ? "цветущий луг" : "озеро";
    saved.unshift({ seed: $("iSeed").value, scene: sceneName, image: miniature.toDataURL("image/jpeg", .78) });
    localStorage.setItem("saved-paintings", JSON.stringify(saved.slice(0, 12)));
    renderSaved();
  });

  $("saved").addEventListener("click", event => {
    const image = event.target.closest("img");
    if (!image) return;
    const saved = JSON.parse(localStorage.getItem("saved-paintings") || "[]");
    const item = saved[Number(image.dataset.index)];
    if (!item) return;
    $("iSeed").value = item.seed;
    start();
  });

  if (matchMedia("(prefers-reduced-motion:reduce)").matches) $("sSpeed").value = "9000";
  if (localStorage.getItem("painting-theme") === "dark") document.documentElement.dataset.theme = "dark";
  $("bTheme").addEventListener("click", () => {
    localStorage.setItem("painting-theme", document.documentElement.dataset.theme || "light");
  });
  createGrain();
  renderSaved();
  $("iSeed").value = 1 + Math.floor(Math.random() * 99999);
  start();
})();
