import { HudOverlay } from './components/HudOverlay';
import { CircuitScene } from './scene/CircuitScene';
import { CircuitProvider } from './state/circuitStore';

export function App() {
  return (
    <CircuitProvider>
      <main className="app-viewport">
        <CircuitScene />
        <HudOverlay />
      </main>
    </CircuitProvider>
  );
}

export default App;
