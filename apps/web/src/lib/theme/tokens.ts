import type { SiteRuntimeConfig } from "@/lib/api";
import type { FontId, TypeScaleId, SpacingId } from "@contracts/theme.contract";

// Tenant theme tokens are user-controllable JSON. Per theme.contract security note
// we WHITE-LIST keys and strictly validate values before they ever touch the DOM,
// so no arbitrary string can be written into a CSS variable (CSS injection / XSS).
//
// THIS FILE is the real whitelist choke-point: every design token is mapped to a
// FIXED CSS value chosen from a closed enum / clamped numeric range. Raw token
// strings are NEVER written into a CSS variable or font-family. Unknown or invalid
// values are dropped and fall back to the existing /site defaults.

export const DEFAULT_TOKENS = {
  primary: "#2A4FDD", // Cobalt
  bg: "#0F172A", // Dark Slate
} as const;

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

// Allowed COLOR token keys -> CSS variable name they drive.
const TOKEN_TO_CSSVAR: Record<string, string> = {
  primary: "--brand",
  bg: "--tenant-bg",
};

// FontId -> a FIXED, hardcoded font-family stack. The value references a next/font
// CSS variable (--font-jakarta etc.) loaded in the /site layout, with safe generic
// fallbacks. Only enum members exist here; any other input never produces output.
// Each var() carries an inner generic fallback so the whole custom property never
// becomes "guaranteed-invalid" when the next/font variable is absent (e.g. in the
// /admin live preview, where /site's next/font vars aren't mounted). That keeps the
// serif-vs-sans distinction visible in preview, and uses the real webfont on /site.
const FONT_STACK: Record<FontId, string> = {
  jakarta: "var(--font-jakarta, ui-sans-serif), ui-sans-serif, system-ui, sans-serif",
  inter: "var(--font-inter, ui-sans-serif), ui-sans-serif, system-ui, sans-serif",
  sora: "var(--font-sora, ui-sans-serif), ui-sans-serif, system-ui, sans-serif",
  poppins: "var(--font-poppins, ui-sans-serif), ui-sans-serif, system-ui, sans-serif",
  playfair: "var(--font-playfair, ui-serif), ui-serif, Georgia, serif",
  lora: "var(--font-lora, ui-serif), ui-serif, Georgia, serif",
  archivo: "var(--font-archivo, ui-sans-serif), ui-sans-serif, system-ui, sans-serif",
};

const FONT_IDS = Object.keys(FONT_STACK) as FontId[];
const isFontId = (v: unknown): v is FontId =>
  typeof v === "string" && (FONT_IDS as string[]).includes(v);

// TypeScale enum -> FIXED multiplier applied to font sizes via calc().
const TYPE_SCALE: Record<TypeScaleId, string> = {
  compact: "0.92",
  normal: "1",
  relaxed: "1.12",
};
const isTypeScale = (v: unknown): v is TypeScaleId =>
  typeof v === "string" && v in TYPE_SCALE;

// Spacing enum -> FIXED multiplier applied to key paddings via calc().
const SPACING: Record<SpacingId, string> = {
  tight: "0.85",
  cozy: "1",
  roomy: "1.2",
};
const isSpacing = (v: unknown): v is SpacingId =>
  typeof v === "string" && v in SPACING;

const RADIUS_MIN = 0;
const RADIUS_MAX = 28;

function hexToRgbChannels(hex: string): string | null {
  if (!HEX.test(hex)) return null;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

// Relative luminance -> pick readable foreground (white/near-black) for brand fills.
function readableFg(hex: string): string {
  const ch = hexToRgbChannels(hex);
  if (!ch) return "255 255 255";
  const [r, g, b] = ch.split(" ").map(Number).map((v) => v / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.6 ? "15 23 42" : "255 255 255";
}

export interface SkinVars {
  [cssVar: string]: string;
}

// Build a validated map of CSS variable -> safe value from raw tokens.
// Any invalid/unknown token is dropped silently and falls back to defaults.
export function tokensToCssVars(tokens: Record<string, string | number>): SkinVars {
  const merged: Record<string, string | number> = { ...DEFAULT_TOKENS, ...tokens };
  const out: SkinVars = {};

  // ---- colors (primary/bg) — unchanged behaviour ----
  for (const [key, cssVar] of Object.entries(TOKEN_TO_CSSVAR)) {
    const raw = merged[key];
    const channels = typeof raw === "string" ? hexToRgbChannels(raw) : null;
    const fallback = hexToRgbChannels(DEFAULT_TOKENS[key as keyof typeof DEFAULT_TOKENS]);
    out[cssVar] = channels ?? fallback!;
    if (cssVar === "--brand") {
      out["--brand-fg"] = readableFg((typeof raw === "string" && HEX.test(raw)) ? raw : DEFAULT_TOKENS.primary);
    }
  }

  // ---- fonts (enum -> fixed stack) ----
  // Only emit when the token is a known FontId; otherwise the CSS variable is
  // absent and globals.css falls back to its existing display/sans defaults.
  if (isFontId(tokens.fontHead)) out["--site-font-head"] = FONT_STACK[tokens.fontHead];
  if (isFontId(tokens.fontBody)) out["--site-font-body"] = FONT_STACK[tokens.fontBody];

  // ---- type scale (enum -> fixed multiplier) ----
  if (isTypeScale(tokens.typeScale)) out["--site-type-scale"] = TYPE_SCALE[tokens.typeScale];

  // ---- spacing density (enum -> fixed multiplier) ----
  if (isSpacing(tokens.spacing)) out["--site-space"] = SPACING[tokens.spacing];

  // ---- radius (number -> clamped px) ----
  const rawRadius = tokens.radius;
  const rNum = typeof rawRadius === "number" ? rawRadius : Number(rawRadius);
  if (Number.isFinite(rNum)) {
    const r = Math.max(RADIUS_MIN, Math.min(RADIUS_MAX, Math.round(rNum)));
    out["--site-r-md"] = `${r}px`;
    out["--site-r-sm"] = `${Math.max(RADIUS_MIN, Math.round(r * 0.7))}px`;
    out["--site-r-lg"] = `${Math.min(RADIUS_MAX + 12, Math.round(r * 1.6))}px`;
  }

  return out;
}

export function runtimeToCssVars(cfg: SiteRuntimeConfig | null): SkinVars {
  return tokensToCssVars(cfg?.theme.tokens ?? {});
}
