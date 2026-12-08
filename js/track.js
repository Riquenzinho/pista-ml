// =============================================================
// PISTA
// Cada pista é definida por alguns pontos de controle do centro.
// A partir deles geramos uma curva suave, as duas paredes
// (interna e externa) e os checkpoints que medem o progresso.
// =============================================================

// Os circuitos reais são traçados APROXIMADOS (simplificados para caber
// na tela e serem pilotáveis), desenhados a partir dos mapas oficiais.
const TRACK_DEFS = [
  {
    id: "treino",
    name: "Oval de Treino",
    location: "Pista-escola",
    realLength: "—",
    difficulty: 1,
    width: 70,
    points: [[160, 330], [230, 140], [500, 90], [800, 130], [900, 300], [820, 500], [520, 570], [230, 530]],
    labels: [],
  },
  {
    id: "daytona",
    name: "Daytona",
    location: "Daytona Beach, EUA · Rolex 24",
    realLength: "5,73 km",
    difficulty: 4,
    width: 38,
    // Traçado sobre o mapa oficial do road course (coordenadas da imagem).
    fit: true,
    points: [
      [300, 300], [370, 290], [414, 264], [424, 240], [408, 222], [365, 214], [320, 203], [285, 200],
      [268, 182], [285, 162], [330, 160], [438, 164], [490, 130], [525, 104], [544, 108], [546, 128],
      [505, 172], [474, 210], [484, 234], [522, 240], [562, 222], [585, 160], [588, 100], [570, 50],
      [520, 25], [400, 20], [270, 18], [250, 22], [238, 36], [214, 37], [204, 22], [188, 18],
      [100, 25], [40, 60], [15, 130], [40, 200], [120, 250], [220, 290],
    ],
    labels: [
      { at: [282, 316], text: "Tri-oval" },
      { at: [150, 192], text: "Horseshoe" },
      { at: [418, 150], text: "Infield" },
      { at: [212, 62], text: "Bus Stop" },
      { at: [596, 150], text: "Banking" },
    ],
  },
  {
    id: "interlagos",
    name: "Interlagos",
    location: "São Paulo, Brasil · José Carlos Pace",
    realLength: "4,31 km",
    difficulty: 3,
    width: 40,
    // Pontos traçados sobre o mapa oficial (coordenadas da imagem);
    // `fit: true` faz o código escalar e centralizar na tela.
    fit: true,
    points: [
      [380, 16], [265, 17], [180, 50], [90, 105], [45, 145], [40, 175], [62, 200], [62, 236],
      [75, 274], [120, 292], [250, 292], [352, 291], [388, 272], [386, 236], [365, 205], [320, 170],
      [258, 142], [226, 118], [226, 86], [250, 62], [282, 60], [298, 88], [312, 104], [328, 94],
      [362, 62], [390, 52], [404, 66], [400, 100], [402, 138], [430, 165], [468, 176], [490, 150],
      [490, 108], [466, 58], [432, 24],
    ],
    labels: [
      { at: [300, 4], text: "Reta dos Boxes" },
      { at: [8, 160], text: "S do Senna" },
      { at: [30, 300], text: "Curva do Sol" },
      { at: [220, 305], text: "Reta Oposta" },
      { at: [410, 290], text: "Descida do Lago" },
      { at: [190, 135], text: "Ferradura" },
      { at: [222, 48], text: "Laranjinha" },
      { at: [312, 122], text: "Pinheirinho" },
      { at: [420, 42], text: "Bico de Pato" },
      { at: [370, 160], text: "Mergulho" },
      { at: [470, 196], text: "Junção" },
      { at: [500, 70], text: "Subida" },
    ],
  },
  {
    id: "lemans",
    name: "Le Mans",
    location: "Le Mans, França · Circuit de la Sarthe",
    realLength: "13,63 km",
    difficulty: 2,
    width: 44,
    // Traçado sobre o mapa oficial (coordenadas da imagem), sentido horário.
    fit: true,
    points: [
      [215, 372], [140, 370], [72, 362], [52, 335], [58, 268], [48, 238], [42, 214], [72, 196],
      [200, 170], [290, 156], [312, 162], [338, 152], [455, 118], [478, 122], [500, 108], [540, 92],
      [615, 88], [662, 84], [688, 96], [684, 124], [652, 168], [600, 228], [552, 268], [544, 300], [546, 326],
      [515, 338], [468, 346], [425, 360], [398, 348], [370, 352], [340, 364], [290, 368],
    ],
    labels: [
      { at: [190, 398], text: "Largada" },
      { at: [10, 385], text: "Courbe Dunlop" },
      { at: [8, 180], text: "Tertre Rouge" },
      { at: [250, 120], text: "Reta Hunaudières" },
      { at: [610, 62], text: "Mulsanne" },
      { at: [440, 275], text: "Indianápolis" },
      { at: [565, 345], text: "Arnage" },
      { at: [360, 395], text: "Maison Blanche" },
    ],
  },
];

