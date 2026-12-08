// =============================================================
// LOOP PRINCIPAL + DESENHO + INTERFACE
// =============================================================

const POP_SIZE = 80;
const MAX_FRAMES = 3000;
const STORAGE_KEY = "pista-ml-melhor-cerebro";
const W = 1000, H = 650;
const DPR = Math.min(2, window.devicePixelRatio || 1);

const $ = (id) => document.getElementById(id);

// Canvas nítido em telas de alta densidade (retina)
function setupCanvas(cv, w, h) {
  cv.width = Math.round(w * DPR);
  cv.height = Math.round(h * DPR);
  const c = cv.getContext("2d");
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  return c;
}

const canvas = $("track");
const ctx = setupCanvas(canvas, W, H);
const netCanvas = $("net");
const chartCanvas = $("chart");
let netCtx, chartCtx, netW, chartW;
const NET_H = 210, CHART_H = 140;

function sizeSidePanels() {
  netW = netCanvas.clientWidth || 330;
  chartW = chartCanvas.clientWidth || 330;
  netCtx = setupCanvas(netCanvas, netW, NET_H);
  chartCtx = setupCanvas(chartCanvas, chartW, CHART_H);
  drawChart();
}

const tracks = TRACK_DEFS.map((d) => new Track(d)).sort((a, b) => a.difficulty - b.difficulty);
let track = tracks[0];
let pop = new Population(POP_SIZE, track);
let speed = 1;
let paused = false;
let showSensors = true;
let showLabels = true;
let onlyLeader = false;

// ---------- Pista (pré-renderizada uma vez por circuito) ----------
const layerCache = {};
function trackLayer(t) {
  if (layerCache[t.id]) return layerCache[t.id];
  const layer = document.createElement("canvas");
  const g = setupCanvas(layer, W, H);

  // grama
  const grad = g.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.7);
  grad.addColorStop(0, "#15291d");
  grad.addColorStop(1, "#0d1a13");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  const path = (pts) => {
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) g.lineTo(p.x, p.y);
    g.closePath();
  };

  // sombra + asfalto
  g.save();
  g.shadowColor = "rgba(0,0,0,.55)";
  g.shadowBlur = 18;
  g.beginPath();
  path(t.outer);
  path(t.inner);
  g.fillStyle = "#2c3038";
  g.fill("evenodd");
  g.restore();

  // linha central tracejada
  g.strokeStyle = "rgba(255,255,255,.06)";
  g.lineWidth = 1.5;
  g.setLineDash([10, 14]);
  g.beginPath();
  path(t.center);
  g.stroke();
  g.setLineDash([]);

  // zebras (vermelho/branco) nas bordas
  for (const side of [t.inner, t.outer]) {
    g.lineWidth = 4;
    g.strokeStyle = "#e9e9e9";
    g.beginPath();
    path(side);
    g.stroke();
    g.strokeStyle = "#d63a3a";
    g.setLineDash([7, 7]);
    g.beginPath();
    path(side);
    g.stroke();
    g.setLineDash([]);
  }

  // largada quadriculada
  const s = t.checkpoints[0];
  const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
  const sq = 5;
  g.save();
  g.translate(s.a.x, s.a.y);
  g.rotate(Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x));
  for (let i = 0; i * sq < len; i++) {
    for (let r = 0; r < 2; r++) {
      g.fillStyle = (i + r) % 2 ? "#111" : "#fff";
      g.fillRect(i * sq, r * sq - sq, sq, sq);
    }
  }
  g.restore();

  layerCache[t.id] = layer;
  return layer;
}

function drawLabels(t) {
  ctx.font = "600 11.5px Inter, 'Segoe UI', system-ui, sans-serif";
  ctx.textBaseline = "middle";
  for (const l of t.labels) {
    const tw = ctx.measureText(l.text).width;
    const x = Math.max(6, Math.min(W - tw - 18, l.at[0]));
    const y = Math.max(14, Math.min(H - 14, l.at[1]));
    ctx.fillStyle = "rgba(8,11,17,.72)";
    roundRect(ctx, x, y - 10, tw + 12, 20, 6);
    ctx.fill();
    ctx.fillStyle = "#d9dfeA";
    ctx.fillText(l.text, x + 6, y + 0.5);
  }
  ctx.textBaseline = "alphabetic";
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// ---------- Carros ----------
function drawCar(c, body, alpha, glow) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  if (glow) {
    ctx.shadowColor = body;
    ctx.shadowBlur = 14;
  }
  ctx.fillStyle = body;
  roundRect(ctx, -CAR_LEN / 2, -CAR_WID / 2, CAR_LEN, CAR_WID, 2.5);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(10,14,22,.75)";
  ctx.fillRect(CAR_LEN / 2 - 7, -CAR_WID / 2 + 1.5, 3.5, CAR_WID - 3); // para-brisa
  ctx.restore();
}

