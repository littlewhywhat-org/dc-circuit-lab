import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  ammeterValueToNorm,
  normToGaugeAngleRad,
  OVERLOAD_CURRENT_A,
  OVERLOAD_POWER_W,
  wattmeterValueToNorm,
} from '../lib/physics';
import { createGaugeDialTexture } from '../lib/textures';
import { useCircuit } from '../state/circuitStore';

interface SpringNeedleProps {
  targetAngle: number;
  isOverload: boolean;
  overloadLevel: number;
  paused: boolean;
  accentColor: string;
}

function AnalogNeedle({
  targetAngle,
  isOverload,
  overloadLevel,
  paused,
  accentColor,
}: SpringNeedleProps) {
  const pivotRef = useRef<THREE.Group>(null);
  const angleRef = useRef<number>(targetAngle);
  const angularVelRef = useRef<number>(0);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (!paused) {
      // Smoothly damped mechanical spring physics (realistic analog galvanometer needle)
      const stiffness = 78;
      const damping = 12.5;
      const force = (targetAngle - angleRef.current) * stiffness;
      angularVelRef.current += (force - angularVelRef.current * damping) * dt;
      angleRef.current += angularVelRef.current * dt;
    }

    if (pivotRef.current) {
      const jitter =
        isOverload && !paused
          ? Math.sin(state.clock.elapsedTime * 38) * 0.022 * (0.4 + overloadLevel)
          : 0;
      pivotRef.current.rotation.z = angleRef.current + jitter;
    }
  });

  return (
    <group ref={pivotRef} position={[0, 0, 0.025]}>
      {/* Tapered precision pointer pointing straight UP (+Y) when rotation.z === 0 */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.022, 0.44, 0.012]} />
        <meshStandardMaterial
          color={isOverload ? '#ff3b30' : accentColor}
          emissive={isOverload ? '#ff2d20' : accentColor}
          emissiveIntensity={isOverload ? 1.4 : 0.2}
          roughness={0.35}
          toneMapped={false}
        />
      </mesh>
      {/* Counterweight tail */}
      <mesh position={[0, -0.08, 0]}>
        <boxGeometry args={[0.032, 0.14, 0.012]} />
        <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.6} />
      </mesh>
      {/* Machined brass center cap */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.012]}>
        <cylinderGeometry args={[0.058, 0.068, 0.032, 20]} />
        <meshStandardMaterial color="#d4a64a" roughness={0.28} metalness={0.86} />
      </mesh>
    </group>
  );
}

