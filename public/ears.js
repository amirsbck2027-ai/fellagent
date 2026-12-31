// Passes the microphone on in short pieces, as numbers. Nothing is kept here.
registerProcessor("ears", class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(Math.round(sampleRate * 0.032)); this.n = 0; }
  process([i]) { const x = i[0]; if (x) for (let k = 0; k < x.length; k++) { this.b[this.n++] = x[k]; if (this.n === this.b.length) { this.port.postMessage(this.b.slice()); this.n = 0; } } return true; }
});
