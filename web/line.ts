/** The sound of a call: hears when you start and stop talking, plays his voice, and lets you cut in. Nothing leaves the phone until you have said something. */
let ctx: AudioContext | null = null, woke = false;
/** An iPhone only allows sound after a tap, so every button that starts a call runs this first. */
export function warm() { try { const A = window.AudioContext ?? (window as any).webkitAudioContext; if (!ctx || ctx.state === "closed") ctx = new A(); void ctx!.resume().catch(() => {}); if (!woke && navigator.userActivation?.isActive !== false && "speechSynthesis" in window) { woke = true; const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } } catch {} return ctx; }
export const RATE = 16000;
export function shrink(x: Float32Array, from: number): Float32Array { const k = from / RATE, out = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < out.length; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.min(x.length, Math.floor((i + 1) * k))); let s = 0; for (let j = a; j < b; j++) s += x[j]; out[i] = s / (b - a); } return out; }
export function wav(parts: Float32Array[]): ArrayBuffer {
  const n = parts.reduce((a, p) => a + p.length, 0), b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true); let o = 44; for (const p of parts) for (const x of p) { v.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; } return b;
}
/** Decides, 31 times a second, whether someone is talking. The room's own noise is learned as it goes. */
export class Turn {
  noise = 0.004; private hot = 0; private cold = 0; private got: Float32Array[] = []; private lead: Float32Array[] = []; talking = false;
  constructor(private start: () => void, private end: (p: Float32Array[]) => void) {}
  push(x: Float32Array, his: number, open: boolean): number {
    let s = 0; for (const v of x) s += v * v; const lv = Math.sqrt(s / (x.length || 1)); if (!open) { this.drop(); return lv; }
    // While he is speaking, a little of his voice comes back through the microphone, so it takes a clearer voice to cut in.
    const need = Math.max(0.011, this.noise * 3.2) * (his > 0.01 ? 2.6 : 1), loud = lv > (this.talking ? need * 0.6 : need); if (!loud && !this.talking) this.noise += (Math.min(lv, 0.03) - this.noise) * (lv < this.noise ? 0.2 : 0.02);
    if (!this.talking) { this.lead.push(x); if (this.lead.length > 14) this.lead.shift(); this.hot = loud ? this.hot + 1 : Math.max(0, this.hot - 1); if (this.hot >= (his > 0.01 ? 8 : 4)) { this.talking = true; this.got = this.lead; this.lead = []; this.cold = 0; this.start(); } return lv; }
    this.got.push(x); this.cold = loud ? 0 : this.cold + 1; if (this.cold >= 24 || this.got.length > 780) { const g = this.got; this.drop(); this.end(g); } return lv;
  }
  /** Ends it now, without waiting for a pause. */
  finish() { const g = this.talking ? this.got : []; this.drop(); if (g.length > 6) this.end(g); }
  drop() { this.talking = false; this.hot = this.cold = 0; this.got = []; this.lead = []; }
}
export class Line {
  his = 0; mine = 0; private own = false; open = false; private s?: MediaStream; private out: GainNode | null = null; private an: AnalyserNode | null = null; private src: AudioBufferSourceNode | null = null; private done: (() => void) | null = null; private node?: AudioWorkletNode; private turn: Turn; dead = false;
  constructor(start: () => void, end: (p: Float32Array[]) => void) { this.turn = new Turn(start, end); }
  /** Resolves false when the browser wants a tap before it lets sound out. */
  async connect(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use the microphone."); try { if ((navigator as any).audioSession) (navigator as any).audioSession.type = "play-and-record"; } catch {}
    this.s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (this.dead) { this.close(); return false; } const c = warm(); if (!c) throw new Error("This browser can't play sound.");
    await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 700))]); await c.audioWorklet.addModule("/ears.js"); if (this.dead) return false; this.node = new AudioWorkletNode(c, "ears", { numberOfOutputs: 1 }); c.createMediaStreamSource(this.s).connect(this.node); const mute = c.createGain(); mute.gain.value = 0; this.node.connect(mute).connect(c.destination);
    this.out = c.createGain(); this.an = c.createAnalyser(); this.an.fftSize = 512; this.out.connect(this.an).connect(c.destination); this.node.port.onmessage = (e) => { this.mine = this.turn.push(shrink(e.data, c.sampleRate), this.level(), this.open); }; return c.state === "running";
  }
  level(): number { if (this.own) return (this.his = 0.09 + 0.07 * Math.sin(performance.now() / 85) * Math.sin(performance.now() / 230)); if (!this.an || !this.src) return (this.his = 0); const d = new Float32Array(this.an.fftSize); this.an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return (this.his = Math.sqrt(s / d.length)); }
  /** Hands over what is being said right now, and stops listening. */
  finish() { this.open = false; this.turn.finish(); }
  get running() { return ctx?.state === "running"; }
  hush() { try { this.src?.stop(); } catch {} this.src = null; speechSynthesis?.cancel(); this.done?.(); this.done = null; }
  /** Plays one piece of speech and waits for the end of it. */
  async play(data: ArrayBuffer): Promise<void> { const c = ctx!; const b = await c.decodeAudioData(data); if (this.dead) return; return new Promise((ok) => { const n = c.createBufferSource(); n.buffer = b; n.connect(this.out!); this.src = n; this.done = ok; n.onended = () => { if (this.src === n) { this.src = null; this.done = null; } ok(); }; n.start(); }); }
  /** The phone's own voice, for when the free voices are used up for the day. */
  aloud(t: string): Promise<void> { if (!("speechSynthesis" in window)) return new Promise((r) => setTimeout(r, 1200 + t.length * 45)); this.own = true; return new Promise<void>((ok) => { const u = new SpeechSynthesisUtterance(t), v = speechSynthesis.getVoices().filter((x) => x.lang.startsWith("en")); u.voice = v.find((x) => /Daniel|Google UK English Male|Aaron/.test(x.name)) ?? v[0] ?? null; u.lang = "en-GB"; const id = setTimeout(ok, 4000 + t.length * 90); this.done = () => { clearTimeout(id); ok(); }; u.onend = u.onerror = () => { clearTimeout(id); this.done = null; ok(); }; speechSynthesis.speak(u); }).finally(() => { this.own = false; }); }
  close() { this.dead = true; this.hush(); this.s?.getTracks().forEach((t) => t.stop()); if (this.node) { this.node.port.onmessage = null; this.node.disconnect(); } try { if ((navigator as any).audioSession) (navigator as any).audioSession.type = "auto"; } catch {} }
}
/** A soft two-note ring, for when he calls while the app is open. Returns what stops it. */
export function ringtone(): () => void {
  const c = warm(); if (!c) return () => {}; const g = c.createGain(); g.gain.value = 0.0001; g.connect(c.destination); const l: OscillatorNode[] = []; const at = () => { if (c.state !== "running") return; for (const [f, d] of [[659, 0], [880, 0.19], [659, 0.38], [880, 0.57]]) { const o = c.createOscillator(), e = c.createGain(), t = c.currentTime + d; o.type = "sine"; o.frequency.value = f; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.16, t + 0.02); e.gain.exponentialRampToValueAtTime(0.001, t + 0.32); o.connect(e).connect(c.destination); o.start(t); o.stop(t + 0.34); l.push(o); } try { navigator.vibrate?.([180, 90, 180]); } catch {} };
  at(); const id = setInterval(at, 2100); return () => { clearInterval(id); for (const o of l) try { o.stop(); } catch {} };
}
