import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BENCH_LAYOUT } from '../lib/loopPath';
import {
  getFilamentThermalStyle,
  getHeaterThermalStyle,
  getResistorBandColors,
  VOLTAGE_MAX,
} from '../lib/physics';
import { createNameplateTexture } from '../lib/textures';
import { useCircuit } from '../state/circuitStore';

/**
 * Reusable rising 3D thermal/heat plume particle system driven by Power (P).
 * Used on both the Heating Coil and the Cutaway Resistor.
 */
function ThermalParticles({
  power,
  paused,
  originY,
  spreadZ,
  spreadX = 0.28,
}: {
  power: number;
  paused: boolean;
  originY: number;
  spreadZ: number;
  spreadX?: number;
}) {
  const count = 42;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorTmp = useMemo(() => new THREE.Color(), []);
  const geom = useMemo(() => new THREE.SphereGeometry(0.042, 10, 10), []);

  // Deterministic seed table per particle (no Math.random inside render)
  const seeds = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const f = (n: number) => {
        const s = Math.sin((i + 1) * n * 12.9898) * 43758.5453;
        return s - Math.floor(s);
      };
      return {
        phase: f(1.17),
        xOff: (f(2.31) - 0.5) * 2,
        zOff: (f(3.73) - 0.5) * 2,
        speedMul: 0.75 + f(4.91) * 0.6,
        swirlFreq: 2.2 + f(5.57) * 2.4,
        swirlPhase: f(6.13) * Math.PI * 2,
      };
    });
  }, []);

  const simTimeRef = useRef(0);

  useEffect(() => {
    return () => {
      geom.dispose();
    };
  }, [geom]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const heatNorm = power <= 0.2 ? 0 : Math.min(1, Math.pow(power / 160, 0.45));
    const speed = 0.42 + heatNorm * 1.95;

    if (!paused) {
      simTimeRef.current += dt * speed;
    }

    const mesh = meshRef.current;
    if (!mesh) return;

    const activeCount = Math.floor(heatNorm * count);
    const riseHeight = 0.65 + heatNorm * 1.55;

    for (let i = 0; i < count; i++) {
      if (i >= activeCount || heatNorm <= 0.02) {
        dummy.position.set(0, -10, 0);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const s = seeds[i];
      const life = (s.phase + simTimeRef.current * s.speedMul * 0.6) % 1;
      const y = originY + life * riseHeight;
      const swirl = Math.sin(simTimeRef.current * s.swirlFreq + s.swirlPhase) * (0.06 + life * 0.14);
      const x = s.xOff * spreadX + swirl;
      const z = s.zOff * spreadZ + Math.cos(simTimeRef.current * s.swirlFreq * 0.8 + s.swirlPhase) * 0.07;

      // Grow quickly near source, gently taper out as plume rises
      const env = Math.sin(life * Math.PI);
      const radiusScale = env * (0.55 + heatNorm * 0.95);

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(Math.max(0.001, radiusScale));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      // Hot orange-yellow near coil fading to soft red-amber higher up
      colorTmp.setRGB(
        1.5 + heatNorm * 1.1,
        0.35 + (1 - life) * (0.65 + heatNorm * 0.7),
        0.08 + (1 - life) * heatNorm * 0.25
      );
      mesh.setColorAt(i, colorTmp);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[geom, undefined, count]} frustumCulled={false} renderOrder={5}>
      <meshBasicMaterial color="#ffffff" transparent opacity={0.78} toneMapped={false} depthWrite={false} />
    </instancedMesh>
  );
}

/**
 * 1. FILAMENT BULB LOAD
 * Clear sculpted glass dome, brass Edison screw base, coiled tungsten filament tightening with R,
 * blackbody glow + selective bloom + real warm pointLight scaling with Power P.
 */
