import { DoubleSide } from 'three';
import type { GraphicsQuality } from '../../types';

function PathLantern({ x }: { x: number }) {
  return (
    <group position={[x, 0, -3.55]}>
      <mesh position={[0, 0.41, 0]}>
        <boxGeometry args={[0.105, 0.82, 0.105]} />
        <meshStandardMaterial color="#574335" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.79, 0]}>
        <boxGeometry args={[0.25, 0.065, 0.25]} />
        <meshStandardMaterial color="#332a25" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.92, 0]}>
        <cylinderGeometry args={[0.082, 0.098, 0.2, 7]} />
        <meshStandardMaterial color="#ffe0a0" emissive="#ff9a42" emissiveIntensity={1.55} />
      </mesh>
      <mesh position={[0, 1.06, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.183, 0.145, 4]} />
        <meshStandardMaterial color="#493a30" roughness={0.77} />
      </mesh>
    </group>
  );
}

export function ClearingDetails({ quality }: { quality: GraphicsQuality }) {
  const bark = ['#493627', '#59402e', '#604632'];
  return (
    <group>
      <PathLantern x={-1.24} />
      <PathLantern x={1.24} />

      <group position={[-3.55, 0, 1.3]} rotation={[0, 0.3, 0]}>
        <mesh position={[0, 0.25, 0]} castShadow={quality === 'high'} receiveShadow>
          <cylinderGeometry args={[0.47, 0.55, 0.5, 10]} />
          <meshStandardMaterial color="#624631" roughness={0.98} flatShading />
        </mesh>
        <mesh position={[0, 0.501, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.457, 10]} />
          <meshStandardMaterial color="#a77c52" roughness={0.91} />
        </mesh>
        {[0.14, 0.26, 0.36].map((radius) => (
          <mesh key={radius} position={[-0.022, 0.507, 0.02]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.87, 1]}>
            <ringGeometry args={[radius, radius + 0.009, 16]} />
            <meshStandardMaterial color="#785436" roughness={0.98} />
          </mesh>
        ))}

        <group position={[-0.075, 0.69, -0.09]}>
          <mesh scale={[1, 0.78, 1]}>
            <sphereGeometry args={[0.22, 12, 8]} />
            <meshStandardMaterial color="#36594d" metalness={0.22} roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.153, 0]}>
            <cylinderGeometry args={[0.127, 0.148, 0.03, 12]} />
            <meshStandardMaterial color="#608874" metalness={0.22} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.186, 0]}>
            <sphereGeometry args={[0.035, 7, 5]} />
            <meshStandardMaterial color="#272725" roughness={0.85} />
          </mesh>
          <mesh position={[0.24, 0.04, 0]} rotation={[0, 0, -0.95]}>
            <cylinderGeometry args={[0.038, 0.074, 0.205, 8]} />
            <meshStandardMaterial color="#36594d" metalness={0.22} roughness={0.48} />
          </mesh>
          <mesh position={[-0.18, 0.04, 0]} rotation={[0, Math.PI, 0.1]}>
            <torusGeometry args={[0.125, 0.018, 5, 12]} />
            <meshStandardMaterial color="#493127" roughness={0.78} />
          </mesh>
        </group>

        <group position={[0.16, 0.583, 0.24]}>
          <mesh>
            <cylinderGeometry args={[0.082, 0.067, 0.148, 10, 1, true]} />
            <meshStandardMaterial color="#b88654" roughness={0.63} side={DoubleSide} />
          </mesh>
          <mesh position={[0, 0.064, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.077, 10]} />
            <meshStandardMaterial color="#3e2a20" roughness={0.62} />
          </mesh>
          <mesh position={[0.082, 0.002, 0]}>
            <torusGeometry args={[0.042, 0.01, 5, 10]} />
            <meshStandardMaterial color="#b88654" roughness={0.63} />
          </mesh>
        </group>
      </group>

      <group position={[3.55, 0, -4.85]} rotation={[0, -0.28, 0]}>
        {Array.from({ length: quality === 'low' ? 5 : 9 }, (_, index) => {
          const row = index < 4 ? 0 : index < 7 ? 1 : 2;
          const column = index - [0, 4, 7][row];
          const length = 0.82 + (index % 3) * 0.09;
          return (
            <group key={index} position={[(column - (3 - row) / 2) * 0.25, 0.13 + row * 0.22, 0]} rotation={[Math.PI / 2, 0, 0.04 * (index % 3 - 1)]}>
              <mesh receiveShadow>
                <cylinderGeometry args={[0.119, 0.13, length, 7]} />
                <meshStandardMaterial color={bark[index % bark.length]} roughness={0.98} flatShading />
              </mesh>
              <mesh position={[0, length * 0.5 + 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.111, 7]} />
                <meshStandardMaterial color={index % 2 === 0 ? '#a57548' : '#8b603e'} roughness={0.94} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}
