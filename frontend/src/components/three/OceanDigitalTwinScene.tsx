import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GraphicsQuality, MonitoringStation } from '../../types/abyss';
import { TwinLayers } from '../../store/useAbyssStore';
import { WebGLGuard } from './WebGLGuard';

interface SceneProps {
  stations: MonitoringStation[];
  selectedStationId: number | null;
  onSelectStation: (id: number) => void;
  layers: TwinLayers;
  depthSliceM: number;
  quality: GraphicsQuality;
  underwaterMode?: boolean;
  overrideDoMgL?: number;
  overrideAlgalUgL?: number;
  overrideCurrentMs?: number;
  overrideTempC?: number;
  resetSignal?: number;
}

// Convert Gulf of Mannar lat/lon into normalized cutaway coordinates [-5.5..5.5, -3.5..3.5]
function projectStation(st: MonitoringStation): [number, number] {
  const x = ((st.longitude - 78.75) / 0.65) * 4.4;
  const z = ((9.08 - st.latitude) / 0.35) * 2.9;
  return [
    Math.max(-4.9, Math.min(4.9, x)),
    Math.max(-3.1, Math.min(3.1, z)),
  ];
}

function doToColor(doVal: number): string {
  if (doVal < 2.0) return '#FF626D';
  if (doVal < 3.0) return '#F5B94C';
  if (doVal < 5.0) return '#4DA8FF';
  return '#42D6A4';
}

const BathymetryTerrain: React.FC<{ quality: GraphicsQuality }> = ({ quality }) => {
  const seg = quality === 'high' ? 60 : quality === 'balanced' ? 40 : 24;
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(12, 8.2, seg, Math.round(seg * 0.7));
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Illustrative Gulf of Mannar shallow northern shelf sloping deeper south
      const slope = (z + 4.1) * -0.14;
      const reef =
        Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.28 +
        Math.exp(-((x - 1.8) ** 2 + (z + 1.1) ** 2) * 0.35) * 0.55;
      pos.setY(i, slope + reef);
    }
    g.computeVertexNormals();
    return g;
  }, [seg]);

  return (
    <mesh geometry={geo} position={[0, -2.0, 0]} receiveShadow>
      <meshStandardMaterial color="#0b2434" roughness={0.92} metalness={0.08} />
    </mesh>
  );
};

const AnimatedSurface: React.FC<{ algalNorm: number; currentMs: number; quality: GraphicsQuality }> = ({
  algalNorm,
  currentMs,
  quality,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const seg = quality === 'high' ? 48 : quality === 'balanced' ? 32 : 18;
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(12, 8.2, seg, Math.round(seg * 0.7));
    g.rotateX(-Math.PI / 2);
    return g;
  }, [seg]);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();
    const amp = 0.08 + Math.min(0.14, currentMs * 0.16);
    const pos = meshRef.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, Math.sin(x * 0.9 + t * 1.4) * amp + Math.cos(z * 1.1 + t * 1.05) * (amp * 0.7));
    }
    pos.needsUpdate = true;
    meshRef.current.geometry.computeVertexNormals();
  });

  const surfaceColor = useMemo(() => {
    const healthy = new THREE.Color('#1eaec4');
    const bloom = new THREE.Color('#47a86b');
    return healthy.lerp(bloom, Math.min(1, algalNorm));
  }, [algalNorm]);

  return (
    <mesh ref={meshRef} geometry={geo} position={[0, 1.35, 0]}>
      <meshStandardMaterial
        color={surfaceColor}
        emissive={surfaceColor}
        emissiveIntensity={0.22}
        roughness={0.2}
        metalness={0.18}
        transparent
        opacity={0.34}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

const CurrentStreams: React.FC<{ speed: number; count: number }> = ({ speed, count }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x0: ((i * 1.73) % 10.6) - 5.3,
        y: -1.1 + (i % 6) * 0.36,
        z: ((i * 2.11) % 6.8) - 3.4,
        len: 0.45 + (i % 3) * 0.2,
      })),
    [count]
  );

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    const rate = Math.max(0.18, speed * 2.8);
    particles.forEach((p, i) => {
      const x = ((p.x0 + t * rate + 5.5) % 11.0) - 5.5;
      dummy.position.set(x, p.y + Math.sin(t + i) * 0.05, p.z);
      dummy.rotation.set(0, 0, Math.PI / 2);
      dummy.scale.set(0.032, p.len, 0.032);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[1, 0.3, 1, 5]} />
      <meshBasicMaterial color="#4DA8FF" transparent opacity={0.55} />
    </instancedMesh>
  );
};