function FilamentBulb({
  resistance,
  power,
  isDark,
}: {
  resistance: number;
  power: number;
  isDark: boolean;
}) {
  const thermal = useMemo(() => getFilamentThermalStyle(power), [power]);

  // Sculpted pear-shaped glass bulb via LatheGeometry
  const domeGeometry = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const profile: [number, number][] = [
      [0.34, 0.0],
      [0.36, 0.14],
      [0.44, 0.34],
      [0.64, 0.68],
      [0.72, 0.98],
      [0.68, 1.28],
      [0.52, 1.54],
      [0.26, 1.7],
      [0.01, 1.76],
    ];
    for (const [r, y] of profile) {
      pts.push(new THREE.Vector2(r, y));
    }
    return new THREE.LatheGeometry(pts, 40);
  }, []);

  // Coiled tungsten filament whose coil turns tighten visually with R (8 -> 26 coils)
  const filamentGeometry = useMemo(() => {
    const rNorm = Math.max(0, Math.min(1, (resistance - 1) / 49));
    const coils = Math.round(8 + rNorm * 18);
    const wireRadius = 0.022 - rNorm * 0.008;
    const pts: THREE.Vector3[] = [];
    const samples = coils * 10;

    for (let i = 0; i <= samples; i++) {
      const t = i / samples; // 0..1 across arch
      // Gentle arched bridge from z = -0.22 to z = +0.22
      const archAngle = Math.PI * (1 - t);
      const baseZ = Math.cos(archAngle) * 0.25;
      const baseY = 0.84 + Math.sin(archAngle) * 0.32;
      const coilTheta = t * coils * Math.PI * 2;
      const coilR = 0.055 - rNorm * 0.014;
      const x = Math.cos(coilTheta) * coilR;
      const y = baseY + Math.sin(coilTheta) * coilR;
      pts.push(new THREE.Vector3(x, y, baseZ));
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, samples, wireRadius, 8, false);
  }, [resistance]);

  useEffect(() => {
    return () => {
      domeGeometry.dispose();
    };
  }, [domeGeometry]);

  useEffect(() => {
    return () => {
      filamentGeometry.dispose();
    };
  }, [filamentGeometry]);

  return (
    <group position={[0, 0.78, 0]}>
      {/* Porcelain socket collar */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.46, 0.5, 0.16, 32]} />
        <meshStandardMaterial color="#f0ede6" roughness={0.28} metalness={0.05} />
      </mesh>

      {/* Threaded brass Edison screw base */}
      <mesh position={[0, 0.27, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.37, 0.28, 28]} />
        <meshStandardMaterial color="#cfa044" roughness={0.24} metalness={0.88} />
      </mesh>
      {[0.2, 0.26, 0.32].map((ty, idx) => (
        <mesh key={idx} position={[0, ty, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.365, 0.018, 10, 32]} />
          <meshStandardMaterial color="#b88830" roughness={0.26} metalness={0.9} />
        </mesh>
      ))}

      {/* Internal glass stem pinch + twin copper lead-in wires */}
      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.06, 0.11, 0.45, 16]} />
        <meshPhysicalMaterial
          color="#e2e8f0"
          transparent
          opacity={0.45}
          roughness={0.12}
          depthWrite={false}
        />
      </mesh>
      {[-0.25, 0.25].map((lz, idx) => (
        <mesh key={idx} position={[0, 0.66, lz * 0.72]} rotation={[lz > 0 ? 0.22 : -0.22, 0, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.54, 10]} />
          <meshStandardMaterial color="#b87333" roughness={0.3} metalness={0.88} />
        </mesh>
      ))}

      {/* Dynamic 3D coiled tungsten filament */}
      <mesh geometry={filamentGeometry}>
        <meshStandardMaterial
          color={thermal.color}
          emissive={thermal.emissive}
          emissiveIntensity={thermal.emissiveIntensity}
          roughness={0.35}
          metalness={0.75}
          toneMapped={false}
        />
      </mesh>

      {/* Soft internal volumetric glow core inside the dome */}
      {thermal.heatNorm > 0.02 && (
        <mesh position={[0, 1.02, 0]}>
          <sphereGeometry args={[0.34 + thermal.heatNorm * 0.16, 20, 20]} />
          <meshBasicMaterial
            color={thermal.emissive}
            transparent
            opacity={thermal.heatNorm * 0.26}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Real warm point light illuminating the workbench & glass conduits */}
      <pointLight
        position={[0, 1.15, 0]}
        color={thermal.lightColor}
        intensity={thermal.lightIntensity}
        distance={10}
        decay={2}
      />

      {/* Sculpted clear glass dome */}
      <mesh geometry={domeGeometry} position={[0, 0.34, 0]} renderOrder={4}>
        <meshPhysicalMaterial
          color={thermal.heatNorm > 0.1 ? '#fff4dd' : isDark ? '#f8fafc' : '#b8c7d9'}
          transparent
          opacity={isDark ? 0.22 : 0.32}
          roughness={0.05}
          metalness={0.04}
          clearcoat={1}
          clearcoatRoughness={0.04}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * 2. HEATING COIL LOAD
 * Ceramic cylinder core wrapped by a 3D helical nichrome wire whose turn density scales with R,
 * glowing steel -> dull red -> bright orange-hot with rising animated 3D thermal particles.
 */
function HeatingCoil({
  resistance,
  power,
  paused,
}: {
  resistance: number;
  power: number;
  paused: boolean;
}) {
  const thermal = useMemo(() => getHeaterThermalStyle(power), [power]);

  // Helical wire wrapping the horizontal ceramic core along Z (-0.64 to +0.64)
  const helixGeometry = useMemo(() => {
    const rNorm = Math.max(0, Math.min(1, (resistance - 1) / 49));
    const turns = Math.round(5 + rNorm * 17); // 5..22 visible turns
    const wireR = 0.036 - rNorm * 0.013;
    const pts: THREE.Vector3[] = [];
    const samples = turns * 18;
    const length = 1.24;
    const coilRadius = 0.255;

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const z = -length / 2 + t * length;
      const theta = t * turns * Math.PI * 2;
      const x = Math.cos(theta) * coilRadius;
      const y = Math.sin(theta) * coilRadius;
      pts.push(new THREE.Vector3(x, y, z));
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, samples, wireR, 8, false);
  }, [resistance]);

  useEffect(() => {
    return () => {
      helixGeometry.dispose();
    };
  }, [helixGeometry]);

  return (
    <group position={[0, 1.24, 0]}>
      {/* Twin heavy brass mounting towers connecting pedestal up to ceramic heater core */}
      {[-0.72, 0.72].map((tz, idx) => (
        <group key={idx} position={[0, 0, tz]}>
          <mesh position={[0, -0.25, 0]} castShadow>
            <boxGeometry args={[0.26, 0.56, 0.18]} />
            <meshStandardMaterial color="#c89a3e" roughness={0.28} metalness={0.86} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.28, 0.16, 24]} />
            <meshStandardMaterial color="#d4a64a" roughness={0.24} metalness={0.88} />
          </mesh>
        </group>
      ))}

      {/* Matte technical ceramic core */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.215, 0.215, 1.38, 28]} />
        <meshStandardMaterial
          color="#e5dfd5"
          emissive={thermal.emissive}
          emissiveIntensity={thermal.heatNorm * 0.45}
          roughness={0.78}
          metalness={0.04}
        />
      </mesh>

      {/* Helical nichrome resistance wire */}
      <mesh geometry={helixGeometry} castShadow>
        <meshStandardMaterial
          color={thermal.color}
          emissive={thermal.emissive}
          emissiveIntensity={thermal.emissiveIntensity}
          roughness={0.32}
          metalness={0.72}
          toneMapped={false}
        />
      </mesh>

      {/* Warm radiant glow light */}
      <pointLight
        position={[0, 0.25, 0]}
        color="#ff6b2b"
        intensity={thermal.lightIntensity}
        distance={8.5}
        decay={2}
      />

      {/* Rising animated 3D thermal/heat particles */}
      <ThermalParticles power={power} paused={paused} originY={0.26} spreadZ={0.58} spreadX={0.22} />
    </group>
  );
}

