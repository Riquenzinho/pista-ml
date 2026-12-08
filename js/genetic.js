// =============================================================
// ALGORITMO GENÉTICO
// 1. Todos os carros correm até morrer.
// 2. Ordenamos pelo fitness.
// 3. Os melhores (elite) passam direto para a próxima geração.
// 4. O resto nasce do cruzamento de pais escolhidos por torneio,
//    com pequenas mutações.
// =============================================================

const BRAIN_SIZES = [SENSOR_ANGLES.length + 1, 8, 2]; // sensores + velocidade -> 8 ocultos -> volante, acelerador
const ELITE = 3;
const TOURNAMENT = 4;
const MUTATION_RATE = 0.1;
const MUTATION_AMOUNT = 0.5;

class Population {
  constructor(size, track, seedBrain) {
    this.size = size;
    this.track = track;
    this.generation = 1;
    this.frame = 0;
    this.history = [];
    this.bestEver = null;
    this.bestEverFitness = -Infinity;
    this.bestLap = null;

    this.cars = [];
    for (let i = 0; i < size; i++) {
      let brain;
      if (seedBrain) {
        brain = seedBrain.clone();
        if (i > 0) brain.mutate(0.2, 0.4);
      } else {
        brain = new NeuralNetwork(BRAIN_SIZES);
      }
      this.cars.push(new Car(track, brain));
    }
  }

  step() {
    let anyAlive = false;
    for (const c of this.cars) {
      c.update(this.track);
      if (c.alive) anyAlive = true;
      if (c.bestLap !== null && (this.bestLap === null || c.bestLap < this.bestLap)) this.bestLap = c.bestLap;
    }
    this.frame++;
    return anyAlive;
  }

  aliveCount() {
    return this.cars.reduce((n, c) => n + (c.alive ? 1 : 0), 0);
  }

  // Líder: o vivo com maior fitness (ou o melhor geral se todos morreram)
  leader() {
    let best = null;
    for (const c of this.cars) {
      if (c.alive && (!best || c.fitness > best.fitness)) best = c;
    }
    if (best) return best;
    for (const c of this.cars) if (!best || c.fitness > best.fitness) best = c;
    return best;
  }

  tournament(cars) {
    let best = null;
    for (let k = 0; k < TOURNAMENT; k++) {
      const c = cars[Math.floor(Math.random() * cars.length)];
      if (!best || c.fitness > best.fitness) best = c;
    }
    return best;
  }

  evolve() {
    const sorted = [...this.cars].sort((a, b) => b.fitness - a.fitness);
    const best = sorted[0];
    const avg = sorted.reduce((s, c) => s + c.fitness, 0) / sorted.length;
    this.history.push({
      track: this.track.id,
      best: best.fitness,
      avg,
      laps: best.laps,
      // % da prova (MAX_LAPS voltas) completada — comparável entre pistas
      bestPct: Math.min(1, best.checkpoints / (this.track.checkpoints.length * MAX_LAPS)),
      avgPct: sorted.reduce((s, c) => s + Math.min(1, c.checkpoints / (this.track.checkpoints.length * MAX_LAPS)), 0) / sorted.length,
      finished: sorted.filter((c) => c.finished).length,
    });

    if (best.fitness > this.bestEverFitness) {
      this.bestEverFitness = best.fitness;
      this.bestEver = best.brain.clone();
    }

    const nextBrains = [];
    for (let i = 0; i < ELITE; i++) nextBrains.push(sorted[i].brain.clone());
    while (nextBrains.length < this.size) {
      const a = this.tournament(sorted);
      const b = this.tournament(sorted);
      const child = NeuralNetwork.crossover(a.brain, b.brain);
      child.mutate(MUTATION_RATE, MUTATION_AMOUNT);
      nextBrains.push(child);
    }

    this.cars = nextBrains.map((b) => new Car(this.track, b));
    this.generation++;
    this.frame = 0;
  }

  setTrack(track) {
    this.track = track;
    for (const c of this.cars) c.reset(track);
    this.frame = 0;
    this.bestLap = null;
  }
}
