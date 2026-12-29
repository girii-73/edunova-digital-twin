import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { WebGLGuard } from './WebGLGuard';

const WaterSurface: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);
  const baseGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(42, 42, 48, 48);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();
    const pos = meshRef.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y =
        Math.sin(x * 0.28 + t * 0.85) * 0.34 +
        Math.cos(z * 0.32 + t * 0.62) * 0.26 +
        Math.sin((x + z) * 0.18 + t * 0.45) * 0.18;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    meshRef.current.geometry.computeVertexNormals();
  });

  return (
    <mesh ref={meshRef} geometry={baseGeo} position={[0, 4.4, -2]}>
      <meshStandardMaterial
        color="#239db8"
        emissive="#114b63"
        emissiveIntensity={0.6}
        roughness={0.18}
        metalness={0.2}
        transparent
        opacity={0.42}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

const GodRays: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const rays = useMemo(
    () => [
      { pos: [-5.2, 0.2, -5.5] as [number, number, number], rot: 0.22, rTop: 0.6, rBot: 2.6, opacity: 0.085 },
      { pos: [-1.4, 0.2, -7.2] as [number, number, number], rot: 0.14, rTop: 0.9, rBot: 3.4, opacity: 0.11 },
      { pos: [2.8, 0.2, -6.0] as [number, number, number], rot: 0.18, rTop: 0.7, rBot: 2.8, opacity: 0.08 },
      { pos: [6.5, 0.2, -8.5] as [number, number, number], rot: 0.1, rTop: 0.8, rBot: 3.1, opacity: 0.07 },
    ],
    []
  );

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    groupRef.current.children.forEach((child, i) => {
      child.rotation.z = rays[i].rot + Math.sin(t * 0.28 + i * 1.4) * 0.035;
    });
  });

  return (
    <group ref={groupRef}>
      {rays.map((r, i) => (
        <mesh key={i} position={r.pos} rotation={[0, 0, r.rot]}>
          <cylinderGeometry args={[r.rTop, r.rBot, 13, 18, 1, true]} />
          <meshBasicMaterial
            color="#36E5D0"
            transparent
            opacity={r.opacity}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
};

const MarineSnow: React.FC<{ count?: number }> = ({ count = 260 }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 26;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 11;
      arr[i * 3 + 2] = -Math.random() * 14 + 2;
    }
    return arr;
  }, [count]);

  useFrame(({ clock }) => {
    if (!pointsRef.current) return;
    const t = clock.getElapsedTime();
    pointsRef.current.rotation.y = Math.sin(t * 0.04) * 0.08;
    const arr = (pointsRef.current.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += 0.0028;
      if (arr[i * 3 + 1] > 4.6) arr[i * 3 + 1] = -5.2;
    }
    pointsRef.current.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        size={0.055}
        color="#a6ede4"
        transparent
        opacity={0.55}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
};

const SeabedAndCoral: React.FC = () => {
  const terrainGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(36, 26, 40, 30);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h =
        Math.sin(x * 0.25) * 0.55 +
        Math.cos(z * 0.3) * 0.45 +
        Math.sin((x - z) * 0.4) * 0.25;
      pos.setY(i, h);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  const coralClusters = useMemo(
    () => [
      { pos: [-5.4, -3.55, -5.2] as [number, number, number], s: 1.0, c: '#186a73' },
      { pos: [-3.8, -3.65, -7.4] as [number, number, number], s: 0.75, c: '#1d4d6b' },
      { pos: [3.2, -3.4, -6.2] as [number, number, number], s: 1.15, c: '#155e6a' },
      { pos: [6.4, -3.5, -8.2] as [number, number, number], s: 0.9, c: '#1f5368' },
      { pos: [0.6, -3.7, -9.8] as [number, number, number], s: 1.25, c: '#164b5e' },
    ],
    []
  );

  return (
    <group>
      <mesh geometry={terrainGeo} position={[0, -4.1, -6]}>
        <meshStandardMaterial color="#071b27" roughness={0.95} metalness={0.05} />
      </mesh>
      {coralClusters.map((cl, i) => (
        <group key={i} position={cl.pos} scale={cl.s}>
          <mesh position={[0, 0.45, 0]}>
            <dodecahedronGeometry args={[0.68, 1]} />
            <meshStandardMaterial color={cl.c} roughness={0.85} />
          </mesh>
          <mesh position={[0.45, 0.3, 0.25]}>
            <dodecahedronGeometry args={[0.44, 1]} />
            <meshStandardMaterial color="#248188" roughness={0.85} />
          </mesh>
          <mesh position={[-0.4, 0.55, -0.2]}>
            <coneGeometry args={[0.26, 1.05, 7]} />
            <meshStandardMaterial color="#298a92" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const SubtleFishSchool: React.FC = () => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = 18;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        offset: i * 0.45,
        y: -0.6 + (i % 5) * 0.42 + Math.sin(i) * 0.2,
        z: -5.5 - (i % 4) * 1.4,
        speed: 0.45 + (i % 3) * 0.08,
      })),
    []
  );

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    seeds.forEach((s, i) => {
      const x = ((t * s.speed + s.offset * 3) % 24) - 12;
      const y = s.y + Math.sin(t * 1.4 + s.offset) * 0.14;
      dummy.position.set(x, y, s.z);
      dummy.rotation.set(0, Math.sin(t * 5 + i) * 0.12, -0.05);
      dummy.scale.set(0.26, 0.08, 0.05);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 6, 5]} />
      <meshBasicMaterial color="#6cd4d6" transparent opacity={0.32} />
    </instancedMesh>
  );
};

const CameraRig: React.FC = () => {
  const { camera, pointer } = useThree();
  useFrame(() => {
    const tx = pointer.x * 0.85;
    const ty = 0.25 + pointer.y * 0.4;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, tx, 0.035);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, ty, 0.035);
    camera.lookAt(0, -0.4, -7);
  });
  return null;
};

export const HeroOceanScene: React.FC = () => (
  <WebGLGuard fallbackLabel="Abyssal Canvas Fallback">
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.25, 5.2], fov: 46, near: 0.1, far: 45 }}
      gl={{ antialias: true, powerPreference: 'low-power', alpha: false }}
    >
      <color attach="background" args={['#030B12']} />
      <fogExp2 attach="fog" args={['#04131e', 0.078]} />
      <ambientLight intensity={0.42} color="#6bbbd4" />
      <directionalLight position={[3, 12, 4]} intensity={1.8} color="#9ef5eb" />
      <pointLight position={[-4, 3.5, -4]} intensity={2.2} distance={20} color="#36E5D0" />
      <WaterSurface />
      <GodRays />
      <MarineSnow count={240} />
      <SubtleFishSchool />
      <SeabedAndCoral />
      <CameraRig />
    </Canvas>
  </WebGLGuard>
);