function drawSensors(c) {
  for (let i = 0; i < SENSOR_ANGLES.length; i++) {
    const ang = c.angle + SENSOR_ANGLES[i];
    const d = c.sensors[i] * SENSOR_RANGE;
    const ex = c.x + Math.cos(ang) * d;
    const ey = c.y + Math.sin(ang) * d;
    const v = c.sensors[i];
    ctx.strokeStyle = `rgba(255, ${Math.round(90 + 150 * v)}, ${Math.round(60 + 60 * v)}, .75)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function draw() {
  ctx.drawImage(trackLayer(track), 0, 0, W, H);
  if (showLabels) drawLabels(track);

  const leader = pop.leader();
  if (!onlyLeader) {
    for (const c of pop.cars) {
      if (c === leader || c.alive) continue;
      drawCar(c, c.finished ? "#3ddc97" : "#8792a8", 0.13);
    }
    for (const c of pop.cars) {
      if (c === leader || !c.alive) continue;
      drawCar(c, "#4da3ff", 0.85);
    }
  }
  if (leader) {
    if (showSensors && leader.alive) drawSensors(leader);
    drawCar(leader, "#ff8a1f", 1, true);
  }
}

// ---------- Rede neural do líder ----------
const INPUT_LABELS = ["90° esq", "45° esq", "15° esq", "frente", "15° dir", "45° dir", "90° dir", "veloc."];
const OUTPUT_LABELS = ["Volante", "Acelerador"];

function drawNet(brain) {
  const c = netCtx, Wn = netW, Hn = NET_H;
  c.clearRect(0, 0, Wn, Hn);
  const acts = brain.activations;
  if (!acts.length) return;

  const sizes = brain.sizes;
  const left = 62, right = Wn - 96;
  const pos = sizes.map((n, l) => {
    const x = left + (l * (right - left)) / (sizes.length - 1);
    const gap = Math.min(23, (Hn - 16) / n);
    return Array.from({ length: n }, (_, i) => ({ x, y: Hn / 2 + (i - (n - 1) / 2) * gap }));
  });

  brain.layers.forEach((L, l) => {
    for (let j = 0; j < L.nOut; j++) {
      for (let k = 0; k < L.nIn; k++) {
        const w = L.weights[j * L.nIn + k];
        const signal = Math.abs(acts[l][k]); // conexões "acesas" quando o neurônio de origem está ativo
        const a = Math.min(1, Math.abs(w)) * (0.15 + 0.55 * signal);
        c.strokeStyle = w > 0 ? `rgba(77,163,255,${a})` : `rgba(255,122,80,${a})`;
        c.lineWidth = 0.4 + Math.min(1.8, Math.abs(w));
        c.beginPath();
        c.moveTo(pos[l][k].x, pos[l][k].y);
        c.lineTo(pos[l + 1][j].x, pos[l + 1][j].y);
        c.stroke();
      }
    }
  });

  c.font = "10.5px Inter, 'Segoe UI', system-ui, sans-serif";
  c.textBaseline = "middle";
  pos.forEach((layer, l) => {
    layer.forEach((p, i) => {
      const v = acts[l][i];
      const t = l === 0 ? v : (v + 1) / 2; // entradas: 0..1, demais: -1..1
      const r = 6.5;
      c.fillStyle = "#0f141d";
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = l === 0 ? `rgba(232,236,243,${0.15 + 0.85 * t})` : `rgba(${Math.round(255 - 178 * t)},${Math.round(122 + 41 * t)},${Math.round(80 + 175 * t)},${0.35 + 0.65 * Math.abs(v)})`;
      c.beginPath();
      c.arc(p.x, p.y, r - 1.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#a4adbf";
      if (l === 0) {
        c.textAlign = "right";
        c.fillText(INPUT_LABELS[i] || "", p.x - 11, p.y);
      } else if (l === sizes.length - 1) {
        c.textAlign = "left";
        c.fillStyle = "#e8ecf3";
        c.fillText(OUTPUT_LABELS[i], p.x + 11, p.y - 6);
        c.fillStyle = v >= 0 ? "#4da3ff" : "#ff7a50";
        const desc = i === 0 ? (v > 0.15 ? "direita" : v < -0.15 ? "esquerda" : "reto") : v > 0 ? "acelera" : "freia";
        c.fillText(`${v >= 0 ? "+" : ""}${v.toFixed(2)} ${desc}`, p.x + 11, p.y + 7);
      }
    });
  });
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
}

// ---------- Gráfico de evolução (% da prova completada) ----------
function drawChart() {
  if (!chartCtx) return;
  const c = chartCtx, Wc = chartW, Hc = CHART_H;
  c.clearRect(0, 0, Wc, Hc);
  const h = pop.history;
  c.font = "10.5px Inter, 'Segoe UI', system-ui, sans-serif";
  const padL = 32, padB = 18, padT = 8, padR = 6;
  const plotH = Hc - padB - padT;
  const y = (v) => padT + (1 - v) * plotH;

  // grade
  c.strokeStyle = "#1e2533";
  c.fillStyle = "#6f7a8f";
  c.lineWidth = 1;
  for (const v of [0, 0.5, 1]) {
    c.beginPath();
    c.moveTo(padL, y(v));
    c.lineTo(Wc - padR, y(v));
    c.stroke();
    c.fillText(`${v * 100}%`, 2, y(v) + 3);
  }

  if (h.length < 2) {
    c.fillStyle = "#6f7a8f";
    c.fillText("O gráfico aparece após 2 gerações", padL + 8, Hc / 2);
    return;
  }
  const x = (i) => padL + (i * (Wc - padL - padR)) / (h.length - 1);

  // marca as trocas de pista
  c.setLineDash([3, 3]);
  c.strokeStyle = "#3a465c";
  for (let i = 1; i < h.length; i++) {
    if (h[i].track !== h[i - 1].track) {
      c.beginPath();
      c.moveTo(x(i), padT);
      c.lineTo(x(i), Hc - padB);
      c.stroke();
    }
  }
  c.setLineDash([]);

  // área + linha do melhor
  c.beginPath();
  h.forEach((p, i) => (i ? c.lineTo(x(i), y(p.bestPct)) : c.moveTo(x(i), y(p.bestPct))));
  c.lineTo(x(h.length - 1), y(0));
  c.lineTo(x(0), y(0));
  c.closePath();
  c.fillStyle = "rgba(255,138,31,.12)";
  c.fill();

  const line = (key, color) => {
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    h.forEach((p, i) => (i ? c.lineTo(x(i), y(p[key])) : c.moveTo(x(i), y(p[key]))));
    c.stroke();
  };
  line("avgPct", "#4da3ff");
  line("bestPct", "#ff8a1f");

  c.fillStyle = "#6f7a8f";
  c.textAlign = "right";
  c.fillText(`geração ${h.length}`, Wc - padR, Hc - 4);
  c.textAlign = "left";
  c.fillText("1", padL, Hc - 4);
}

// ---------- Classificação ----------
function updateLeaderboard() {
  const total = track.checkpoints.length * MAX_LAPS;
  const ranked = pop.cars.map((c, i) => ({ c, id: i + 1 })).sort((a, b) => b.c.fitness - a.c.fitness).slice(0, 5);
  $("lb-body").innerHTML = ranked
    .map(({ c, id }, pos) => {
      const pct = Math.min(100, (c.checkpoints / total) * 100);
      const status = c.finished ? '<span class="tag">fim</span>' : "";
      const cls = !c.alive && !c.finished ? ' class="dead"' : "";
      return `<tr${cls}><td>${pos + 1}</td><td>#${String(id).padStart(2, "0")}${status}</td>` +
        `<td>${Math.min(c.laps + 1, MAX_LAPS)}/${MAX_LAPS}</td>` +
        `<td><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div></td>` +
        `<td>${c.alive ? `${Math.round(c.speed * 45)} <span class="muted">km/h</span>` : '<span class="muted">–</span>'}</td></tr>`;
    })
    .join("");
}

