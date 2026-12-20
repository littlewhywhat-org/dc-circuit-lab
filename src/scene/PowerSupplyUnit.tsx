import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { BENCH_LAYOUT } from '../lib/loopPath';
import { VOLTAGE_MAX } from '../lib/physics';
import {
  createNameplateTexture,
  createVoltageDialTexture,
  drawPsuReadoutCanvas,
} from '../lib/textures';
import { useCircuit } from '../state/circuitStore';

export function PowerSupplyUnit() {
  const { voltage, switchOn, toggleSwitch, theme, metrics } = useCircuit();
  const isDark = theme === 'dark';

  const [switchHover, setSwitchHover] = useState(false);

  const rockerRef = useRef<THREE.Group>(null);
  const knobRef = useRef<THREE.Group>(null);
  const overloadLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const powerLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const plusGlowMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const dialTexture = useMemo(() => createVoltageDialTexture(theme), [theme]);
  const plateTexture = useMemo(
    () => createNameplateTexture('DC SUPPLY', '0–24 V  ·  REGULATED', theme),
    [theme]
  );

  // Live canvas texture for digital voltage display on PSU hood
  const readoutResource = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, texture };
  }, []);

  useEffect(() => {
    drawPsuReadoutCanvas(readoutResource.canvas, voltage, switchOn, metrics.isOverload);
    readoutResource.texture.needsUpdate = true;
  }, [readoutResource, voltage, switchOn, metrics.isOverload]);

  useEffect(() => {
    return () => {
      dialTexture.dispose();
      plateTexture.dispose();
      readoutResource.texture.dispose();
    };
  }, [dialTexture, plateTexture, readoutResource]);

  useEffect(() => {
    document.body.style.cursor = switchHover ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [switchHover]);

  // Smoothly animate rocker switch tilt, rotary voltage dial angle, and pulsing LEDs
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    if (rockerRef.current) {
      // ON tilts forward-down (+0.28 rad), OFF tilts back (-0.28 rad)
      const targetTilt = switchOn ? -0.28 : 0.28;
      rockerRef.current.rotation.x = THREE.MathUtils.lerp(
        rockerRef.current.rotation.x,
        targetTilt,
        1 - Math.exp(-16 * dt)
      );
    }

    if (knobRef.current) {
      // 0 V -> +135 deg (bottom-left), 12 V -> 0 deg (up), 24 V -> -135 deg (bottom-right)
      const frac = voltage / VOLTAGE_MAX;
      const targetRotY = ((135 - frac * 270) * Math.PI) / 180;
      knobRef.current.rotation.y = THREE.MathUtils.lerp(
        knobRef.current.rotation.y,
        targetRotY,
        1 - Math.exp(-12 * dt)
      );
    }

    if (overloadLedMatRef.current) {
      if (metrics.isOverload) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 10);
        overloadLedMatRef.current.emissiveIntensity = 1.4 + pulse * 2.8;
        overloadLedMatRef.current.color.set('#ff3b30');
      } else {
        overloadLedMatRef.current.emissiveIntensity = 0.04;
        overloadLedMatRef.current.color.set('#4a1c1c');
      }
    }

    if (powerLedMatRef.current) {
      powerLedMatRef.current.emissiveIntensity = switchOn ? 2.1 : 0.02;
    }

    if (plusGlowMatRef.current) {
      const potentialNorm = switchOn ? voltage / VOLTAGE_MAX : 0;
      plusGlowMatRef.current.emissiveIntensity = 0.15 + potentialNorm * 1.35;
    }
  });

  const handleRockerClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    toggleSwitch();
  };

  const chassisColor = isDark ? '#252b38' : '#e8e5de';
  const trimColor = isDark ? '#171c26' : '#cfc9be';
  const darkBezel = isDark ? '#11161f' : '#262a33';
  const { psuRightX, tubeY, postZ } = BENCH_LAYOUT;

  return (
    <group>
      {/* Main Braun-inspired matte chassis: X [-4.45 .. -2.05], Z [-1.42 .. 1.42], Y [0 .. 1.16] */}
      <mesh position={[-3.25, 0.58, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 1.16, 2.84]} />
        <meshStandardMaterial color={chassisColor} roughness={0.62} metalness={0.08} />
      </mesh>

      {/* Recessed bottom plinth skirt */}
      <mesh position={[-3.25, 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.28, 0.08, 2.72]} />
        <meshStandardMaterial color={darkBezel} roughness={0.75} metalness={0.18} />
      </mesh>

      {/* Crisp top deck frame inlay */}
      <mesh position={[-3.25, 1.175, 0.24]} receiveShadow>
        <boxGeometry args={[2.22, 0.03, 2.12]} />
        <meshStandardMaterial color={trimColor} roughness={0.55} metalness={0.12} />
      </mesh>

      {/* Rear angled instrument hood holding LCD readout & status LEDs */}
      <group position={[-3.25, 1.44, -0.92]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.32, 0.56, 0.88]} />
          <meshStandardMaterial color={darkBezel} roughness={0.48} metalness={0.22} />
        </mesh>

        {/* Angled front face of instrument hood facing viewer cleanly above knob */}
        <group position={[0, 0.04, 0.495]} rotation={[-0.16, 0, 0]}>
          {/* Live digital voltage screen */}
          <mesh position={[-0.18, 0, 0.01]}>
            <planeGeometry args={[1.48, 0.4]} />
            <meshStandardMaterial
              map={readoutResource.texture}
              emissiveMap={readoutResource.texture}
              emissive="#ffffff"
              emissiveIntensity={switchOn ? 0.65 : 0.15}
              roughness={0.25}
              metalness={0.1}
            />
          </mesh>

          {/* Power ON indicator LED */}
          <group position={[0.78, 0.08, 0.02]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.065, 0.065, 0.03, 20]} />
              <meshStandardMaterial color="#374151" roughness={0.35} metalness={0.8} />
            </mesh>
            <mesh position={[0, 0, 0.015]}>
              <sphereGeometry args={[0.048, 16, 16]} />
              <meshStandardMaterial
                ref={powerLedMatRef}
                color={switchOn ? '#34d399' : '#1f3a31'}
                emissive="#10b981"
                emissiveIntensity={switchOn ? 2.1 : 0.02}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* Pulsing OVERLOAD LED */}
          <group position={[0.78, -0.09, 0.02]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.03, 20]} />
              <meshStandardMaterial color="#374151" roughness={0.35} metalness={0.8} />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <sphereGeometry args={[0.052, 16, 16]} />
              <meshStandardMaterial
                ref={overloadLedMatRef}
                color="#4a1c1c"
                emissive="#ff2d20"
                emissiveIntensity={0.04}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      </group>

      {/* Side cooling louver slots (left flank) */}
      {[-0.7, -0.45, -0.2, 0.05, 0.3, 0.55].map((zOff, i) => (
        <mesh key={i} position={[-4.455, 0.62, zOff]}>
          <boxGeometry args={[0.02, 0.56, 0.09]} />
          <meshStandardMaterial color={darkBezel} roughness={0.8} metalness={0.1} />
        </mesh>
      ))}

      {/* Front nameplate */}
      <mesh position={[-3.25, 0.58, 1.425]}>
        <planeGeometry args={[1.65, 0.41]} />
        <meshStandardMaterial map={plateTexture} roughness={0.5} metalness={0.15} />
      </mesh>

      {/* =================================================================== */}
      {/* CLICKABLE 3D ROCKER SWITCH (front-left on top deck)                 */}
      {/* =================================================================== */}
      <group position={[-3.82, 1.2, 0.48]}>
        {/* Recessed switch bezel collar */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.56, 0.08, 0.88]} />
          <meshStandardMaterial
            color={switchHover ? '#3b485f' : darkBezel}
            roughness={0.42}
            metalness={0.3}
          />
        </mesh>

        {/* Subtle tactile hover ring */}
        {switchHover && (
          <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.36, 0.41, 24]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} />
          </mesh>
        )}

        {/* Pivoting tactile rocker paddle */}
        <group
          ref={rockerRef}
          position={[0, 0.08, 0]}
          onClick={handleRockerClick}
          onPointerOver={(e) => {
            e.stopPropagation();
            setSwitchHover(true);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            setSwitchHover(false);
          }}
        >
          {/* Main rocker body */}
          <mesh position={[0, 0.05, 0]} castShadow>
            <boxGeometry args={[0.42, 0.14, 0.72]} />
            <meshStandardMaterial
              color={switchOn ? '#d9482b' : isDark ? '#3a4252' : '#4a505c'}
              roughness={0.38}
              metalness={0.12}
            />
          </mesh>

          {/* ON side raised tactile bar (back side -Z) */}
          <mesh position={[0, 0.125, -0.22]}>
            <boxGeometry args={[0.24, 0.025, 0.06]} />
            <meshStandardMaterial
              color={switchOn ? '#fef3c7' : '#94a3b8'}
              emissive={switchOn ? '#fbbf24' : '#000000'}
              emissiveIntensity={switchOn ? 1.5 : 0}
              toneMapped={false}
            />
          </mesh>

          {/* OFF side recessed circle indicator (front side +Z) */}
          <mesh position={[0, 0.125, 0.22]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.045, 0.072, 20]} />
            <meshStandardMaterial color={switchOn ? '#fca5a5' : '#cbd5e1'} roughness={0.5} />
          </mesh>
        </group>
      </group>

      {/* =================================================================== */}
      {/* 3D ROTARY VOLTAGE DIAL (center-right on top deck)                   */}
      {/* =================================================================== */}
      <group position={[-2.78, 1.195, 0.42]}>
        {/* Printed 0..24 V scale face plate */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
          <circleGeometry args={[0.64, 48]} />
          <meshStandardMaterial map={dialTexture} roughness={0.6} metalness={0.05} />
        </mesh>

        {/* Rotating brushed aluminum knob */}
        <group ref={knobRef} position={[0, 0.02, 0]}>
          {/* Lower knurled skirt */}
          <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.36, 0.39, 0.18, 36]} />
            <meshStandardMaterial
              color={isDark ? '#333b4a' : '#2d313a'}
              roughness={0.42}
              metalness={0.55}
            />
          </mesh>
          {/* Upper brushed aluminum cap */}
          <mesh position={[0, 0.21, 0]} castShadow>
            <cylinderGeometry args={[0.33, 0.35, 0.12, 36]} />
            <meshStandardMaterial
              color={isDark ? '#9aa5b8' : '#d4d8df'}
              roughness={0.28}
              metalness={0.82}
            />
          </mesh>
          {/* High-contrast Dieter Rams pointer notch along -Z */}
          <mesh position={[0, 0.275, -0.17]} castShadow>
            <boxGeometry args={[0.055, 0.035, 0.24]} />
            <meshStandardMaterial
              color="#ea580c"
              emissive="#f97316"
              emissiveIntensity={switchOn ? 0.5 : 0.1}
              roughness={0.35}
            />
          </mesh>
        </group>
      </group>

      {/* =================================================================== */}
      {/* BINDING POSTS ON RIGHT EDGE: + (RED COLLAR) & - (COOL SLATE/BLUE)   */}
      {/* =================================================================== */}
      {/* Positive (+) post at back rail */}
      <group position={[psuRightX, tubeY, -postZ]} rotation={[0, 0, -Math.PI / 2]}>
        {/* Red anodized insulating collar */}
        <mesh position={[0, -0.02, 0]} castShadow>
          <cylinderGeometry args={[0.21, 0.23, 0.12, 24]} />
          <meshStandardMaterial color="#d93829" roughness={0.35} metalness={0.25} />
        </mesh>
        {/* Subtle glowing potential ring */}
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.175, 0.175, 0.04, 24]} />
          <meshStandardMaterial
            ref={plusGlowMatRef}
            color="#f97316"
            emissive="#ff6b2b"
            emissiveIntensity={0.8}
            toneMapped={false}
          />
        </mesh>
        {/* Machined brass hex nut & terminal stem */}
        <mesh position={[0, 0.11, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.1, 6]} />
          <meshStandardMaterial color="#d4a64a" roughness={0.26} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.19, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.12, 20]} />
          <meshStandardMaterial color="#c89238" roughness={0.24} metalness={0.9} />
        </mesh>
      </group>

      {/* Negative (-) post at front rail */}
      <group position={[psuRightX, tubeY, postZ]} rotation={[0, 0, -Math.PI / 2]}>
        {/* Cool slate/blue anodized insulating collar */}
        <mesh position={[0, -0.02, 0]} castShadow>
          <cylinderGeometry args={[0.21, 0.23, 0.12, 24]} />
          <meshStandardMaterial color="#2b6cb0" roughness={0.35} metalness={0.25} />
        </mesh>
        {/* Cool return ring */}
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.175, 0.175, 0.04, 24]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={switchOn ? 0.35 : 0.08}
          />
        </mesh>
        {/* Machined brass hex nut & terminal stem */}
        <mesh position={[0, 0.11, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.1, 6]} />
          <meshStandardMaterial color="#d4a64a" roughness={0.26} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.19, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.12, 20]} />
          <meshStandardMaterial color="#c89238" roughness={0.24} metalness={0.9} />
        </mesh>
      </group>

      {/* Polarity embossed badges (+ and -) next to binding posts on right wall */}
      {/* + badge (vertical + horizontal bars) */}
      <group position={[psuRightX + 0.01, tubeY + 0.32, -postZ]}>
        <mesh>
          <boxGeometry args={[0.02, 0.16, 0.04]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.4} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.02, 0.04, 0.16]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.4} />
        </mesh>
      </group>
      {/* - badge */}
      <group position={[psuRightX + 0.01, tubeY + 0.32, postZ]}>
        <mesh>
          <boxGeometry args={[0.02, 0.04, 0.16]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.3} />
        </mesh>
      </group>
    </group>
  );
}