/**
 * 3. CUTAWAY RESISTOR LOAD
 * Translucent axial resistor directly aligned around the charge conduit (y = tubeY = 0.68).
 * Internal constriction baffles physically narrow as R increases while charges visibly squeeze
 * and jostle through, emitting heat particles proportional to P.
 */
function CutawayResistor({
  resistance,
  power,
  paused,
}: {
  resistance: number;
  power: number;
  paused: boolean;
}) {
  const { tubeY } = BENCH_LAYOUT;
  const thermal = useMemo(() => getHeaterThermalStyle(power), [power]);
  const bands = useMemo(() => getResistorBandColors(resistance), [resistance]);

  const leftBafflesRef = useRef<THREE.Group>(null);
  const rightBafflesRef = useRef<THREE.Group>(null);

  const rNorm = Math.max(0, Math.min(1, (resistance - 1) / 49));

  // Smoothly animate internal constriction baffles inward as R increases
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    // Wide open at R = 1 Ohm (offset +/- 0.25), tightly narrowed at R = 50 Ohm (offset +/- 0.105)
    const targetOffset = THREE.MathUtils.lerp(0.245, 0.108, rNorm);
    const alpha = 1 - Math.exp(-10 * dt);
    if (leftBafflesRef.current) {
      leftBafflesRef.current.position.x = THREE.MathUtils.lerp(
        leftBafflesRef.current.position.x,
        -targetOffset,
        alpha
      );
    }
    if (rightBafflesRef.current) {
      rightBafflesRef.current.position.x = THREE.MathUtils.lerp(
        rightBafflesRef.current.position.x,
        targetOffset,
        alpha
      );
    }
  });

  const baffleZs = [-0.42, -0.14, 0.14, 0.42];
  const bandZs = [-0.52, -0.36, -0.2, 0.46];

  return (
    <group position={[0, tubeY, 0]}>
      {/* Brass end bells connecting resistor body cleanly into the +/- load terminals */}
      {[-0.82, 0.82].map((ez, idx) => (
        <mesh key={idx} position={[0, 0, ez]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.44, 0.44, 0.22, 32]} />
          <meshStandardMaterial color="#cfa044" roughness={0.26} metalness={0.86} />
        </mesh>
      ))}

      {/* Cutaway ceramic resistor outer shell wrapping bottom & back-right so top/front-left cutaway faces camera */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.43, 0.43, 1.44, 36, 1, true, -Math.PI * 0.18, Math.PI * 1.1]} />
        <meshStandardMaterial
          color="#d8c3a2"
          roughness={0.58}
          metalness={0.05}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Precision IEC resistor color bands wrapping the solid ceramic shell */}
      {bandZs.map((bz, idx) => (
        <mesh key={idx} position={[0, 0, bz]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.438, 0.438, 0.09, 36, 1, true, -Math.PI * 0.18, Math.PI * 1.1]} />
          <meshStandardMaterial color={bands[idx]} roughness={0.4} metalness={idx === 3 ? 0.75 : 0.1} />
        </mesh>
      ))}

      {/* Translucent glass cutaway window facing top & left (straight toward camera) */}
      <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={4}>
        <cylinderGeometry args={[0.425, 0.425, 1.42, 32, 1, true, Math.PI * 0.92, Math.PI * 0.9]} />
        <meshPhysicalMaterial
          color="#f8fafc"
          transparent
          opacity={0.18}
          roughness={0.06}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>

      {/* Opposing physical constriction baffles inside the resistor chamber */}
      <group ref={leftBafflesRef} position={[-0.2, 0, 0]}>
        {baffleZs.map((bz, idx) => (
          <mesh key={idx} position={[0, 0, bz]} castShadow>
            <boxGeometry args={[0.14, 0.34, 0.11]} />
            <meshStandardMaterial
              color="#374151"
              emissive={thermal.emissive}
              emissiveIntensity={thermal.emissiveIntensity * 0.45}
              roughness={0.52}
              metalness={0.35}
            />
          </mesh>
        ))}
      </group>
      <group ref={rightBafflesRef} position={[0.2, 0, 0]}>
        {baffleZs.map((bz, idx) => (
          <mesh key={idx} position={[0, 0, bz]} castShadow>
            <boxGeometry args={[0.14, 0.34, 0.11]} />
            <meshStandardMaterial
              color="#374151"
              emissive={thermal.emissive}
              emissiveIntensity={thermal.emissiveIntensity * 0.45}
              roughness={0.52}
              metalness={0.35}
            />
          </mesh>
        ))}
      </group>

      {/* Inner thermal chamber glow */}
      {thermal.heatNorm > 0.02 && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 1.32, 20]} />
          <meshBasicMaterial
            color={thermal.emissive}
            transparent
            opacity={thermal.heatNorm * 0.22}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}

      <pointLight
        position={[0, 0.2, 0]}
        color="#ff6b2b"
        intensity={thermal.lightIntensity * 0.75}
        distance={6.5}
        decay={2}
      />

      {/* Rising 3D thermal heat particles escaping from cutaway chamber */}
      <ThermalParticles power={power} paused={paused} originY={0.34} spreadZ={0.56} spreadX={0.18} />
    </group>
  );
}

