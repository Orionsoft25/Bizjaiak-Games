// src/ui/theme.ts
import type { CSSProperties } from "react";
export const UI = {
  // ⬆️ subimos un pelín el fondo para que el lobby no se “aplane”
  bg: "#0d1628",

  // ⬆️ más contraste en superficies
  panel: "rgba(255,255,255,0.085)",
  panel2: "rgba(255,255,255,0.10)",
  panelStrong: "rgba(10,16,30,0.78)",

  // ⬆️ stroke un poco más visible
  stroke: "rgba(255,255,255,0.12)",
  strokeStrong: "rgba(0,245,212,0.35)",

  accent: "#00f5d4",
  danger: "#f43f5e",

  text: "#ffffff",
  muted: "rgba(255,255,255,0.72)",
  dim: "rgba(255,255,255,0.48)",
} as const;

export function withAlpha(hex: string, alphaHex: string) {
  if (typeof hex !== "string") return hex as any;
  if (!hex.startsWith("#")) return hex as any;
  if (hex.length !== 7) return hex as any;
  return `${hex}${alphaHex}`;
}
/** Layout base reutilizable */

export const layout = {
  appShell: {
    height: "100dvh",
    minHeight: "100vh",
    background: UI.bg,
    color: UI.text,
    display: "flex",
    flexDirection: "column" as const,
    overflow: "hidden",
  },

  glowBg: {
    position: "fixed" as const,
    inset: 0,
    pointerEvents: "none" as const,
    background:
      "radial-gradient(900px 500px at 20% 10%, rgba(0,245,212,0.12), transparent 60%)," +
      "radial-gradient(700px 500px at 90% 20%, rgba(244,63,94,0.10), transparent 55%)," +
      "radial-gradient(800px 600px at 50% 95%, rgba(255,255,255,0.06), transparent 60%)",
  },

  wrap: {
    width: "100%",
    maxWidth: 620,
    margin: "0 auto",
    boxSizing: "border-box" as const,
  },

  card: {
    width: "100%",
    boxSizing: "border-box" as const,
    borderRadius: 20,
    background: UI.panel,
    border: `1px solid ${UI.stroke}`,
  },

  cardStrong: {
    width: "100%",
    boxSizing: "border-box" as const,
    borderRadius: 20,
    background: UI.panelStrong,
    border: `1px solid ${UI.stroke}`,
    backdropFilter: "blur(12px)",
  },
} as const;

/** Botones base unificados (solo style objects) */
export function btnNeutral() {
  return {
    border: `1px solid ${UI.stroke}`,
    background: "rgba(255,255,255,0.04)",
    color: UI.muted,
  } as const;
}

export function btnDanger() {
  return {
    border: "1px solid rgba(244,63,94,0.40)",
    background: "rgba(244,63,94,0.12)",
    color: UI.text,
  } as const;
}

export function btnPrimary(accent: string) {
  return {
    border: `1px solid ${withAlpha(accent, "66")}`,
    background: `linear-gradient(180deg, ${withAlpha(accent, "38")}, ${withAlpha(accent, "1F")})`,
    color: UI.text,
  } as const;
}
export const APP_SIDE_PADDING = 16;

/** =========================================
 * Layout contract (única fuente de verdad)
 * - wrapMax: ancho canónico (lobby + juegos)
 * - gutter: padding lateral estándar
 * - helpers: estilos reutilizables (sin hardcodes)
 * ========================================= */

export const LAYOUT = {
  wrapMax: layout.wrap.maxWidth, // 620 (canon actual)
  gutter: APP_SIDE_PADDING,      // 16 (canon actual)
  radius: {
    host: 22,
  },
} as const;

/**
 * Helper: width del contenedor centrado con gutters
 * width: min(wrapMax, 100% - 2*gutter)
 */
export function centeredWidth() {
  return `min(${LAYOUT.wrapMax}px, calc(100% - ${LAYOUT.gutter * 2}px))` as const;
}

/** Helper: estilo base para “wrap” centrado */
export function centeredWrapStyle(extra?: CSSProperties) {
  return {
    width: centeredWidth(),
    margin: `${LAYOUT.gutter}px auto`,
    boxSizing: "border-box" as const,
    ...extra,
  } as const;
}

/**
 * Helper: estilo para bandas absolutas (HUD) dentro del frame.
 * Evita repetir left/right/maxWidth/margin.
 */
export function hudBandStyle(extra?: CSSProperties) {
  return {
    position: "absolute" as const,
    left: LAYOUT.gutter,
    right: LAYOUT.gutter,
    maxWidth: LAYOUT.wrapMax,
    margin: "0 auto",
    boxSizing: "border-box" as const,
    ...extra,
  } as const;
}

/**
 * Helper: frame fullscreen (pantalla completa).
 * Útil para lobby/juego.
 */
export function fullscreenFrameStyle(extra?: CSSProperties) {
  return {
    position: "fixed" as const,
    inset: 0,
    overflow: "hidden",
    boxSizing: "border-box" as const,
    ...extra,
  } as const;
}

/**
 * Helper: host del juego (Phaser mount + overlay encima)
 * Mantiene la geometría canónica y el padding externo.
 */
export function gameHostStyle(
  extra?: CSSProperties,
  opts?: { fullBleed?: boolean }
) {
  const gutter = LAYOUT.gutter;
  const wrapMax = LAYOUT.wrapMax;
  const fullBleed = !!opts?.fullBleed;

  return {
    width: fullBleed ? "100%" : `min(${wrapMax}px, calc(100% - ${gutter * 2}px))`,
    height: fullBleed ? "100%" : `calc(100% - ${gutter * 2}px)`,
    margin: fullBleed ? 0 : `${gutter}px auto`,
    maxWidth: fullBleed ? "none" : `calc(${wrapMax}px - ${gutter * 2}px)`,
    position: "relative" as const,
    borderRadius: fullBleed ? 0 : LAYOUT.radius.host,
    overflow: "hidden",
    boxSizing: "border-box" as const,
    ...extra,
  } as const;
}