/** Kite's living sky. Here the weather is the news: clear when every site is fine, overcast when something needs a look, a storm when one is down. */
import { useEffect, useRef } from "preact/hooks";
import { Fella, type Feel } from "./fella";
const FRAG = `precision highp float; uniform vec2 res; uniform float t; uniform vec3 top; uniform vec3 low; uniform vec3 lit; uniform vec3 shade; uniform float cover; uniform float stars; uniform float dpr;
float h(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(17.1,9.2); a*=0.5; } return s; }
void main(){ vec2 xy=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y); vec2 uv=xy/res; float asp=res.x/res.y; vec3 c=mix(top,low,pow(uv.y,0.85));
  float persp=1.0/(0.35+uv.y*0.9); vec2 p=vec2((uv.x-0.5)*asp*persp*1.7+t*0.018,persp*1.9);
  float w=fbm(p*1.3+t*0.01); float d=fbm(p*1.7+w*0.9); float m=smoothstep(cover,cover+0.3,d); float under=smoothstep(cover,cover+0.42,fbm(p*1.7+w*0.9+vec2(0.05,-0.1)));
  vec3 cl=mix(lit,shade,under*0.62); c=mix(c,cl,m*0.92*(1.0-smoothstep(0.35,1.15,uv.y*0.7)));
  vec2 q=xy/dpr; vec2 g=floor(q/22.0); vec2 o=vec2(h(g+7.0),h(g+11.0))*0.7+0.15; float s=step(0.62,h(g))*(1.0-smoothstep(0.2,1.0,length(q-(g+o)*22.0)/(0.5+h(g+5.0)*0.9)))*(0.55+0.45*sin(t*1.4+h(g+3.0)*30.0)); c+=stars*s*(1.0-m)*(1.0-uv.y)*0.9;
  gl_FragColor=vec4(c+(h(xy+fract(t))-0.5)*0.012,1.0); }`;
const MOODS = {
  dawn: ["#5d7fae", "#f0c4a2", "#ffe3cf", "#b58ea2", 0.47, 0], day: ["#2f78b7", "#a9d4ec", "#ffffff", "#a9bfd0", 0.48, 0], dusk: ["#3b4a78", "#e59a6f", "#ffc7a0", "#7a5674", 0.45, 0.12], night: ["#0a1226", "#2a3a5c", "#5b6c92", "#18223c", 0.46, 1],
  cloud: ["#61788c", "#b9c6cf", "#e4eaee", "#8796a3", 0.37, 0], storm: ["#333b45", "#7d8891", "#a9b2b9", "#454e58", 0.32, 0],
} as const;
export type Mood = keyof typeof MOODS;
export const hour = (h = new Date().getHours()): Mood => (h < 6 || h >= 20 ? "night" : h < 8 ? "dawn" : h < 18 ? "day" : "dusk");
const rgb = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);

export function Face({ mood = "day", mark }: { mood?: Mood; mark?: number }) {
  const night = mood === "night", storm = mood === "storm", id = mark ? "fm" : "ff";
  return <svg class={mark ? "" : "face"} width={mark} height={mark} viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id={id} x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" /><stop offset="1" stop-color={mark ? "#dfe7ec" : night ? "#cdd6ea" : mood === "dusk" || mood === "dawn" ? "#ffe2c4" : "#f3ecd9"} /></linearGradient></defs>
    <circle cx="50" cy="50" r="46" fill={`url(#${id})`} />{night && <g fill="#b3bfda" opacity=".55"><circle cx="28" cy="72" r="6" /><circle cx="72" cy="24" r="8" /><circle cx="80" cy="66" r="4" /></g>}
    <g class="eyes" fill="#16161a"><rect class="lid" x="34" y={storm ? 36 : 38} width="9" height={storm ? 22 : 18} rx="4.5" /><rect class="lid" x="57" y={storm ? 36 : 38} width="9" height={storm ? 22 : 18} rx="4.5" /></g>
  </svg>;
}
/** What he does in each weather, unless a page says otherwise. */
const POSE: Record<Mood, Feel> = { dawn: "wave", day: "wave", dusk: "rest", night: "rest", cloud: "read", storm: "rain" };
const Cloud = ({ dark }: { dark?: boolean }) => <svg class="cloud" viewBox="0 0 300 98" aria-hidden="true"><path d="M36 94a30 30 0 0 1-3-60 39 39 0 0 1 68-9q49 24 98 0a39 39 0 0 1 68 9 30 30 0 0 1-3 60z" fill={dark ? "#8b95a1" : "#fff"} /><path d="M36 94a30 30 0 0 1-27-19q30 11 62 0 38 15 79 2 41 13 79-2 32 11 62 0a30 30 0 0 1-27 19z" fill={dark ? "#737d89" : "#dfe9f0"} /></svg>;
export function Sky({ mood, feel, quiet }: { mood: Mood; feel?: Feel; quiet?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, gl = c.getContext("webgl", { antialias: false, powerPreference: "low-power" }); if (!gl) return;
    const sh = (k: number, s: string) => { const x = gl.createShader(k)!; gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position=vec4(a,0,1); }")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return; gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(p, "a"), 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(p, n), m = MOODS[mood], q = 1.25; ["top", "low", "lit", "shade"].forEach((k, i) => gl.uniform3fv(u(k), rgb(m[i] as string))); gl.uniform1f(u("cover"), m[4]); gl.uniform1f(u("stars"), m[5]); gl.uniform1f(u("dpr"), q);
    const ut = u("t"), ur = u("res"), size = () => { const w = Math.round(c.clientWidth * q), h = Math.round(c.clientHeight * q); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); gl.uniform2f(ur, w, h); } };
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let raf = 0, last = 0, seen = true, dead = false;
    const draw = (t: number) => { size(); gl.uniform1f(ut, 40 + t / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); }, loop = (t: number) => { if (dead) return; if (t - last > 32) { last = t; draw(t); } raf = requestAnimationFrame(loop); }, wake = () => { cancelAnimationFrame(raf); if (!calm && seen && !document.hidden) raf = requestAnimationFrame(loop); };
    draw(0); wake(); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }), ro = new ResizeObserver(() => draw(last)); io.observe(c); ro.observe(c); document.addEventListener("visibilitychange", wake);
    return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", wake); gl.getExtension("WEBGL_lose_context")?.loseContext(); };
  }, [mood]);
  return <><i class="grad" style={{ background: `linear-gradient(${MOODS[mood][0]}, ${MOODS[mood][1]})` }} /><canvas key={mood} ref={ref} aria-hidden="true" />{mood === "storm" && <div class="rain" aria-hidden="true"><i /><i /></div>}{!quiet && <div class="perch"><div><Fella size={132} feel={feel ?? POSE[mood]} onTap={() => {}} /></div><Cloud dark={mood === "storm"} /></div>}</>;
}
