/** The code any Singapore bank app can scan: PayNow to the owner's own number, with the amount and the bill already filled in. */
import qrcode from "qrcode-generator";
const f = (id: string, v: string) => `${id}${String(v.length).padStart(2, "0")}${v}`;
/** CRC-16/CCITT-FALSE, which every EMV payment code ends with. */
export function crc(s: string) { let c = 0xffff; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, "0"); }
/** `to` is a mobile number with its country code or a business number (UEN), `cents` the amount, `ref` what shows up on the bank statement. */
export function payload(to: string, cents: number, ref: string, year: number) {
  const uen = /^(\d{8,9}[A-Z]|[TRS]\d{2}[A-Z]{2}\d{4}[A-Z])$/.test(to); if (!uen && !/^65[3689]\d{7}$/.test(to)) throw new Error("PayNow needs a Singapore mobile number or a business number."); if (!Number.isInteger(cents) || cents < 1 || cents > 20_000_000) throw new Error("That amount can't go on a PayNow code.");
  const s = f("00", "01") + f("01", "12") + f("26", f("00", "SG.PAYNOW") + f("01", uen ? "2" : "0") + f("02", uen ? to : `+${to}`) + f("03", "0") + f("04", `${year + 5}1231`)) + f("52", "0000") + f("53", "702") + f("54", (cents / 100).toFixed(2)) + f("58", "SG") + f("59", "NA") + f("60", "Singapore") + f("62", f("01", ref.replace(/[^A-Za-z0-9-]/g, "").slice(0, 25))) + "6304"; return s + crc(s);
}
export function cells(text: string) { const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make(); const n = q.getModuleCount(); return { n, on: (y: number, x: number) => q.isDark(y, x) }; }
const TABLE = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** As a picture, because bank apps can read a code from the photo album. */
export async function png(text: string, scale = 12): Promise<Uint8Array> {
  const { n, on } = cells(text), w = (n + 8) * scale, row = Math.ceil(w / 8) + 1, raw = new Uint8Array(row * w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const r = Math.floor(y / scale) - 4, c = Math.floor(x / scale) - 4; if (r >= 0 && c >= 0 && r < n && c < n && on(r, c)) raw[y * row + 1 + (x >> 3)] |= 128 >> (x & 7); }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()), out: Uint8Array[] = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
  const add = (t: string, d: Uint8Array) => { const b = new Uint8Array(12 + d.length), v = new DataView(b.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i); b.set(d, 8); v.setUint32(8 + d.length, crc32(b.subarray(4, 8 + d.length))); out.push(b); }, h = new Uint8Array(13), v = new DataView(h.buffer);
  v.setUint32(0, w); v.setUint32(4, w); h[8] = 1; h[9] = 3; add("IHDR", h); add("PLTE", new Uint8Array([255, 255, 255, 123, 28, 125])); add("IDAT", z); add("IEND", new Uint8Array());
  const all = new Uint8Array(out.reduce((a, b) => a + b.length, 0)); let o = 0; for (const b of out) { all.set(b, o); o += b.length; } return all;
}