const AlgalBloomPlumes: React.FC<{ algalUgL: number; stations: MonitoringStation[] }> = ({
  algalUgL,
  stations,
}) => {
  const intensity = Math.min(1, algalUgL / 38);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.children.forEach((c, i) => {
      c.position.y = 1.0 + Math.sin(t * 0.7 + i) * 0.08;
    });
  });

  return (
    <group ref={ref}>
      {stations.slice(0, 4).map((st, idx) => {
        const [x, z] = projectStation(st);
        const stChl = st.latest_reading?.chlorophyll_ug_l ?? 6;
        const scale = Math.max(0.55, (Math.max(stChl, algalUgL) / 28) * 1.45);
        return (
          <mesh key={st.id} position={[x, 1.0, z]} scale={[scale * 1.4, 0.22, scale * 1.1]}>
            <sphereGeometry args={[1, 20, 14]} />
            <meshBasicMaterial
              color={idx % 2 === 0 ? '#55c97a' : '#7ac957'}
              transparent
              opacity={0.14 + intensity * 0.24}
              depthWrite={false}
            />
          </mesh>
        );
      })}
    </group>
  );
};

const OxygenVolumeOverlay: React.FC<{
  stations: MonitoringStation[];
  depthSliceM: number;
  overrideDo?: number;
}> = ({ stations, depthSliceM, overrideDo }) => {
  const y = THREE.MathUtils.mapLinear(depthSliceM, 0, 10, 1.1, -1.6);
  return (
    <group>
      {stations.map((st) => {
        const [x, z] = projectStation(st);
        const doVal = overrideDo ?? st.latest_reading?.dissolved_oxygen ?? 5.5;
        const color = doToColor(doVal);
        const rad = doVal < 3.0 ? 1.35 : 0.95;
        return (
          <mesh key={st.id} position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[rad, 24]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={doVal < 3 ? 0.3 : 0.16}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}
    </group>
  );
};

const CoralClusterGroup: React.FC = () => {
  const clusters: [number, number, number][] = [
    [-3.1, -1.85, -1.3],
    [1.8, -1.45, -1.0],
    [2.6, -1.6, -0.6],
    [-1.4, -1.9, 1.2],
    [0.4, -1.95, 1.6],
  ];
  return (
    <group>
      {clusters.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 0.2, 0]}>
            <dodecahedronGeometry args={[0.28, 0]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#1e787d' : '#2a6b8a'} roughness={0.85} />
          </mesh>
          <mesh position={[0.22, 0.12, 0.14]}>
            <coneGeometry args={[0.12, 0.42, 6]} />
            <meshStandardMaterial color="#35948c" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const CameraPresetController: React.FC<{ underwaterMode: boolean; resetSignal: number }> = ({
  underwaterMode,
  resetSignal,
}) => {
  const { camera } = useThree();
  const targetPos = useMemo(
    () => (underwaterMode ? new THREE.Vector3(0.4, -0.35, 3.8) : new THREE.Vector3(0, 5.2, 9.4)),
    [underwaterMode]
  );

  React.useEffect(() => {
    camera.position.copy(targetPos);
    camera.lookAt(0, underwaterMode ? -0.5 : -0.3, 0);
  }, [underwaterMode, resetSignal, camera, targetPos]);

  return null;
};

const UnderwaterParticles: React.FC<{ algalNorm: number; count: number }> = ({ algalNorm, count }) => {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      a[i * 3] = (Math.random() - 0.5) * 11;
      a[i * 3 + 1] = (Math.random() - 0.5) * 3.4;
      a[i * 3 + 2] = (Math.random() - 0.5) * 7.2;
    }
    return a;
  }, [count]);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = Math.sin(clock.getElapsedTime() * 0.08) * 0.05;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        size={0.045 + algalNorm * 0.05}
        color={algalNorm > 0.45 ? '#7ed484' : '#9fe8df'}
        transparent
        opacity={0.35 + algalNorm * 0.35}
        depthWrite={false}
      />
    </points>
  );
};

export const OceanDigitalTwinScene: React.FC<SceneProps> = ({
  stations,
  selectedStationId,
  onSelectStation,
  layers,
  depthSliceM,
  quality,
  underwaterMode = false,
  overrideDoMgL,
  overrideAlgalUgL,
  overrideCurrentMs,
  resetSignal = 0,
}) => {
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const avgAlgal =
    overrideAlgalUgL ??
    (stations.reduce((acc, s) => acc + (s.latest_reading?.chlorophyll_ug_l ?? 6), 0) /
      Math.max(1, stations.length));
  const avgDo =
    overrideDoMgL ??
    (stations.reduce((acc, s) => acc + (s.latest_reading?.dissolved_oxygen ?? 5), 0) /
      Math.max(1, stations.length));
  const avgCurr =
    overrideCurrentMs ??
    (stations.reduce((acc, s) => acc + (s.latest_reading?.current_speed_ms ?? 0.3), 0) /
      Math.max(1, stations.length));

  const algalNorm = Math.min(1, avgAlgal / 38);
  const particleCount = quality === 'high' ? 320 : quality === 'balanced' ? 180 : 75;
  const streamCount = quality === 'high' ? 75 : quality === 'balanced' ? 45 : 22;

  return (
    <WebGLGuard
      fallbackLabel="2D Ocean Cutaway Fallback (WebGL unavailable)"
      algalLevel={algalNorm}
      doLevel={avgDo}
    >
      <Canvas
        dpr={quality === 'high' ? [1, 2] : quality === 'balanced' ? [1, 1.5] : [1, 1]}
        camera={{ position: [0, 5.2, 9.4], fov: 44 }}
        gl={{ antialias: quality !== 'low', powerPreference: 'low-power' }}
      >
        <color attach="background" args={[underwaterMode ? '#041a24' : '#030B12']} />
        <fogExp2
          attach="fog"
          args={[
            algalNorm > 0.55 ? '#0b261d' : '#041825',
            underwaterMode ? 0.085 + algalNorm * 0.1 : 0.025 + algalNorm * 0.025,
          ]}
        />

        <ambientLight intensity={underwaterMode ? 0.58 : 0.72} color="#8cd8eb" />
        <directionalLight position={[5, 10, 6]} intensity={1.5} color="#a4f5e9" />
        <pointLight position={[-4, 2, -2]} intensity={1.2} color="#4DA8FF" />

        {/* Cutaway water volume bounding frame */}
        {!underwaterMode && (
          <mesh position={[0, -0.32, 0]}>
            <boxGeometry args={[12, 3.35, 8.2]} />
            <meshBasicMaterial color="#1B3543" wireframe transparent opacity={0.35} />
          </mesh>
        )}

        <BathymetryTerrain quality={quality} />
        <CoralClusterGroup />
        <AnimatedSurface algalNorm={algalNorm} currentMs={avgCurr} quality={quality} />

        {layers.oceanCurrents && <CurrentStreams speed={avgCurr} count={streamCount} />}
        {layers.algalBlooms && <AlgalBloomPlumes algalUgL={avgAlgal} stations={stations} />}
        {layers.dissolvedOxygen && (
          <OxygenVolumeOverlay stations={stations} depthSliceM={depthSliceM} overrideDo={overrideDoMgL} />
        )}
        <UnderwaterParticles algalNorm={algalNorm} count={particleCount} />

        {/* Monitoring Buoys & Underwater Sensor Nodes */}
        {layers.monitoringStations &&
          stations.map((st) => {
            const [x, z] = projectStation(st);
            const doVal = overrideDoMgL ?? st.latest_reading?.dissolved_oxygen ?? 5.5;
            const color = doToColor(doVal);
            const isSel = st.id === selectedStationId;
            const isHov = st.id === hoveredId;

            return (
              <group
                key={st.id}
                position={[x, 0, z]}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectStation(st.id);
                }}
                onPointerOver={() => setHoveredId(st.id)}
                onPointerOut={() => setHoveredId(null)}
              >
                {/* Tether line */}
                <mesh position={[0, -0.2, 0]}>
                  <cylinderGeometry args={[0.015, 0.015, 3.2, 6]} />
                  <meshBasicMaterial color="#1B3543" />
                </mesh>
                {/* Surface buoy */}
                <mesh position={[0, 1.42, 0]} scale={isSel ? 1.32 : isHov ? 1.18 : 1}>
                  <cylinderGeometry args={[0.16, 0.2, 0.24, 12]} />
                  <meshStandardMaterial
                    color={color}
                    emissive={color}
                    emissiveIntensity={isSel ? 0.9 : 0.45}
                  />
                </mesh>
                {/* Subsurface sensor node */}
                <mesh position={[0, -0.55, 0]}>
                  <octahedronGeometry args={[0.13, 0]} />
                  <meshStandardMaterial color="#36E5D0" emissive="#36E5D0" emissiveIntensity={0.4} />
                </mesh>
                {/* Risk ring on seabed */}
                {layers.riskZones && doVal < 5.0 && (
                  <mesh position={[0, -1.55, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.45, 0.62, 24]} />
                    <meshBasicMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} />
                  </mesh>
                )}
                {(isSel || isHov) && (
                  <Html position={[0, 1.95, 0]} center distanceFactor={11}>
                    <div className="pointer-events-none whitespace-nowrap rounded border border-[#1B3543] bg-[#030B12]/92 px-2 py-1 text-[11px] text-[#F1F7FA] shadow-lg">
                      <span className="font-semibold">{st.name}</span>
                      <span className="ml-2 font-mono text-[#36E5D0]">{doVal.toFixed(1)} mg/L</span>
                    </div>
                  </Html>
                )}
              </group>
            );
          })}

        <CameraPresetController underwaterMode={underwaterMode} resetSignal={resetSignal} />
        <OrbitControls
          enableDamping
          dampingFactor={0.07}
          maxPolarAngle={underwaterMode ? Math.PI * 0.62 : Math.PI * 0.49}
          minDistance={2.8}
          maxDistance={16}
        />
      </Canvas>
    </WebGLGuard>
  );
};
