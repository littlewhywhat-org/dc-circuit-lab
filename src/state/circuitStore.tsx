import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  computeCircuitMetrics,
  describeResistanceChange,
  describeVoltageChange,
  PRESETS,
  type CircuitMetrics,
  type FlowMode,
  type LoadType,
  type PresetConfig,
  type StudioTheme,
} from '../lib/physics';

export interface CircuitContextValue {
  voltage: number;
  resistance: number;
  switchOn: boolean;
  paused: boolean;
  flowMode: FlowMode;
  loadType: LoadType;
  theme: StudioTheme;
  activePreset: PresetConfig['id'] | null;
  intuitionText: string;
  cameraResetTick: number;
  metrics: CircuitMetrics;
  setVoltage: (v: number) => void;
  setResistance: (r: number) => void;
  toggleSwitch: () => void;
  setSwitchOn: (on: boolean) => void;
  togglePaused: () => void;
  setFlowMode: (mode: FlowMode) => void;
  setLoadType: (load: LoadType) => void;
  toggleTheme: () => void;
  applyPreset: (preset: PresetConfig) => void;
  resetCamera: () => void;
}

const CircuitContext = createContext<CircuitContextValue | null>(null);

export function CircuitProvider({ children }: { children: ReactNode }) {
  const [voltage, setVoltageRaw] = useState<number>(12);
  const [resistance, setResistanceRaw] = useState<number>(12);
  const [switchOn, setSwitchOnRaw] = useState<boolean>(true);
  const [paused, setPaused] = useState<boolean>(false);
  const [flowMode, setFlowModeRaw] = useState<FlowMode>('conventional');
  const [loadType, setLoadTypeRaw] = useState<LoadType>('bulb');
  const [theme, setTheme] = useState<StudioTheme>('dark');
  const [activePreset, setActivePreset] = useState<PresetConfig['id'] | null>('nominal');
  const [cameraResetTick, setCameraResetTick] = useState<number>(0);
  const [intuitionText, setIntuitionText] = useState<string>(
    'Balanced 12 V across 12 Ω drives 1.00 A everywhere in the loop — voltage drops across the load, releasing 12.0 W.'
  );

  const setVoltage = useCallback(
    (nextV: number) => {
      const clamped = Math.round(Math.max(0, Math.min(24, nextV)) * 2) / 2;
      setVoltageRaw((prev) => {
        if (prev !== clamped) {
          setIntuitionText(describeVoltageChange(prev, clamped, resistance, switchOn));
          setActivePreset(null);
        }
        return clamped;
      });
    },
    [resistance, switchOn]
  );

  const setResistance = useCallback(
    (nextR: number) => {
      const clamped = Math.round(Math.max(1, Math.min(50, nextR)) * 2) / 2;
      setResistanceRaw((prev) => {
        if (prev !== clamped) {
          setIntuitionText(describeResistanceChange(prev, clamped, voltage, switchOn));
          setActivePreset(null);
        }
        return clamped;
      });
    },
    [voltage, switchOn]
  );

  const setSwitchOn = useCallback(
    (nextOn: boolean) => {
      setSwitchOnRaw(nextOn);
      if (!nextOn) {
        setIntuitionText(
          `Switch opened — ${voltage.toFixed(1)} V potential remains at the supply, but with an open loop I = 0 A and P = 0 W.`
        );
      } else {
        const i = voltage / resistance;
        const p = voltage * i;
        setIntuitionText(
          `Switch closed — ${voltage.toFixed(1)} V across ${resistance.toFixed(1)} Ω re-establishes ${i.toFixed(2)} A and ${p.toFixed(1)} W.`
        );
      }
    },
    [voltage, resistance]
  );

  const toggleSwitch = useCallback(() => {
    setSwitchOn(!switchOn);
  }, [setSwitchOn, switchOn]);

  const togglePaused = useCallback(() => {
    setPaused((p) => !p);
  }, []);

  const setFlowMode = useCallback((mode: FlowMode) => {
    setFlowModeRaw(mode);
    if (mode === 'electron') {
      setIntuitionText(
        'Electron Flow (− → +): negatively charged electrons drift from negative to positive; I and P magnitudes stay identical.'
      );
    } else {
      setIntuitionText(
        'Conventional Current (+ → −): engineering convention tracks positive charge flow from high potential (+V) to return (0 V).'
      );
    }
  }, []);

  const setLoadType = useCallback((load: LoadType) => {
    setLoadTypeRaw(load);
    if (load === 'bulb') {
      setIntuitionText(
        'Filament Bulb: higher R tightens the tungsten coil; higher P = V·I shifts blackbody emission from dull red to incandescent white.'
      );
    } else if (load === 'heater') {
      setIntuitionText(
        'Heating Coil: higher R packs more resistive turns onto the ceramic core; dissipated P radiates as orange-hot glow and rising thermal plume.'
      );
    } else {
      setIntuitionText(
        'Cutaway Resistor: higher R narrows the internal constriction baffles — charges squeeze and jostle through, shedding energy as heat P.'
      );
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const applyPreset = useCallback((preset: PresetConfig) => {
    setVoltageRaw(preset.voltage);
    setResistanceRaw(preset.resistance);
    setSwitchOnRaw(true);
    setActivePreset(preset.id);
    setIntuitionText(preset.intuition);
    if (preset.id === 'heater') {
      setLoadTypeRaw('heater');
    } else if (preset.id === 'dim' || preset.id === 'nominal') {
      setLoadTypeRaw('bulb');
    }
  }, []);

  const resetCamera = useCallback(() => {
    setCameraResetTick((n) => n + 1);
  }, []);

  const metrics = useMemo(
    () => computeCircuitMetrics(voltage, resistance, switchOn),
    [voltage, resistance, switchOn]
  );

  const value = useMemo<CircuitContextValue>(
    () => ({
      voltage,
      resistance,
      switchOn,
      paused,
      flowMode,
      loadType,
      theme,
      activePreset,
      intuitionText,
      cameraResetTick,
      metrics,
      setVoltage,
      setResistance,
      toggleSwitch,
      setSwitchOn,
      togglePaused,
      setFlowMode,
      setLoadType,
      toggleTheme,
      applyPreset,
      resetCamera,
    }),
    [
      voltage,
      resistance,
      switchOn,
      paused,
      flowMode,
      loadType,
      theme,
      activePreset,
      intuitionText,
      cameraResetTick,
      metrics,
      setVoltage,
      setResistance,
      toggleSwitch,
      setSwitchOn,
      togglePaused,
      setFlowMode,
      setLoadType,
      toggleTheme,
      applyPreset,
      resetCamera,
    ]
  );

  // Keep PRESETS referenced for tree-shaking clarity
  void PRESETS;

  return <CircuitContext.Provider value={value}>{children}</CircuitContext.Provider>;
}

export function useCircuit(): CircuitContextValue {
  const ctx = useContext(CircuitContext);
  if (!ctx) {
    throw new Error('useCircuit must be used inside CircuitProvider');
  }
  return ctx;
}