// ---------- Estatísticas ----------
let uiTick = 0;
function updateStats() {
  $("k-gen").textContent = pop.generation;
  $("k-alive").textContent = `${pop.aliveCount()}/${POP_SIZE}`;
  const last = pop.history[pop.history.length - 1];
  $("k-record").textContent = pop.bestEverFitness === -Infinity ? "–" : pop.bestEverFitness.toFixed(1);
  $("k-lap").textContent = pop.bestLap === null ? "–" : `${(pop.bestLap / 60).toFixed(2)}s`;
  $("hud-gen").textContent = pop.generation;
  $("gen-progress").style.width = `${(pop.frame / MAX_FRAMES) * 100}%`;
  if (uiTick++ % 6 === 0) {
    updateLeaderboard();
    $("lb-note").textContent = last ? `ger. anterior: ${last.finished} completaram` : "top 5";
  }
}

function updateHud() {
  $("hud-track").textContent = track.name;
  $("hud-sub").textContent = track.realLength === "—" ? track.location : `${track.location} · ${track.realLength}`;
}

// ---------- Loop ----------
function tick() {
  if (!paused) {
    for (let i = 0; i < speed; i++) {
      const anyAlive = pop.step();
      if (!anyAlive || pop.frame >= MAX_FRAMES) {
        pop.evolve();
        drawChart();
      }
    }
  }
  draw();
  drawNet(pop.leader().brain);
  updateStats();
  requestAnimationFrame(tick);
}

