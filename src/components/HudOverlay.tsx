import { useState } from 'react';
import {
  PRESETS,
  RESISTANCE_MAX,
  RESISTANCE_MIN,
  VOLTAGE_MAX,
  VOLTAGE_MIN,
  type LoadType,
} from '../lib/physics';
import { useCircuit } from '../state/circuitStore';

const LOAD_OPTIONS: { id: LoadType; label: string }[] = [
  { id: 'bulb', label: 'Filament Bulb' },
  { id: 'heater', label: 'Heating Coil' },
  { id: 'resistor', label: 'Cutaway Resistor' },
];

export function HudOverlay() {
  const {
    voltage,
    resistance,
    switchOn,
    paused,
    flowMode,
    loadType,
    theme,
    activePreset,
    intuitionText,
    metrics,
    setVoltage,
    setResistance,
    toggleSwitch,
    togglePaused,
    setFlowMode,
    setLoadType,
    toggleTheme,
    applyPreset,
    resetCamera,
  } = useCircuit();

  const [panelOpen, setPanelOpen] = useState(true);

  const fmtV = metrics.loadVoltage.toFixed(1);
  const fmtSetV = voltage.toFixed(1);
  const fmtR = resistance.toFixed(1);
  const fmtI = metrics.current.toFixed(2);
  const fmtP = metrics.power >= 100 ? metrics.power.toFixed(0) : metrics.power.toFixed(1);

  return (
    <div className="hud-root" data-theme={theme}>
      {/* Top-Left Minimal Studio Brand & Live Status Pill */}
      <header className="hud-topbar">
        <div className="glass-pill brand-pill">
          <span
            className={`status-dot ${
              metrics.isOverload ? 'overload' : switchOn ? 'live' : 'off'
            }`}
          />
          <div className="brand-copy">
            <h1 className="brand-title">DC Circuit Lab</h1>
            <span className="brand-sub">
              {metrics.isOverload
                ? 'OVERLOAD · HIGH THERMAL DISSIPATION'
                : switchOn
                  ? 'CLOSED LOOP · CLICK 3D SWITCH OR ORBIT'
                  : 'OPEN CIRCUIT · SWITCH OFF'}
            </span>
          </div>
        </div>

        <div className="quick-actions">
          <button
            type="button"
            className="glass-btn"
            onClick={toggleTheme}
            title="Toggle Studio Light / Dark Lab"
          >
            {theme === 'dark' ? 'Studio Light' : 'Dark Lab'}
          </button>
          <button
            type="button"
            className="glass-btn"
            onClick={resetCamera}
            title="Reset 3D Camera"
          >
            Reset View
          </button>
          <button
            type="button"
            className="glass-btn accent-toggle"
            onClick={() => setPanelOpen((o) => !o)}
            aria-expanded={panelOpen}
          >
            {panelOpen ? 'Hide Panel' : 'Controls'}
          </button>
        </div>
      </header>

      {/* Collapsible Right Control Panel */}
      {panelOpen && (
        <aside className="glass-panel control-panel" aria-label="Circuit Controls">
          {metrics.isOverload && (
            <div className="overload-banner" role="status">
              <span className="overload-pulse" />
              <span>
                <strong>OVERLOAD</strong> — {fmtI} A / {fmtP} W exceeds safe rating
              </span>
            </div>
          )}

          {/* Voltage & Resistance Sliders */}
          <section className="panel-section">
            <div className="slider-row">
              <div className="slider-head">
                <label htmlFor="voltage-slider" className="field-label">
                  Voltage <span className="sym sym-v">V</span>
                </label>
                <span className="field-value mono">{fmtSetV} V</span>
              </div>
              <input
                id="voltage-slider"
                type="range"
                className="range-input range-v"
                min={VOLTAGE_MIN}
                max={VOLTAGE_MAX}
                step={0.5}
                value={voltage}
                onChange={(e) => setVoltage(parseFloat(e.target.value))}
              />
              <div className="range-ticks mono">
                <span>0 V</span>
                <span>12 V</span>
                <span>24 V</span>
              </div>
            </div>

            <div className="slider-row">
              <div className="slider-head">
                <label htmlFor="resistance-slider" className="field-label">
                  Resistance <span className="sym sym-r">R</span>
                </label>
                <span className="field-value mono">{fmtR} Ω</span>
              </div>
              <input
                id="resistance-slider"
                type="range"
                className="range-input range-r"
                min={RESISTANCE_MIN}
                max={RESISTANCE_MAX}
                step={0.5}
                value={resistance}
                onChange={(e) => setResistance(parseFloat(e.target.value))}
              />
              <div className="range-ticks mono">
                <span>1 Ω</span>
                <span>25 Ω</span>
                <span>50 Ω</span>
              </div>
            </div>
          </section>

          {/* Load Station Selector */}
          <section className="panel-section">
            <div className="section-label">Load Station</div>
            <div className="segmented-3" role="group" aria-label="Load Station">
              {LOAD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`seg-btn ${loadType === opt.id ? 'active' : ''}`}
                  onClick={() => setLoadType(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Circuit Presets */}
          <section className="panel-section">
            <div className="section-label">Presets</div>
            <div className="preset-grid">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`preset-btn ${activePreset === p.id ? 'active' : ''} ${
                    p.id === 'overload' ? 'danger' : ''
                  }`}
                  onClick={() => applyPreset(p)}
                >
                  <span className="preset-name">{p.label}</span>
                  <span className="preset-meta mono">{p.badge}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Bench Controls: Switch, Pause, Charge Flow Mode */}
          <section className="panel-section">
            <div className="section-label">Bench Controls</div>
            <div className="control-grid-2">
              <button
                type="button"
                className={`ctrl-btn ${switchOn ? 'is-on' : 'is-off'}`}
                onClick={toggleSwitch}
              >
                <span className="ctrl-dot" />
                Switch: {switchOn ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className={`ctrl-btn ${paused ? 'is-paused' : ''}`}
                onClick={togglePaused}
              >
                {paused ? 'Resume' : 'Pause'}
              </button>
            </div>

            <div className="segmented-2" role="group" aria-label="Charge Flow Convention">
              <button
                type="button"
                className={`seg-btn ${flowMode === 'conventional' ? 'active' : ''}`}
                onClick={() => setFlowMode('conventional')}
              >
                Conventional (+ → −)
              </button>
              <button
                type="button"
                className={`seg-btn ${flowMode === 'electron' ? 'active' : ''}`}
                onClick={() => setFlowMode('electron')}
              >
                Electron (− → +)
              </button>
            </div>
          </section>
        </aside>
      )}

      {/* Bottom Live Substituted Equations & Dynamic Intuition Dock */}
      <footer className={`glass-panel formula-dock ${panelOpen ? 'with-panel' : ''}`}>
        <div className="metrics-strip">
          <div className="metric-chip">
            <span className="metric-key sym-v">V</span>
            <span className="metric-val mono">{fmtV} V</span>
          </div>
          <div className="metric-chip">
            <span className="metric-key sym-r">R</span>
            <span className="metric-val mono">{fmtR} Ω</span>
          </div>
          <div className="metric-chip">
            <span className="metric-key sym-i">I</span>
            <span className="metric-val mono">{fmtI} A</span>
          </div>
          <div className={`metric-chip ${metrics.isOverload ? 'metric-overload' : ''}`}>
            <span className="metric-key sym-p">P</span>
            <span className="metric-val mono">{fmtP} W</span>
          </div>
        </div>

        <div className="formulas-box mono">
          <div className="formula-line">
            <span className="eq-label">I = V / R</span>
            <span className="eq-sep">=</span>
            <span>
              {fmtV} / {fmtR}
            </span>
            <span className="eq-sep">=</span>
            <strong className="sym-i">{fmtI} A</strong>
            {!switchOn && <span className="open-tag">OPEN</span>}
          </div>
          <div className="formula-line">
            <span className="eq-label">P = V·I</span>
            <span className="eq-sep">=</span>
            <span>
              {fmtV} × {fmtI}
            </span>
            <span className="eq-sep">=</span>
            <strong className="sym-p">{fmtP} W</strong>
            <span className="eq-dim">
              {' '}
              · I²R = ({fmtI})²×{fmtR} · V²/R = {fmtV}²/{fmtR}
            </span>
          </div>
        </div>

        <div className="intuition-line" aria-live="polite">
          <span className="intuition-badge">INTUITION</span>
          <span>{intuitionText}</span>
        </div>
      </footer>
    </div>
  );
}
