import * as THREE from 'three';

export type LoadType = 'bulb' | 'heater' | 'resistor';
export type FlowMode = 'conventional' | 'electron';
export type StudioTheme = 'light' | 'dark';

export interface CircuitMetrics {
  /** Active supply voltage across circuit (V) */
  voltage: number;
  /** Effective voltage dropped across the load (0 when switch is open) */
  loadVoltage: number;
  /** Load resistance (Ohms) */
  resistance: number;
  /** Series current everywhere in the loop (Amps) */
  current: number;
  /** Thermal/luminous power dissipated in the load (Watts) */
  power: number;
  /** Whether the circuit is closed and energized */
  isEnergized: boolean;
  /** High-current / high-power overload warning state */
  isOverload: boolean;
  /** 0..1 normalized overload severity for pulsing / gauge jitter */
  overloadLevel: number;
}

export interface PresetConfig {
  id: 'dim' | 'nominal' | 'heater' | 'overload';
  label: string;
  voltage: number;
  resistance: number;
  recommendedLoad?: LoadType;
  badge: string;
  intuition: string;
}

export const PRESETS: PresetConfig[] = [
  {
    id: 'dim',
    label: 'Dim Glow',
    voltage: 6,
    resistance: 24,
    badge: '6 V · 24 Ω',
    intuition:
      'Low voltage (6 V) pushing against high resistance (24 Ω) yields a gentle 0.25 A trickle and just 1.5 W.',
  },
  {
    id: 'nominal',
    label: 'Nominal Lamp',
    voltage: 12,
    resistance: 12,
    badge: '12 V · 12 Ω',
    intuition:
      'Balanced 12 V across 12 Ω produces a clean 1.00 A steady current and 12.0 W of warm steady output.',
  },
  {
    id: 'heater',
    label: 'Hot Heater',
    voltage: 20,
    resistance: 8,
    badge: '20 V · 8 Ω',
    intuition:
      'Raising pressure to 20 V across lower resistance (8 Ω) drives 2.50 A and 50.0 W of intense thermal power.',
  },
  {
    id: 'overload',
    label: 'Overload',
    voltage: 24,
    resistance: 2,
    badge: '24 V · 2 Ω',
    intuition:
      'Overload! Full 24 V across just 2 Ω surges current to 12.0 A and spikes dissipation to 288 W (V²/R).',
  },
];

export const VOLTAGE_MIN = 0;
export const VOLTAGE_MAX = 24;
export const RESISTANCE_MIN = 1;
export const RESISTANCE_MAX = 50;

export const OVERLOAD_CURRENT_A = 6.0;
export const OVERLOAD_POWER_W = 100.0;

export function computeCircuitMetrics(
  voltage: number,
  resistance: number,
  switchOn: boolean
): CircuitMetrics {
  const safeR = Math.max(0.5, resistance);
  const loadVoltage = switchOn ? voltage : 0;
  const current = loadVoltage / safeR;
  const power = loadVoltage * current;
  const isEnergized = switchOn && voltage > 0;
  const isOverload = isEnergized && (current >= OVERLOAD_CURRENT_A || power >= OVERLOAD_POWER_W);

  const currentSeverity = Math.max(0, (current - OVERLOAD_CURRENT_A) / 6);
  const powerSeverity = Math.max(0, (power - OVERLOAD_POWER_W) / 180);
  const overloadLevel = isOverload ? Math.min(1, Math.max(0.35, Math.max(currentSeverity, powerSeverity))) : 0;

  return {
    voltage,
    loadVoltage,
    resistance: safeR,
    current,
    power,
    isEnergized,
    isOverload,
    overloadLevel,
  };
}

/**
 * Non-linear instrument scale mapping so low currents (0.25 A) and high currents (12 A)
 * are both clearly legible on the physical analog Ammeter dial.
 */
export function ammeterValueToNorm(amps: number): number {
  if (amps <= 0) return 0;
  const raw = Math.pow(amps / 12, 0.46);
  return Math.min(1.06, raw);
}

/**
 * Non-linear instrument scale mapping for the physical analog Wattmeter dial (0 to 300+ W).
 */
export function wattmeterValueToNorm(watts: number): number {
  if (watts <= 0) return 0;
  const raw = Math.pow(watts / 300, 0.39);
  return Math.min(1.06, raw);
}

/**
 * Convert a normalized 0..1 dial value to needle rotation angle in radians.
 * Sweep is -130 deg (left) to +130 deg (right) around dial Z axis (negative Z rotates clockwise).
 */
