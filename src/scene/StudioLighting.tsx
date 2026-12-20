import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { useCircuit } from '../state/circuitStore';

export function StudioLighting() {
  const { theme } = useCircuit();
  const isDark = theme === 'dark';

  return (
    <>
      <color attach="background" args={[isDark ? '#0b0f17' : '#d2d9e2']} />
      <fog attach="fog" args={[isDark ? '#0b0f17' : '#d2d9e2', 18, 36]} />

      {/* Procedural Studio Softbox Environment — zero external HDRI network calls */}
      <Environment resolution={256} frames={1} environmentIntensity={isDark ? 0.55 : 0.85}>
        {/* Overhead softbox */}
        <Lightformer
          form="rect"
          intensity={isDark ? 1.8 : 2.6}
          color={isDark ? '#dbeafe' : '#ffffff'}
          position={[0, 8, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[14, 8, 1]}
        />
        {/* Warm key softbox left-front */}
        <Lightformer
          form="rect"
          intensity={isDark ? 1.5 : 2.0}
          color="#fff4e5"
          position={[-8, 5, 6]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[6, 5, 1]}
        />
        {/* Cool fill panel right-back */}
        <Lightformer
          form="rect"
          intensity={isDark ? 1.2 : 1.4}
          color="#cfe2ff"
          position={[9, 4, -5]}
          rotation={[0, -Math.PI * 0.65, 0]}
          scale={[7, 4, 1]}
        />
        {/* Specular rim strip for glass conduits & brushed metal */}
        <Lightformer
          form="ring"
          intensity={isDark ? 1.1 : 1.3}
          color="#f8fafc"
          position={[0, 6, -8]}
          rotation={[0, 0, 0]}
          scale={[6, 6, 1]}
        />
      </Environment>

      {/* Studio light rig */}
      <ambientLight intensity={isDark ? 0.28 : 0.42} color={isDark ? '#b8c7e0' : '#f4f6fa'} />
      <hemisphereLight
        args={[isDark ? '#9db4d8' : '#f8fafc', isDark ? '#141923' : '#aeb7c4', isDark ? 0.35 : 0.42]}
      />

      {/* Main directional key light casting crisp-soft studio shadows */}
      <directionalLight
        position={[-6, 11, 7]}
        intensity={isDark ? 1.15 : 1.42}
        color={isDark ? '#e6eefc' : '#fffaf2'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={28}
        shadow-camera-left={-7.5}
        shadow-camera-right={7.5}
        shadow-camera-top={5.5}
        shadow-camera-bottom={-5.5}
        shadow-bias={-0.0004}
      />

      {/* Subtle cool rim/fill directional */}
      <directionalLight
        position={[7, 6, -6]}
        intensity={isDark ? 0.55 : 0.65}
        color={isDark ? '#7aa2f7' : '#d8e6f8'}
      />

      {/* Ground studio plane & soft contact shadow under baseplate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.42, 0]} receiveShadow>
        <planeGeometry args={[48, 48]} />
        <meshStandardMaterial
          color={isDark ? '#0e131d' : '#dfe4ea'}
          roughness={0.92}
          metalness={0.04}
        />
      </mesh>

      <ContactShadows
        position={[0, -0.41, 0]}
        opacity={isDark ? 0.65 : 0.38}
        scale={18}
        blur={2.2}
        far={4}
        resolution={512}
        color={isDark ? '#000000' : '#263040'}
      />

      {/* Selective Bloom: luminanceThreshold > 1 so only high-emissive filament, heater, charges & LEDs bloom */}
      <EffectComposer multisampling={4}>
        <Bloom
          mipmapBlur
          luminanceThreshold={1.08}
          luminanceSmoothing={0.28}
          intensity={isDark ? 0.85 : 0.52}
          radius={0.62}
        />
      </EffectComposer>
    </>
  );
}
