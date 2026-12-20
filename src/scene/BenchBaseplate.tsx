import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { createBenchGridTexture } from '../lib/textures';
import { useCircuit } from '../state/circuitStore';

function createRoundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw, hd);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return shape;
}

export function BenchBaseplate() {
  const { theme } = useCircuit();
  const isDark = theme === 'dark';

  const plateGeometry = useMemo(() => {
    const shape = createRoundedRectShape(10.8, 5.8, 0.42);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 4,
      curveSegments: 16,
    });
    // Rotate so flat top sits cleanly at y = 0
    geom.rotateX(Math.PI / 2);
    geom.translate(0, -0.04, 0);
    geom.computeVertexNormals();
    return geom;
  }, []);

  const gridTexture = useMemo(() => createBenchGridTexture(theme), [theme]);

  useEffect(() => {
    return () => {
      gridTexture.dispose();
    };
  }, [gridTexture]);

  useEffect(() => {
    return () => {
      plateGeometry.dispose();
    };
  }, [plateGeometry]);

  const footPositions: [number, number, number][] = [
    [-4.65, -0.37, -2.25],
    [4.65, -0.37, -2.25],
    [-4.65, -0.37, 2.25],
    [4.65, -0.37, 2.25],
  ];

  return (
    <group>
      {/* Main beveled matte workbench slab */}
      <mesh geometry={plateGeometry} receiveShadow castShadow>
        <meshStandardMaterial
          color={isDark ? '#202736' : '#dddad2'}
          roughness={0.72}
          metalness={0.08}
        />
      </mesh>

      {/* Recessed matte technical grid deck flush with y = 0.002 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} receiveShadow>
        <planeGeometry args={[10.32, 5.36]} />
        <meshStandardMaterial map={gridTexture} roughness={0.86} metalness={0.03} />
      </mesh>

      {/* Subtle brushed aluminum perimeter accent strips */}
      <mesh position={[0, -0.18, 2.93]} castShadow>
        <boxGeometry args={[9.9, 0.035, 0.02]} />
        <meshStandardMaterial color={isDark ? '#64748b' : '#b4b8bf'} roughness={0.32} metalness={0.78} />
      </mesh>

      {/* Four soft rubber bench feet */}
      {footPositions.map((pos, idx) => (
        <mesh key={idx} position={pos} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.28, 0.1, 20]} />
          <meshStandardMaterial color="#181b20" roughness={0.92} metalness={0.05} />
        </mesh>
      ))}
    </group>
  );
}
