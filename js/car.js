// =============================================================
// CARRO
// Física simples + sensores (raios) + decisão pela rede neural.
// =============================================================

const SENSOR_ANGLES = [-Math.PI / 2, -Math.PI / 4, -Math.PI / 12, 0, Math.PI / 12, Math.PI / 4, Math.PI / 2];
const SENSOR_RANGE = 220;
const CAR_LEN = 18;
const CAR_WID = 9;
const MAX_SPEED = 7;
const ACCEL = 0.25;
const FRICTION = 0.985;
const TURN = 0.1;
const STUCK_LIMIT = 160; // frames sem passar checkpoint => eliminado
const MAX_LAPS = 3;

class Car {
  constructor(track, brain) {
    this.brain = brain;
    this.reset(track);
  }

  reset(track) {
    this.x = track.start.x;
    this.y = track.start.y;
    this.angle = track.start.angle;
    this.speed = 0;
    this.alive = true;
    this.finished = false;
    this.nextCp = 1;
    this.checkpoints = 0;
    this.laps = 0;
    this.frames = 0;
    this.sinceCp = 0;
    this.lapStart = 0;
    this.bestLap = null; // em frames (60 frames = 1 segundo de simulação)
    this.sensors = new Array(SENSOR_ANGLES.length).fill(1);
    this.fitness = 0;
  }

  // Cada sensor devolve a distância até a parede, de 0 (encostado) a 1 (longe).
  sense(track) {
    const R = SENSOR_RANGE;
    for (let i = 0; i < SENSOR_ANGLES.length; i++) {
      const ang = this.angle + SENSOR_ANGLES[i];
      const ex = this.x + Math.cos(ang) * R;
      const ey = this.y + Math.sin(ang) * R;
      let best = 1;
      for (const w of track.walls) {
        if (Math.abs(w.mx - this.x) > R + 20 || Math.abs(w.my - this.y) > R + 20) continue;
        const t = segIntersect(this.x, this.y, ex, ey, w.a.x, w.a.y, w.b.x, w.b.y);
        if (t !== null && t < best) best = t;
      }
      this.sensors[i] = best;
    }
  }

  corners() {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const hl = CAR_LEN / 2, hw = CAR_WID / 2;
    return [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([dx, dy]) => ({
      x: this.x + dx * c - dy * s,
      y: this.y + dx * s + dy * c,
    }));
  }

  collides(track) {
    const p = this.corners();
    for (const w of track.walls) {
      if (Math.abs(w.mx - this.x) > 40 || Math.abs(w.my - this.y) > 40) continue;
      for (let i = 0; i < 4; i++) {
        const a = p[i], b = p[(i + 1) % 4];
        if (segIntersect(a.x, a.y, b.x, b.y, w.a.x, w.a.y, w.b.x, w.b.y) !== null) return true;
      }
    }
    return false;
  }

  update(track) {
    if (!this.alive) return;
    this.frames++;
    this.sinceCp++;

    // 1) Percebe o ambiente
    this.sense(track);

    // 2) A rede neural decide: [volante, acelerador], cada um de -1 a 1
    const [steer, throttle] = this.brain.feed([...this.sensors, this.speed / MAX_SPEED]);

    // 3) Física
    this.speed = Math.max(0, Math.min(MAX_SPEED, (this.speed + throttle * ACCEL) * FRICTION));
    this.angle += steer * TURN * Math.min(1, this.speed / 2);
    const px = this.x, py = this.y;
    this.x += Math.cos(this.angle) * this.speed;
    this.y += Math.sin(this.angle) * this.speed;

    // 4) Passou pelo próximo checkpoint (na ordem certa)?
    const cp = track.checkpoints[this.nextCp];
    if (segIntersect(px, py, this.x, this.y, cp.a.x, cp.a.y, cp.b.x, cp.b.y) !== null) {
      this.checkpoints++;
      this.sinceCp = 0;
      if (this.nextCp === 0) {
        this.laps++;
        const lap = this.frames - this.lapStart;
        this.lapStart = this.frames;
        if (this.bestLap === null || lap < this.bestLap) this.bestLap = lap;
        if (this.laps >= MAX_LAPS) {
          this.finished = true;
          this.alive = false;
        }
      }
      this.nextCp = (this.nextCp + 1) % track.checkpoints.length;
    }

    // 5) Bateu ou ficou parado? Eliminado.
    if (this.collides(track) || this.sinceCp > STUCK_LIMIT) this.alive = false;

    // Fitness: checkpoints cruzados + crédito parcial por estar perto do
    // próximo (ajuda a destravar curvas difíceis) - um pouco pelo tempo gasto.
    const next = track.checkpoints[this.nextCp];
    const d = Math.hypot((next.a.x + next.b.x) / 2 - this.x, (next.a.y + next.b.y) / 2 - this.y);
    const partial = Math.max(0, 1 - d / 120) * 0.9;
    this.fitness = this.checkpoints + partial - this.frames * 0.002;
  }
}
