// =============================================================
// REDE NEURAL
// Rede feed-forward simples com ativação tanh.
// Ela não é treinada com backpropagation: os pesos evoluem
// por mutação e cruzamento (algoritmo genético).
// =============================================================

function gaussian() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

class NeuralNetwork {
  // sizes: ex. [8, 8, 2] => 8 entradas, 8 neurônios ocultos, 2 saídas
  constructor(sizes, layers) {
    this.sizes = sizes;
    this.layers = layers || sizes.slice(1).map((nOut, i) => {
      const nIn = sizes[i];
      return {
        nIn,
        nOut,
        weights: Array.from({ length: nIn * nOut }, () => Math.random() * 2 - 1),
        biases: Array.from({ length: nOut }, () => Math.random() * 2 - 1),
      };
    });
    this.activations = [];
  }

  feed(inputs) {
    let a = inputs;
    this.activations = [inputs];
    for (const L of this.layers) {
      const out = new Array(L.nOut);
      for (let j = 0; j < L.nOut; j++) {
        let sum = L.biases[j];
        const off = j * L.nIn;
        for (let k = 0; k < L.nIn; k++) sum += L.weights[off + k] * a[k];
        out[j] = Math.tanh(sum);
      }
      a = out;
      this.activations.push(out);
    }
    return a;
  }

  clone() {
    return new NeuralNetwork(
      this.sizes,
      this.layers.map((L) => ({ nIn: L.nIn, nOut: L.nOut, weights: L.weights.slice(), biases: L.biases.slice() }))
    );
  }

  // Cada peso tem `rate` de chance de receber um empurrão aleatório.
  mutate(rate, amount) {
    for (const L of this.layers) {
      for (const arr of [L.weights, L.biases]) {
        for (let i = 0; i < arr.length; i++) {
          if (Math.random() < rate) arr[i] += gaussian() * amount;
        }
      }
    }
  }

  // Filho recebe cada peso de um dos pais, 50% de chance cada.
  static crossover(a, b) {
    const child = a.clone();
    child.layers.forEach((L, li) => {
      const B = b.layers[li];
      for (let i = 0; i < L.weights.length; i++) if (Math.random() < 0.5) L.weights[i] = B.weights[i];
      for (let i = 0; i < L.biases.length; i++) if (Math.random() < 0.5) L.biases[i] = B.biases[i];
    });
    return child;
  }

  toJSON() {
    return { sizes: this.sizes, layers: this.layers };
  }

  static fromJSON(obj) {
    return new NeuralNetwork(
      obj.sizes,
      obj.layers.map((L) => ({ nIn: L.nIn, nOut: L.nOut, weights: L.weights.slice(), biases: L.biases.slice() }))
    );
  }
}