/**
 * Right-side Switchable Load Station housing + Brass Terminals + Potential Drop Indicator bar.
 */
export function LoadStation() {
  const { loadType, resistance, metrics, paused, theme } = useCircuit();
  const isDark = theme === 'dark';
  const { loadCenterX, tubeY, postZ } = BENCH_LAYOUT;

  const loadTitle =
    loadType === 'bulb'
      ? 'FILAMENT BULB'
      : loadType === 'heater'
        ? 'HEATING COIL'
        : 'CUTAWAY RESISTOR';

  const plateTexture = useMemo(
    () => createNameplateTexture(loadTitle, 'LOAD  ·  ΔV DROP', theme),
    [loadTitle, theme]
  );

  useEffect(() => {
    return () => {
      plateTexture.dispose();
    };
  }, [plateTexture]);

  const pedestalColor = isDark ? '#252b38' : '#e8e5de';
  const darkTrim = isDark ? '#141923' : '#2a2f3a';
  const vFrac = metrics.loadVoltage / VOLTAGE_MAX;

  // 7 stepped potential-drop LED bars along the inner left face of the pedestal (+V -> 0V)
  const potentialBars = useMemo(() => {
    const warm = new THREE.Color('#ff6a1a');
    const cool = new THREE.Color('#38bdf8');
    return Array.from({ length: 7 }, (_, idx) => {
      const t = idx / 6; // 0 at back (+V), 1 at front (0V)
      const col = new THREE.Color().lerpColors(warm, cool, t);
      const z = -0.66 + t * 1.32;
      const barHeight = 0.08 + (1 - t) * 0.24; // staircase height visually shows voltage drop!
      return { z, color: `#${col.getHexString()}`, barHeight };
    });
  }, []);

  // Pedestal height lowers cleanly for the Cutaway Resistor so the cutaway window sits unobstructed on the pipe axis
  const pedestalHeight = loadType === 'resistor' ? 0.28 : 0.78;

  return (
    <group position={[loadCenterX, 0, 0]}>
      {/* Main Load Station plinth */}
      <mesh position={[0, pedestalHeight / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.46, pedestalHeight, 2.26]} />
        <meshStandardMaterial color={pedestalColor} roughness={0.6} metalness={0.08} />
      </mesh>

      {/* Dark recessed foot trim */}
      <mesh position={[0, 0.04, 0]} castShadow>
        <boxGeometry args={[1.38, 0.08, 2.18]} />
        <meshStandardMaterial color={darkTrim} roughness={0.75} metalness={0.2} />
      </mesh>

      {/* Terminal support collars at + (back, z = -postZ) and - (front, z = +postZ) */}
      {[-postZ, postZ].map((tz, idx) => {
        const isPlus = tz < 0;
        return (
          <group key={idx} position={[0, tubeY, tz]}>
            {/* Vertical riser post when pedestal is low (resistor mode) */}
            {loadType === 'resistor' && (
              <mesh position={[0, -tubeY / 2 + 0.14, 0]} castShadow>
                <cylinderGeometry args={[0.1, 0.13, tubeY - 0.22, 16]} />
                <meshStandardMaterial color={darkTrim} roughness={0.5} metalness={0.4} />
              </mesh>
            )}
            {/* Brass terminal collar receiving glass conduit */}
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.19, 0.19, 0.24, 24]} />
              <meshStandardMaterial color="#cfa044" roughness={0.26} metalness={0.86} />
            </mesh>
            {/* Color-coded anodized polarity ring (+ red/amber, - cool blue) */}
            <mesh position={[0, 0, isPlus ? -0.14 : 0.14]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.21, 0.21, 0.07, 24]} />
              <meshStandardMaterial
                color={isPlus ? '#d93829' : '#2b6cb0'}
                emissive={isPlus ? '#ff5722' : '#0ea5e9'}
                emissiveIntensity={metrics.isEnergized ? (isPlus ? 0.35 + vFrac * 0.65 : 0.25) : 0.05}
              />
            </mesh>
          </group>
        );
      })}

      {/* Potential Drop Staircase Indicator on the viewer-facing inner flank (left edge, x = -0.74) */}
      <group position={[-0.74, 0.12, 0]}>
        {potentialBars.map((bar, idx) => (
          <mesh key={idx} position={[0, bar.barHeight / 2, bar.z]}>
            <boxGeometry args={[0.045, bar.barHeight, 0.13]} />
            <meshStandardMaterial
              color={bar.color}
              emissive={bar.color}
              emissiveIntensity={metrics.isEnergized ? 0.25 + vFrac * 1.1 : 0.05}
              roughness={0.35}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Front nameplate on pedestal */}
      <mesh position={[0, Math.min(0.36, pedestalHeight * 0.5), 1.135]}>
        <planeGeometry args={[1.18, 0.26]} />
        <meshStandardMaterial map={plateTexture} roughness={0.5} metalness={0.12} />
      </mesh>

      {/* Active Load Module */}
      {loadType === 'bulb' && (
        <FilamentBulb resistance={resistance} power={metrics.power} isDark={isDark} />
      )}
      {loadType === 'heater' && (
        <HeatingCoil resistance={resistance} power={metrics.power} paused={paused} />
      )}
      {loadType === 'resistor' && (
        <CutawayResistor resistance={resistance} power={metrics.power} paused={paused} />
      )}
    </group>
  );
}