// Interseção entre os segmentos AB e CD.
// Retorna t (0..1, posição ao longo de AB) ou null se não cruzam.
function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay;
  const sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (den === 0) return null;
  const qx = cx - ax, qy = cy - ay;
  const t = (qx * sy - qy * sx) / den;
  const u = (qx * ry - qy * rx) / den;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return t;
  return null;
}

// Curva Catmull-Rom fechada passando pelos pontos de controle.
function catmullRom(pts, steps) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (k) =>
        0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      out.push({ x: f(0), y: f(1) });
    }
  }
  return out;
}

// Reamostra a curva com pontos igualmente espaçados.
function resample(pts, spacing) {
  const out = [pts[0]];
  let carry = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    let d = spacing - carry;
    while (d <= segLen) {
      const t = d / segLen;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      d += spacing;
    }
    carry = segLen - (d - spacing);
  }
  // remove o último se ficou colado no primeiro
  const last = out[out.length - 1];
  if (Math.hypot(last.x - out[0].x, last.y - out[0].y) < spacing * 0.5) out.pop();
  return out;
}

// Escala e centraliza pontos (e rótulos) para caber no canvas 1000x650.
function fitToCanvas(def, W = 1000, H = 650, margin = 60) {
  const xs = def.points.map((p) => p[0]), ys = def.points.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min((W - 2 * margin) / (maxX - minX), (H - 2 * margin) / (maxY - minY));
  const ox = (W - (maxX - minX) * s) / 2, oy = (H - (maxY - minY) * s) / 2;
  const tf = ([x, y]) => [ox + (x - minX) * s, oy + (y - minY) * s];
  return { ...def, points: def.points.map(tf), labels: def.labels.map((l) => ({ ...l, at: tf(l.at) })) };
}

class Track {
  constructor(def) {
    if (def.fit) def = fitToCanvas(def);
    Object.assign(this, def);
    this.center = resample(catmullRom(def.points, 40), 20);

    const n = this.center.length;
    const half = def.width / 2;
    this.inner = [];
    this.outer = [];
    for (let i = 0; i < n; i++) {
      const prev = this.center[(i - 1 + n) % n];
      const next = this.center[(i + 1) % n];
      const dx = next.x - prev.x, dy = next.y - prev.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len, ny = dx / len;
      const c = this.center[i];
      this.inner.push({ x: c.x + nx * half, y: c.y + ny * half });
      this.outer.push({ x: c.x - nx * half, y: c.y - ny * half });
    }

    // Paredes = segmentos das duas bordas (com ponto médio para filtro rápido)
    this.walls = [];
    for (const side of [this.inner, this.outer]) {
      for (let i = 0; i < n; i++) {
        const a = side[i], b = side[(i + 1) % n];
        this.walls.push({ a, b, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 });
      }
    }

    // Checkpoints: linhas atravessando a pista a cada 3 pontos (~75px)
    this.checkpoints = [];
    for (let i = 0; i < n; i += 3) {
      this.checkpoints.push({ a: this.inner[i], b: this.outer[i] });
    }

    const c0 = this.center[0], c1 = this.center[1];
    this.start = { x: c0.x, y: c0.y, angle: Math.atan2(c1.y - c0.y, c1.x - c0.x) };
  }
}