export const GAUGE_START_DEG = 130;
export const GAUGE_END_DEG = -130;

export function normToGaugeAngleRad(norm: number): number {
  const clamped = Math.max(-0.02, Math.min(1.07, norm));
  const deg = GAUGE_START_DEG + (GAUGE_END_DEG - GAUGE_START_DEG) * clamped;
  return (deg * Math.PI) / 180;
}

/**
 * Maps dissipated power (W) to a physically inspired incandescent blackbody glow
 * for the Filament Bulb: cold tungsten -> cherry red -> amber -> warm white-yellow.
 */
export function getFilamentThermalStyle(power: number): {
  color: THREE.Color;
  emissive: THREE.Color;
  emissiveIntensity: number;
  lightIntensity: number;
  lightColor: THREE.Color;
  heatNorm: number;
} {
  // Smooth log-ish perceptual brightness curve across 0..288W
  const heatNorm = power <= 0.01 ? 0 : Math.min(1, Math.pow(power / 160, 0.42));

  const coldMetal = new THREE.Color('#6f747d');
  const dullRed = new THREE.Color('#c82814');
  const warmAmber = new THREE.Color('#ff7a18');
  const brightGold = new THREE.Color('#ffd36b');
  const whiteHot = new THREE.Color('#fff7df');

  const emissive = new THREE.Color('#000000');
  const color = coldMetal.clone();

  if (heatNorm > 0) {
    if (heatNorm < 0.28) {
      const t = heatNorm / 0.28;
      emissive.lerpColors(new THREE.Color('#280602'), dullRed, t);
      color.lerpColors(coldMetal, dullRed, t * 0.7);
    } else if (heatNorm < 0.56) {
      const t = (heatNorm - 0.28) / 0.28;
      emissive.lerpColors(dullRed, warmAmber, t);
      color.lerpColors(dullRed, warmAmber, t);
    } else if (heatNorm < 0.84) {
      const t = (heatNorm - 0.56) / 0.28;
      emissive.lerpColors(warmAmber, brightGold, t);
      color.lerpColors(warmAmber, brightGold, t);
    } else {
      const t = (heatNorm - 0.84) / 0.16;
      emissive.lerpColors(brightGold, whiteHot, t);
      color.lerpColors(brightGold, whiteHot, t);
    }
  }

  // Push > 1.1 intensity at nominal+ power so selective Bloom catches the hot filament cleanly
  const emissiveIntensity = heatNorm <= 0 ? 0 : 0.45 + Math.pow(heatNorm, 1.35) * 4.4;
  const lightIntensity = heatNorm <= 0 ? 0 : Math.pow(heatNorm, 1.15) * 9.5;
  const lightColor = emissive.clone().lerp(new THREE.Color('#ffd9a0'), 0.25);

  return { color, emissive, emissiveIntensity, lightIntensity, lightColor, heatNorm };
}

/**
 * Maps dissipated power (W) to Nichrome heating coil glow:
 * brushed steel -> dull crimson -> bright orange-hot -> searing orange-yellow.
 */
export function getHeaterThermalStyle(power: number): {
  color: THREE.Color;
  emissive: THREE.Color;
  emissiveIntensity: number;
  lightIntensity: number;
  heatNorm: number;
} {
  const heatNorm = power <= 0.01 ? 0 : Math.min(1, Math.pow(power / 180, 0.46));

  const brushedSteel = new THREE.Color('#8a919b');
  const dullRed = new THREE.Color('#a61c0c');
  const brightOrange = new THREE.Color('#ff5514');
  const hotYellowOrange = new THREE.Color('#ffae42');

  const emissive = new THREE.Color('#000000');
  const color = brushedSteel.clone();

  if (heatNorm > 0) {
    if (heatNorm < 0.35) {
      const t = heatNorm / 0.35;
      emissive.lerpColors(new THREE.Color('#1f0402'), dullRed, t);
      color.lerpColors(brushedSteel, dullRed, t * 0.65);
    } else if (heatNorm < 0.78) {
      const t = (heatNorm - 0.35) / 0.43;
      emissive.lerpColors(dullRed, brightOrange, t);
      color.lerpColors(dullRed, brightOrange, t);
    } else {
      const t = (heatNorm - 0.78) / 0.22;
      emissive.lerpColors(brightOrange, hotYellowOrange, t);
      color.lerpColors(brightOrange, hotYellowOrange, t);
    }
  }

  const emissiveIntensity = heatNorm <= 0 ? 0 : 0.35 + Math.pow(heatNorm, 1.45) * 3.8;
  const lightIntensity = heatNorm <= 0 ? 0 : Math.pow(heatNorm, 1.2) * 6.5;

  return { color, emissive, emissiveIntensity, lightIntensity, heatNorm };
}

