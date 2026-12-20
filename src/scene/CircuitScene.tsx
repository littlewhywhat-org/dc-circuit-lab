import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useCircuit } from '../state/circuitStore';
import { AnalogGaugeCluster } from './AnalogGaugeCluster';
import { BenchBaseplate } from './BenchBaseplate';
import { GlassConduitsAndCharges } from './GlassConduitsAndCharges';
import { LoadStation } from './LoadStation';
import { PowerSupplyUnit } from './PowerSupplyUnit';
import { StudioLighting } from './StudioLighting';

export const DEFAULT_CAMERA_POS = new THREE.Vector3(1.55, 6.45, 11.4);
export const DEFAULT_CAMERA_TARGET = new THREE.Vector3(1.3, 0.65, 0.15);

function CameraRig() {
  const { cameraResetTick } = useCircuit();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const animatingRef = useRef(false);

  useEffect(() => {
    if (cameraResetTick > 0) {
      animatingRef.current = true;
    }
  }, [cameraResetTick]);

  useFrame((_, rawDelta) => {
    if (!animatingRef.current || !controlsRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-8 * dt);

    camera.position.lerp(DEFAULT_CAMERA_POS, alpha);
    controlsRef.current.target.lerp(DEFAULT_CAMERA_TARGET, alpha);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.02 &&
      controlsRef.current.target.distanceTo(DEFAULT_CAMERA_TARGET) < 0.02
    ) {
      camera.position.copy(DEFAULT_CAMERA_POS);
      controlsRef.current.target.copy(DEFAULT_CAMERA_TARGET);
      controlsRef.current.update();
      animatingRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[DEFAULT_CAMERA_TARGET.x, DEFAULT_CAMERA_TARGET.y, DEFAULT_CAMERA_TARGET.z]}
      enableDamping
      dampingFactor={0.07}
      minDistance={5.2}
      maxDistance={17.5}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2 - 0.08}
      onStart={() => {
        animatingRef.current = false;
      }}
    />
  );
}

export function CircuitScene() {
  return (
    <div className="canvas-shell">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{
          position: [DEFAULT_CAMERA_POS.x, DEFAULT_CAMERA_POS.y, DEFAULT_CAMERA_POS.z],
          fov: 38,
          near: 0.1,
          far: 80,
        }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        <StudioLighting />
        <BenchBaseplate />
        <PowerSupplyUnit />
        <GlassConduitsAndCharges />
        <AnalogGaugeCluster />
        <LoadStation />
        <CameraRig />
      </Canvas>
    </div>
  );
}