export function AnalogGaugeCluster() {
  const { metrics, paused, theme } = useCircuit();
  const isDark = theme === 'dark';

  const ammeterTex = useMemo(
    () =>
      createGaugeDialTexture({
        title: 'Ammeter',
        symbol: 'I',
        unit: 'AMPS (A)',
        overloadStartValue: OVERLOAD_CURRENT_A,
        valueToNorm: ammeterValueToNorm,
        accentColor: isDark ? '#38bdf8' : '#0284c7',
        theme,
        ticks: [
          { value: 0, label: '0', major: true },
          { value: 0.25, label: '.25', major: true },
          { value: 0.5, major: false },
          { value: 1, label: '1', major: true },
          { value: 2, label: '2', major: true },
          { value: 3, major: false },
          { value: 4, label: '4', major: true },
          { value: 6, label: '6', major: true },
          { value: 9, major: false },
          { value: 12, label: '12', major: true },
        ],
      }),
    [theme, isDark]
  );

  const wattmeterTex = useMemo(
    () =>
      createGaugeDialTexture({
        title: 'Wattmeter',
        symbol: 'P',
        unit: 'WATTS (W)',
        overloadStartValue: OVERLOAD_POWER_W,
        valueToNorm: wattmeterValueToNorm,
        accentColor: isDark ? '#fb923c' : '#ea580c',
        theme,
        ticks: [
          { value: 0, label: '0', major: true },
          { value: 2, label: '2', major: true },
          { value: 5, major: false },
          { value: 12, label: '12', major: true },
          { value: 30, label: '30', major: true },
          { value: 60, label: '60', major: true },
          { value: 100, label: '100', major: true },
          { value: 180, major: false },
          { value: 300, label: '300', major: true },
        ],
      }),
    [theme, isDark]
  );

  useEffect(() => {
    return () => {
      ammeterTex.dispose();
      wattmeterTex.dispose();
    };
  }, [ammeterTex, wattmeterTex]);

  const ammeterAngle = normToGaugeAngleRad(ammeterValueToNorm(metrics.current));
  const wattmeterAngle = normToGaugeAngleRad(wattmeterValueToNorm(metrics.power));

  const bodyColor = isDark ? '#232936' : '#e6e3dc';
  const bezelColor = isDark ? '#475569' : '#c0c6cf';
  const darkBase = isDark ? '#141923' : '#2a2f3a';

  return (
    <group position={[0.45, 0, 0.04]}>
      {/* Twin-gauge Braun angled instrument plinth */}
      <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.76, 0.18, 1.48]} />
        <meshStandardMaterial color={darkBase} roughness={0.68} metalness={0.22} />
      </mesh>

      {/* Sloped upper housing facing toward camera */}
      <group position={[0, 0.54, -0.02]} rotation={[-0.48, 0, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.68, 1.24, 0.42]} />
          <meshStandardMaterial color={bodyColor} roughness={0.58} metalness={0.1} />
        </mesh>

        {/* Subtle recessed dark faceplate panel */}
        <mesh position={[0, 0, 0.212]}>
          <planeGeometry args={[2.52, 1.08]} />
          <meshStandardMaterial
            color={isDark ? '#181e29' : '#d5d1c7'}
            roughness={0.72}
            metalness={0.08}
          />
        </mesh>

        {/* LEFT DIAL: AMMETER (I, Amps) */}
        <group position={[-0.64, 0.02, 0.22]}>
          {/* Machined brushed aluminum circular bezel */}
          <mesh castShadow>
            <torusGeometry args={[0.51, 0.042, 16, 48]} />
            <meshStandardMaterial color={bezelColor} roughness={0.26} metalness={0.85} />
          </mesh>
          {/* Dial face */}
          <mesh position={[0, 0, 0.002]}>
            <circleGeometry args={[0.49, 48]} />
            <meshStandardMaterial map={ammeterTex} roughness={0.52} metalness={0.05} />
          </mesh>
          {/* Animated spring-damped needle */}
          <AnalogNeedle
            targetAngle={ammeterAngle}
            isOverload={metrics.current >= OVERLOAD_CURRENT_A}
            overloadLevel={metrics.overloadLevel}
            paused={paused}
            accentColor="#0ea5e9"
          />
          {/* Crystal glass lens */}
          <mesh position={[0, 0, 0.055]} renderOrder={4}>
            <circleGeometry args={[0.49, 40]} />
            <meshPhysicalMaterial
              color="#ffffff"
              transparent
              opacity={0.14}
              roughness={0.05}
              clearcoat={1}
              depthWrite={false}
            />
          </mesh>
        </group>

        {/* RIGHT DIAL: WATTMETER (P, Watts) */}
        <group position={[0.64, 0.02, 0.22]}>
          <mesh castShadow>
            <torusGeometry args={[0.51, 0.042, 16, 48]} />
            <meshStandardMaterial color={bezelColor} roughness={0.26} metalness={0.85} />
          </mesh>
          <mesh position={[0, 0, 0.002]}>
            <circleGeometry args={[0.49, 48]} />
            <meshStandardMaterial map={wattmeterTex} roughness={0.52} metalness={0.05} />
          </mesh>
          <AnalogNeedle
            targetAngle={wattmeterAngle}
            isOverload={metrics.power >= OVERLOAD_POWER_W}
            overloadLevel={metrics.overloadLevel}
            paused={paused}
            accentColor="#f97316"
          />
          <mesh position={[0, 0, 0.055]} renderOrder={4}>
            <circleGeometry args={[0.49, 40]} />
            <meshPhysicalMaterial
              color="#ffffff"
              transparent
              opacity={0.14}
              roughness={0.05}
              clearcoat={1}
              depthWrite={false}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}
