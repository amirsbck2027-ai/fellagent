/** This version of Preact leaves plain numbers in a style without a unit, and browsers then ignore them. So sizes get their "px" here, once for every page. */
import { options } from "preact";
const BARE = /^--|^(opacity|order|scale|flex|flexGrow|flexShrink|fontWeight|lineHeight|zIndex|zoom|aspectRatio|animationIterationCount|columns|gridRow|gridColumn)/, was = options.vnode;
options.vnode = (v) => { const s = typeof v.type === "string" ? (v.props as any)?.style : null; if (s && typeof s === "object") for (const k in s) if (typeof s[k] === "number" && s[k] && !BARE.test(k)) { (v.props as any).style = Object.fromEntries(Object.entries(s).map(([a, b]) => [a, typeof b === "number" && b && !BARE.test(a) ? `${b}px` : b])); break; } was?.(v); };
