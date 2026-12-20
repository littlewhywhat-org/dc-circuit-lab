import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BENCH_LAYOUT, getConduitPaths } from '../lib/loopPath';
import { VOLTAGE_MAX } from '../lib/physics';
import { useCircuit } from '../state/circuitStore';

const CHARGE_COUNT = 48;

export function GlassConduitsAndCharges() {
  const { voltage, resistance, switchOn, paused, flowMode, loadType, theme, metrics } = useCircuit();
  const isDark = theme === 'dark';

  const conduits = useMemo(() => getConduitPaths(), []);

  // Build reusable tube geometries for the outer glass shells and inner potential sleeves
  const geometries = useMemo(() => {
    const highGlass = new THREE.TubeGeometry(conduits.highRailCurve, 84, 0.145, 20, false);
    const returnGlass = new THREE.TubeGeometry(conduits.returnRailCurve, 84, 0.145, 20, false);
    const highInner = new THREE.TubeGeometry(conduits.highRailCurve, 84, 0.112, 16, false);
    const returnInner = new THREE.TubeGeometry(conduits.returnRailCurve, 84, 0.112, 16, false);
    const sphere = new THREE.SphereGeometry(0.068, 16, 16);
    return { highGlass, returnGlass, highInner, returnInner, sphere };
  }, [conduits]);

  useEffect(() => {
    return () => {
      geometries.highGlass.dispose();
      geometries.returnGlass.dispose();
      geometries.highInner.dispose();
      geometries.returnInner.dispose();
      geometries.sphere.dispose();
    };
  }, [geometries]);

  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const highInnerMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const returnInnerMatRef = useRef<THREE.MeshStandardMaterial>(null);

  // Smoothly damped advection offset & velocity so turning switch OFF decelerates gently to 0
  const phaseRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);

  // Reusable scratch objects (zero GC churn inside useFrame)
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const highConvColor = useMemo(() => new THREE.Color('#ffaa33'), []);
  const lowConvColor = useMemo(() => new THREE.Color('#4db8ff'), []);
  const highElecColor = useMemo(() => new THREE.Color('#5ef2ff'), []);
  const lowElecColor = useMemo(() => new THREE.Color('#2596ff'), []);
  const lightConvTint = useMemo(() => new THREE.Color('#c2410c'), []);
  const lightElecTint = useMemo(() => new THREE.Color('#0369a1'), []);
  const idleColor = useMemo(() => new THREE.Color('#7a8799'), []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = state.clock.elapsedTime;

    // Speed directly proportional to I = V / R (capped gently only above 14A to prevent 60fps aliasing)
    const dir = flowMode === 'conventional' ? 1 : -1;
    const effectiveI = Math.min(metrics.current, 14.5);
    const targetSpeedUnitsPerSec = metrics.isEnergized ? effectiveI * 0.56 * dir : 0;

    if (!paused) {
      // Smooth inertia damping: accelerates smoothly and coasts to a gentle stop on switch OFF
      velocityRef.current = THREE.MathUtils.lerp(
        velocityRef.current,
        targetSpeedUnitsPerSec,
        1 - Math.exp(-7.5 * dt)
      );
      if (Math.abs(velocityRef.current) < 0.001 && targetSpeedUnitsPerSec === 0) {
        velocityRef.current = 0;
      }
      phaseRef.current =
        (((phaseRef.current + (velocityRef.current * dt) / conduits.totalLength) % 1) + 1) % 1;
    }

    // Update potential-tinted inner glass rail glow
    const vFrac = switchOn ? voltage / VOLTAGE_MAX : 0;
    if (highInnerMatRef.current) {
      highInnerMatRef.current.emissiveIntensity = 0.08 + vFrac * (isDark ? 1.05 : 0.65);
      highInnerMatRef.current.opacity = 0.12 + vFrac * 0.24;
    }
    if (returnInnerMatRef.current) {
      returnInnerMatRef.current.emissiveIntensity = switchOn ? (isDark ? 0.42 : 0.25) : 0.06;
      returnInnerMatRef.current.opacity = switchOn ? 0.2 : 0.1;
    }

    const mesh = instancedRef.current;
    if (!mesh) return;

    const rNorm = Math.max(0, Math.min(1, (resistance - 1) / 49));
    const powerNorm = Math.min(1, Math.pow(metrics.power / 140, 0.45));

    for (let i = 0; i < CHARGE_COUNT; i++) {
      const u = (phaseRef.current + i / CHARGE_COUNT) % 1;
      conduits.fullLoopCurve.getPointAt(u, pos);
      const info = conduits.classifyU(u);

      // Hide charges traveling inside the opaque PSU chassis
      if (info.zone === 'psu') {
        dummy.position.copy(pos);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      let sx = 1;
      let sy = 1;
      let sz = 1;

      if (info.zone === 'load') {
        if (loadType === 'resistor') {
          // Inside Cutaway Resistor: visibly squeeze & jostle through the constriction baffles!
          const centerWeight = Math.sin(info.localT * Math.PI); // 0 at ends, 1 at center
          const squeeze = centerWeight * (0.28 + rNorm * 0.42);
          sx = 1 - squeeze * 0.55;
          sy = 1 - squeeze * 0.45;
          sz = 1 + squeeze * 0.55;

          const jitterAmp =
            centerWeight * (0.006 + rNorm * 0.022 + powerNorm * 0.028) * (metrics.isEnergized ? 1 : 0.15);
          const jitterFreq = 18 + metrics.current * 4.5 + i * 1.7;
          pos.x += Math.sin(elapsed * jitterFreq + i * 2.1) * jitterAmp;
          pos.y += Math.cos(elapsed * (jitterFreq * 1.13) + i * 3.3) * jitterAmp;
        } else {
          // For Bulb & Heater, smoothly duck into the brass terminal blocks (avoiding clipping)
          const edgeMask =
            info.localT < 0.09
              ? 1 - info.localT / 0.09
              : info.localT > 0.91
                ? (info.localT - 0.91) / 0.09
                : 0;
          if (edgeMask <= 0.01) {
            dummy.position.copy(pos);
            dummy.scale.setScalar(0.0001);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
          sx = sy = sz = edgeMask;
        }
      }

      dummy.position.copy(pos);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      // Per-charge energy/potential color
      if (!metrics.isEnergized) {
        tmpColor.copy(idleColor);
      } else {
        const p = info.potentialFraction;
        if (flowMode === 'conventional') {
          tmpColor.lerpColors(lowConvColor, highConvColor, p);
        } else {
          tmpColor.lerpColors(lowElecColor, highElecColor, p * 0.75);
        }
        // Dark Lab boosts HDR >1 for crisp selective bloom; Studio Light keeps deeper saturation for high contrast
        if (isDark) {
          tmpColor.multiplyScalar(1.25 + vFrac * 0.9);
        } else {
          tmpColor.lerp(flowMode === 'conventional' ? lightConvTint : lightElecTint, 0.28);
        }
      }
      mesh.setColorAt(i, tmpColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  const { tubeY, highZ, returnZ } = BENCH_LAYOUT;

  // Machined pipe clamp support posts seated flush on baseplate
  const clampPositions: [number, number][] = [
    [-0.75, highZ],
    [1.65, highZ],
    [-0.75, returnZ],
    [1.65, returnZ],
  ];

  // Flow direction chevrons along both rails (flip cleanly between conventional and electron flow)
  const backArrowRotY = flowMode === 'conventional' ? 0 : Math.PI;
  const frontArrowRotY = flowMode === 'conventional' ? Math.PI : 0;

  return (
    <group>
      {/* High-potential back rail: inner tinted sleeve + outer borosilicate glass pipe */}
      <mesh geometry={geometries.highInner}>
        <meshStandardMaterial
          ref={highInnerMatRef}
          color="#ff7a33"
          emissive="#ff5e1a"
          emissiveIntensity={0.6}
          transparent
          opacity={0.22}
          roughness={0.3}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geometries.highGlass} renderOrder={3}>
        <meshPhysicalMaterial
          color={isDark ? '#ffe8d6' : '#fff5eb'}
          transparent
          opacity={isDark ? 0.25 : 0.34}
          roughness={0.07}
          metalness={0.04}
          clearcoat={1}
          clearcoatRoughness={0.05}
          reflectivity={0.95}
          depthWrite={false}
        />
      </mesh>

      {/* Low-potential front return rail: inner cool sleeve + outer borosilicate glass pipe */}
      <mesh geometry={geometries.returnInner}>
        <meshStandardMaterial
          ref={returnInnerMatRef}
          color="#38bdf8"
          emissive="#0ea5e9"
          emissiveIntensity={0.35}
          transparent
          opacity={0.18}
          roughness={0.3}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geometries.returnGlass} renderOrder={3}>
        <meshPhysicalMaterial
          color={isDark ? '#d8efff' : '#eef7ff'}
          transparent
          opacity={isDark ? 0.24 : 0.33}
          roughness={0.07}
          metalness={0.04}
          clearcoat={1}
          clearcoatRoughness={0.05}
          reflectivity={0.95}
          depthWrite={false}
        />
      </mesh>

      {/* Machined aluminum saddle clamps holding glass tubes to the baseplate */}
      {clampPositions.map(([cx, cz], idx) => (
        <group key={idx} position={[cx, 0, cz]}>
          {/* Base flange */}
          <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.16, 0.19, 0.08, 20]} />
            <meshStandardMaterial
              color={isDark ? '#3a4252' : '#aeb5bf'}
              roughness={0.35}
              metalness={0.78}
            />
          </mesh>
          {/* Vertical support stem */}
          <mesh position={[0, tubeY / 2 - 0.04, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.065, tubeY - 0.14, 16]} />
            <meshStandardMaterial
              color={isDark ? '#64748b' : '#c5cbd3'}
              roughness={0.3}
              metalness={0.85}
            />
          </mesh>
          {/* Pipe saddle ring around glass conduit */}
          <mesh position={[0, tubeY, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[0.162, 0.028, 12, 24]} />
            <meshStandardMaterial
              color={cz < 0 ? '#c97642' : '#4a85b8'}
              roughness={0.32}
              metalness={0.75}
            />
          </mesh>
        </group>
      ))}

      {/* Crisp 3D directional flow indicators mounted beside the high & return rails */}
      {[-0.05, 0.95].map((ax, idx) => (
        <group key={`back-arrow-${idx}`} position={[ax, 0.03, highZ - 0.34]} rotation={[0, backArrowRotY, 0]}>
          <mesh rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.09, 0.24, 3]} />
            <meshStandardMaterial
              color={flowMode === 'conventional' ? '#f59e0b' : '#38bdf8'}
              emissive={flowMode === 'conventional' ? '#f97316' : '#0ea5e9'}
              emissiveIntensity={metrics.isEnergized ? 0.75 : 0.1}
              roughness={0.4}
            />
          </mesh>
        </group>
      ))}
      {[-0.05, 0.95].map((ax, idx) => (
        <group key={`front-arrow-${idx}`} position={[ax, 0.03, returnZ + 0.34]} rotation={[0, frontArrowRotY, 0]}>
          <mesh rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.09, 0.24, 3]} />
            <meshStandardMaterial
              color={flowMode === 'conventional' ? '#38bdf8' : '#38e4ff'}
              emissive={flowMode === 'conventional' ? '#0ea5e9' : '#06b6d4'}
              emissiveIntensity={metrics.isEnergized ? 0.75 : 0.1}
              roughness={0.4}
            />
          </mesh>
        </group>
      ))}

      {/* Uniformly spaced glowing 3D charge spheres moving around the closed loop */}
      <instancedMesh
        ref={instancedRef}
        args={[geometries.sphere, undefined, CHARGE_COUNT]}
        frustumCulled={false}
        renderOrder={2}
      >
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