// ---------- Controles ----------
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2400);
}

function setSpeed(v) {
  speed = v;
  document.querySelectorAll("#speed-seg button").forEach((b) => b.classList.toggle("active", Number(b.dataset.speed) === v));
}
document.querySelectorAll("#speed-seg button").forEach((btn) => btn.addEventListener("click", () => setSpeed(Number(btn.dataset.speed))));

function setPaused(p) {
  paused = p;
  $("ico-pause").toggleAttribute("hidden", p);
  $("ico-play").toggleAttribute("hidden", !p);
  $("hud-state").textContent = p ? "PAUSADO" : "AO VIVO";
  document.querySelector(".live").classList.toggle("paused", p);
}

function selectTrack(i) {
  track = tracks[i];
  pop.setTrack(track);
  document.querySelectorAll(".track-card").forEach((el, j) => el.classList.toggle("active", j === i));
  updateHud();
  toast(`${track.name}: os cérebros atuais foram mantidos`);
}

function newPopulation(seed) {
  pop = new Population(POP_SIZE, track, seed);
  drawChart();
}

// Cartões de pista com miniatura
function buildTrackCards() {
  const wrap = $("track-cards");
  tracks.forEach((t, i) => {
    const card = document.createElement("button");
    card.className = "track-card" + (i === 0 ? " active" : "");
    const thumb = document.createElement("canvas");
    const tctx = setupCanvas(thumb, 92, 60);
    tctx.drawImage(trackLayer(t), 0, 0, 92, 60);
    const dots = Array.from({ length: 4 }, (_, k) => `<i class="${k < t.difficulty ? "on" : ""}"></i>`).join("");
    const info = document.createElement("div");
    info.innerHTML = `<div class="tc-name">${t.name}</div><div class="tc-loc">${t.location}</div>` +
      `<div class="tc-meta"><span>${t.realLength}</span><span class="diff" title="Dificuldade">${dots}</span></div>`;
    card.append(thumb, info);
    card.addEventListener("click", () => selectTrack(i));
    wrap.appendChild(card);
  });
}

$("btn-pause").addEventListener("click", () => setPaused(!paused));
$("btn-skip").addEventListener("click", () => { pop.evolve(); drawChart(); });
$("btn-reset").addEventListener("click", () => { newPopulation(); toast("Recomeçando do zero, com cérebros aleatórios"); });
$("btn-save").addEventListener("click", () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pop.bestEver || pop.leader().brain));
  toast("Melhor cérebro salvo neste navegador");
});
$("btn-load").addEventListener("click", () => {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return toast("Nenhum cérebro salvo ainda");
  newPopulation(NeuralNetwork.fromJSON(JSON.parse(raw)));
  toast("Cérebro carregado. A nova população nasceu dele");
});
$("btn-download").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(pop.bestEver || pop.leader().brain, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `cerebro-${track.id}-geracao-${pop.generation}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
$("btn-import").addEventListener("click", () => $("file-import").click());
$("file-import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    newPopulation(NeuralNetwork.fromJSON(JSON.parse(await file.text())));
    toast(`Cérebro importado de ${file.name}`);
  } catch {
    toast("Arquivo inválido");
  }
  e.target.value = "";
});
$("chk-sensors").addEventListener("change", (e) => (showSensors = e.target.checked));
$("chk-labels").addEventListener("change", (e) => (showLabels = e.target.checked));
$("chk-leader").addEventListener("change", (e) => (onlyLeader = e.target.checked));

document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  const k = e.key.toLowerCase();
  if (k === " ") { e.preventDefault(); setPaused(!paused); }
  else if (k === "n") { pop.evolve(); drawChart(); }
  else if (k === "r") newPopulation();
  else if (k === "s") { showSensors = !showSensors; $("chk-sensors").checked = showSensors; }
  else if (["1", "2", "3", "4"].includes(k)) setSpeed([1, 3, 10, 30][Number(k) - 1]);
});
window.addEventListener("resize", sizeSidePanels);

buildTrackCards();
updateHud();
sizeSidePanels();
tick();
