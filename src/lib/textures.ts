import * as THREE from 'three';
import { GAUGE_END_DEG, GAUGE_START_DEG, type StudioTheme } from './physics';

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif';
const FONT_MONO = '"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace';

function configureTexture(canvas: HTMLCanvasElement, anisotropy = 8): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural workbench baseplate surface texture with Dieter Rams matte finish,
 * fine engineering grid, and crisp silkscreen station labels.
 */
export function createBenchGridTexture(theme: StudioTheme): THREE.CanvasTexture {
  const w = 2048;
  const h = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const isDark = theme === 'dark';
  ctx.fillStyle = isDark ? '#1a202b' : '#ebe9e3';
  ctx.fillRect(0, 0, w, h);

  // Subtle surface grain / matte sheen variation
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 80, w * 0.5, h * 0.5, w * 0.65);
  if (isDark) {
    grad.addColorStop(0, 'rgba(255,255,255,0.03)');
    grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  } else {
    grad.addColorStop(0, 'rgba(255,255,255,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0.05)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Engineering grid
  const minor = 32;
  const major = 160;
  ctx.lineWidth = 1;
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(55, 65, 81, 0.075)';
  ctx.beginPath();
  for (let x = minor; x < w; x += minor) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = minor; y < h; y += minor) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(55, 65, 81, 0.14)';
  ctx.beginPath();
  for (let x = major; x < w; x += major) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = major; y < h; y += major) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Registration crosses at major intersections
  ctx.strokeStyle = isDark ? 'rgba(203, 213, 225, 0.25)' : 'rgba(30, 41, 59, 0.22)';
  ctx.lineWidth = 1.5;
  for (let x = major; x < w; x += major) {
    for (let y = major; y < h; y += major) {
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x + 6, y);
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x, y + 6);
      ctx.stroke();
    }
  }

  // Border hairline
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(30, 41, 59, 0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, w - 84, h - 84);

  // Silkscreen markings
  const ink = isDark ? 'rgba(226, 232, 240, 0.65)' : 'rgba(30, 35, 42, 0.62)';
  const warmAccent = isDark ? '#f59e0b' : '#c84b18';
  const coolAccent = isDark ? '#38bdf8' : '#2563eb';

  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.letterSpacing = '3px';
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.fillText('DC CIRCUIT BENCH  ·  SERIES LOOP APPARATUS', 76, 92);

  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText('I = V / R   ·   P = V · I', w - 76, 92);

  // Rail potential annotations along top & bottom edges of loop
  ctx.font = `700 20px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = warmAccent;
  ctx.fillText('HIGH POTENTIAL RAIL (+V)  ·  SUPPLY', w * 0.54, 178);

  ctx.fillStyle = coolAccent;
  ctx.fillText('LOW POTENTIAL RETURN (0 V)  ·  SAME CURRENT I', w * 0.54, h - 135);

  // Station footer tags
  ctx.font = `700 19px ${FONT_SANS}`;
  ctx.fillStyle = ink;
  ctx.fillText('01  DC POWER SUPPLY', w * 0.21, h - 68);
  ctx.fillText('02  INSTRUMENT CLUSTER', w * 0.52, h - 68);
  ctx.fillText('03  LOAD STATION (ΔV)', w * 0.81, h - 68);

  return configureTexture(canvas, 8);
}

/**
 * Braun / Dieter Rams rotary voltage scale plate (0..24 V).
 */
export function createVoltageDialTexture(theme: StudioTheme): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const isDark = theme === 'dark';

  ctx.clearRect(0, 0, size, size);

  // Subtle circular plate background
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? '#1e2430' : '#f4f2ec';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
  ctx.stroke();

  // Ticks from -135 deg to +135 deg (clockwise from bottom-left to bottom-right)
  const startAngle = (135 * Math.PI) / 180; // canvas: 0 is right, +90 is down -> 135 is bottom-left
  const sweep = (270 * Math.PI) / 180;

  for (let v = 0; v <= 24; v += 1) {
    const t = v / 24;
    const angle = startAngle + t * sweep;
    const isMajor = v % 4 === 0;
    const isHalf = v % 2 === 0;
    const rOuter = 216;
    const rInner = isMajor ? 182 : isHalf ? 194 : 202;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.strokeStyle =
      v >= 20
        ? '#ef4444'
        : isDark
          ? isMajor
            ? '#e2e8f0'
            : 'rgba(148,163,184,0.65)'
          : isMajor
            ? '#1f2937'
            : 'rgba(55,65,81,0.55)';
    ctx.stroke();

    if (isMajor) {
      const rLabel = 152;
      const lx = cx + Math.cos(angle) * rLabel;
      const ly = cy + Math.sin(angle) * rLabel;
      ctx.font = `700 26px ${FONT_MONO}`;
      ctx.fillStyle = v >= 20 ? '#ef4444' : isDark ? '#e2e8f0' : '#1f2937';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(v), lx, ly);
    }
  }

  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillStyle = isDark ? '#94a3b8' : '#4b5563';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VOLTAGE (V)', cx, cy + 168);

  return configureTexture(canvas, 8);
}

export interface GaugeFaceOptions {
  title: string;
  symbol: string;
  unit: string;
  ticks: { value: number; label?: string; major?: boolean }[];
  overloadStartValue: number;
  valueToNorm: (v: number) => number;
  accentColor: string;
  theme: StudioTheme;
}

/**
 * Generates a razor-sharp circular analog meter dial face whose ticks match
 * `valueToNorm` exactly so the 3D needle points to the true numeric reading.
 */
export function createGaugeDialTexture(opts: GaugeFaceOptions): THREE.CanvasTexture {
  const size = 640;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const isDark = opts.theme === 'dark';

  // Dial face disc
  ctx.beginPath();
  ctx.arc(cx, cy, 314, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? '#151a24' : '#faf9f5';
  ctx.fill();

  // Subtle recessed inner ring
  ctx.beginPath();
  ctx.arc(cx, cy, 296, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  ctx.stroke();

  // Map 3D gauge rotation (where 0 rad = up, +130 deg = left, -130 deg = right)
  // into 2D canvas angle (where -PI/2 = up, +clockwise)
  const normToCanvasAngle = (norm: number): number => {
    const degFromUpClockwise = -GAUGE_START_DEG + (GAUGE_START_DEG - GAUGE_END_DEG) * norm;
    return -Math.PI / 2 + (degFromUpClockwise * Math.PI) / 180;
  };

  // Colored operating arc
  const startA = normToCanvasAngle(0);
  const overloadNorm = opts.valueToNorm(opts.overloadStartValue);
  const overloadA = normToCanvasAngle(overloadNorm);
  const endA = normToCanvasAngle(1.0);

  // Normal arc track
  ctx.beginPath();
  ctx.arc(cx, cy, 248, startA, overloadA, false);
  ctx.lineWidth = 14;
  ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(30,41,59,0.12)';
  ctx.stroke();

  // Overload red zone arc
  ctx.beginPath();
  ctx.arc(cx, cy, 248, overloadA, endA, false);
  ctx.lineWidth = 16;
  ctx.strokeStyle = isDark ? 'rgba(239, 68, 68, 0.85)' : 'rgba(220, 38, 38, 0.82)';
  ctx.stroke();

  // Ticks and labels
  for (const tick of opts.ticks) {
    const norm = opts.valueToNorm(tick.value);
    const angle = normToCanvasAngle(norm);
    const isOver = tick.value >= opts.overloadStartValue;
    const isMajor = tick.major ?? Boolean(tick.label);

    const rOuter = 266;
    const rInner = isMajor ? 222 : 238;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.strokeStyle = isOver
      ? '#ef4444'
      : isDark
        ? isMajor
          ? '#e2e8f0'
          : '#64748b'
        : isMajor
          ? '#111827'
          : '#6b7280';
    ctx.stroke();

    if (tick.label) {
      const rText = 180;
      const tx = cx + Math.cos(angle) * rText;
      const ty = cy + Math.sin(angle) * rText;
      ctx.font = `800 34px ${FONT_MONO}`;
      ctx.fillStyle = isOver ? '#ef4444' : isDark ? '#f8fafc' : '#111827';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tick.label, tx, ty);
    }
  }

  // Instrument title & large symbol
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `800 54px ${FONT_SANS}`;
  ctx.fillStyle = opts.accentColor;
  ctx.fillText(opts.symbol, cx, cy - 68);

  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillStyle = isDark ? '#94a3b8' : '#4b5563';
  ctx.fillText(opts.title.toUpperCase(), cx, cy + 128);

  ctx.font = `600 22px ${FONT_MONO}`;
  ctx.fillStyle = isDark ? '#cbd5e1' : '#374151';
  ctx.fillText(opts.unit, cx, cy + 166);

  // Subtle "MAX" warning tag inside red zone
  ctx.font = `700 17px ${FONT_SANS}`;
  ctx.fillStyle = '#ef4444';
  ctx.fillText('OVERLOAD', cx + 82, cy + 92);

  return configureTexture(canvas, 8);
}

/**
 * Live digital LCD readout strip for the Power Supply faceplate.
 */
export function drawPsuReadoutCanvas(
  canvas: HTMLCanvasElement,
  voltage: number,
  switchOn: boolean,
  isOverload: boolean
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0d131b';
  ctx.fillRect(0, 0, w, h);

  // Subtle recessed scanline border
  ctx.strokeStyle = isOverload ? 'rgba(239,68,68,0.6)' : 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Status badge top-left
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = !switchOn ? '#64748b' : isOverload ? '#f87171' : '#34d399';
  ctx.fillText(!switchOn ? 'OUT · OPEN' : isOverload ? 'OUT · OVERLOAD' : 'OUT · LIVE', 24, 34);

  // Large voltage readout
  ctx.font = `700 72px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = !switchOn ? '#475569' : isOverload ? '#fca5a5' : '#fbbf24';
  ctx.fillText(`${voltage.toFixed(1)} V`, w - 24, h * 0.65);
}

/**
 * Silkscreen nameplate for PSU / Load Station / Switch bezel.
 */
export function createNameplateTexture(
  title: string,
  subtitle: string,
  theme: StudioTheme
): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const isDark = theme === 'dark';

  ctx.fillStyle = isDark ? '#202632' : '#e5e2db';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = isDark ? '#f1f5f9' : '#18181b';
  ctx.font = `700 34px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 26, 48);

  ctx.fillStyle = isDark ? '#94a3b8' : '#52525b';
  ctx.font = `600 22px ${FONT_MONO}`;
  ctx.fillText(subtitle, 26, 92);

  return configureTexture(canvas, 4);
}