/**
 * Generates standard IEC resistor color bands for a resistance in Ohms (1..50).
 */
const BAND_COLORS = [
  '#1c1c1e', // 0 black
  '#7c4322', // 1 brown
  '#d32f2f', // 2 red
  '#ef6c00', // 3 orange
  '#f9c72c', // 4 yellow
  '#2e7d32', // 5 green
  '#1976d2', // 6 blue
  '#7b1fa2', // 7 violet
  '#757575', // 8 grey
  '#f2f2f0', // 9 white
];

export function getResistorBandColors(resistance: number): [string, string, string, string] {
  const rounded = Math.max(1, Math.min(99, Math.round(resistance)));
  if (rounded < 10) {
    // e.g. 8.0 Ohm -> 8, 0, x0.1 (gold)
    return [BAND_COLORS[rounded], BAND_COLORS[0], '#d4a644', '#c9a34e'];
  }
  const tens = Math.floor(rounded / 10);
  const ones = rounded % 10;
  return [BAND_COLORS[tens], BAND_COLORS[ones], BAND_COLORS[0], '#c9a34e'];
}

export function describeVoltageChange(
  prevV: number,
  nextV: number,
  resistance: number,
  switchOn: boolean
): string {
  if (!switchOn) {
    return `Supply dialed to ${nextV.toFixed(1)} V, but switch is OFF — open loop holds I = 0 A and P = 0 W.`;
  }
  if (nextV === 0) {
    return `Voltage dropped to 0 V — with no potential difference across ${resistance.toFixed(1)} Ω, charge flow stops (I = 0 A).`;
  }
  if (prevV > 0) {
    const ratio = nextV / prevV;
    if (Math.abs(ratio - 2) < 0.08) {
      return `Doubling V (${prevV.toFixed(1)} → ${nextV.toFixed(1)} V) at ${resistance.toFixed(1)} Ω doubles current I and quadruples power P (P ∝ V²).`;
    }
    if (Math.abs(ratio - 0.5) < 0.06) {
      return `Halving V (${prevV.toFixed(1)} → ${nextV.toFixed(1)} V) at ${resistance.toFixed(1)} Ω halves current I and cuts power P to a quarter.`;
    }
  }
  const nextI = nextV / resistance;
  const nextP = nextV * nextI;
  if (nextV > prevV) {
    return `Raising V to ${nextV.toFixed(1)} V pushes harder across ${resistance.toFixed(1)} Ω — current climbs to ${nextI.toFixed(2)} A and power surges to ${nextP.toFixed(1)} W (P = V²/R).`;
  }
  return `Lowering V to ${nextV.toFixed(1)} V eases electrical pressure — current drops to ${nextI.toFixed(2)} A and power falls faster to ${nextP.toFixed(1)} W.`;
}

export function describeResistanceChange(
  prevR: number,
  nextR: number,
  voltage: number,
  switchOn: boolean
): string {
  if (!switchOn || voltage === 0) {
    return `Load resistance set to ${nextR.toFixed(1)} Ω — close the switch with V > 0 to see how it throttles current.`;
  }
  const ratio = nextR / prevR;
  if (Math.abs(ratio - 0.5) < 0.06) {
    return `Halving R (${prevR.toFixed(1)} → ${nextR.toFixed(1)} Ω) at constant ${voltage.toFixed(1)} V doubles current I and doubles power P.`;
  }
  if (Math.abs(ratio - 2) < 0.08) {
    return `Doubling R (${prevR.toFixed(1)} → ${nextR.toFixed(1)} Ω) at constant ${voltage.toFixed(1)} V cuts both current I and power P in half.`;
  }
  const nextI = voltage / nextR;
  const nextP = voltage * nextI;
  if (nextR > prevR) {
    return `Increasing R to ${nextR.toFixed(1)} Ω constricts the path — at constant ${voltage.toFixed(1)} V, current falls to ${nextI.toFixed(2)} A and power drops to ${nextP.toFixed(1)} W.`;
  }
  return `Lowering R to ${nextR.toFixed(1)} Ω opens the path — current rises to ${nextI.toFixed(2)} A and power climbs to ${nextP.toFixed(1)} W.`;
}
