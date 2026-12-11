import type { ThreeElements } from '@react-three/fiber';
import { OUTFITS, type HairStyleId, type HatId, type OutfitId } from '../../config/avatarStyles';

type Point = [number, number, number];

function Cloth({ at, size, color, angle = 0, glow = false }: {
  at: Point; size: Point; color: string; angle?: number; glow?: boolean;
}) {
  return (
    <mesh position={at} rotation={[0, 0, angle]}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.83} emissive={glow ? color : '#000000'} emissiveIntensity={glow ? 0.29 : 0} />
    </mesh>
  );
}

function Button({ at, color, size = 0.015 }: { at: Point; color: string; size?: number }) {
  return (
    <mesh position={at} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[size, size, 0.012, 8]} />
      <meshStandardMaterial color={color} metalness={0.25} roughness={0.48} />
    </mesh>
  );
}

function BookBadge({ trim }: { trim: string }) {
  return (
    <group position={[-0.105, 0.171, 0.151]}>
      <Cloth at={[0, 0, 0]} size={[0.062, 0.058, 0.015]} color={trim} />
      <Cloth at={[0, 0.002, 0.01]} size={[0.050, 0.045, 0.008]} color="#48333a" />
      {[-1, 1].map((side) => <Cloth key={side} at={[side * 0.010, 0, 0.018]} size={[0.016, 0.024, 0.006]} color={trim} angle={side * 0.11} />)}
    </group>
  );
}

function Satchel({ color, trim, backpack = false }: { color: string; trim: string; backpack?: boolean }) {
  const z = backpack ? -0.195 : 0.12;
  const bagX = backpack ? 0 : 0.204;
  return (
    <>
      {backpack ? [-1, 1].map((side) => (
        <Cloth key={side} at={[side * 0.118, 0.126, 0.145]} size={[0.025, 0.29, 0.019]} color={color} angle={side * -0.12} />
      )) : <Cloth at={[0.016, 0.119, 0.227]} size={[0.035, 0.42, 0.022]} color={color} angle={0.72} />}
      <group position={[bagX, backpack ? 0.09 : -0.01, z]} rotation={[0, backpack ? Math.PI : 0, backpack ? 0 : 0.14]}>
        <Cloth at={[0, 0.01, 0.006]} size={[backpack ? 0.24 : 0.145, backpack ? 0.28 : 0.15, 0.13]} color={color} />
        <Cloth at={[0, 0.047, 0.076]} size={[backpack ? 0.22 : 0.14, 0.085, 0.028]} color={color} />
        <Cloth at={[0, 0.025, 0.094]} size={[0.037, 0.026, 0.010]} color={trim} />
      </group>
    </>
  );
}

function NeckWrap({ color, trim, plaid = false }: { color: string; trim: string; plaid?: boolean }) {
  return (
    <>
      <mesh position={[0, 0.279, 0.013]} rotation={[Math.PI / 2 - 0.08, 0, 0]}>
        <torusGeometry args={[0.154, 0.044, 6, 14]} />
        <meshStandardMaterial color={color} roughness={0.93} flatShading />
      </mesh>
      <group position={[0.064, 0.11, 0.179]} rotation={[0.08, 0, -0.15]}>
        <Cloth at={[0, 0, 0]} size={[0.092, 0.22, 0.033]} color={color} />
        {(plaid ? [-0.077, -0.004, 0.063] : [-0.085]).map((y) => (
          <Cloth key={y} at={[0, y, 0.019]} size={[0.093, 0.016, 0.009]} color={trim} />
        ))}
        {plaid && [-0.025, 0.021].map((x) => <Cloth key={x} at={[x, 0, 0.02]} size={[0.011, 0.22, 0.009]} color={trim} />)}
      </group>
    </>
  );
}

export function AvatarOutfitDetails({ outfit, standing }: { outfit: OutfitId; standing: boolean }) {
  if (outfit === 'original') return null;
  const { base, trim, pants } = OUTFITS[outfit];
  const school = outfit === 'classic' || outfit === 'varsity' || outfit === 'academy';
  const long = outfit === 'winter' || outfit === 'academy';
  const utility = outfit === 'shadow' || outfit === 'neon' || outfit === 'scarlet';
  const luminous = outfit === 'neon' || outfit === 'shadow' || outfit === 'streamer';
  const scarf = outfit === 'scarlet' ? '#ac393a' : outfit === 'winter' ? '#8f4937' : '#382b42';
  return (
    <>
      {(school || long) && (
        <>
          <Cloth at={[0, 0.106, 0.179]} size={[0.13, 0.325, 0.023]} color={outfit === 'winter' ? '#998477' : '#f3dcb9'} />
          {[-1, 1].map((side) => (
            <group key={side}>
              <Cloth at={[side * 0.091, 0.189, 0.171]} size={[0.047, 0.176, 0.022]} color={trim} angle={side * 0.56} />
              <Cloth at={[side * 0.040, 0.237, 0.189]} size={[0.049, 0.071, 0.017]} color="#fff0d5" angle={side * 0.65} />
              <Cloth at={[side * 0.118, -0.069, 0.16]} size={[0.082, 0.052, 0.022]} color={trim} angle={side * -0.10} />
            </group>
          ))}
          {!long && <Cloth at={[0, -0.096, 0.202]} size={[0.069, 0.011, 0.014]} color={trim} />}
          {outfit !== 'winter' && (
            <>
              <Cloth at={[0, 0.207, 0.205]} size={[0.048, 0.044, 0.022]} color={outfit === 'academy' ? '#812f39' : '#33334b'} angle={Math.PI / 4} />
              <Cloth at={[0, 0.101, 0.204]} size={[0.044, 0.166, 0.022]} color={outfit === 'academy' ? '#812f39' : '#33334b'} />
              {[0.047, 0.092, 0.142].map((y) => <Cloth key={y} at={[0, y, 0.22]} size={[0.048, 0.010, 0.009]} color={trim} angle={0.54} />)}
            </>
          )}
          {school && <BookBadge trim={trim} />}
          {outfit === 'varsity' && [-0.076, -0.101].map((y) => <Cloth key={y} at={[0, y, 0.220]} size={[0.30, 0.012, 0.010]} color={trim} />)}
          {(outfit === 'academy' || outfit === 'classic') && [-0.078, -0.028, 0.024].map((y) => <Button key={y} at={[-0.074, y, 0.190]} color={trim} size={0.012} />)}
        </>
      )}

      {(school || outfit === 'winter' || outfit === 'streamer') && (
        <Satchel trim={trim} color={outfit === 'streamer' ? '#302338' : '#604235'} backpack={outfit === 'winter' || outfit === 'classic'} />
      )}
      {long && standing && [-1, 1].map((side) => (
        <group key={side} position={[side * 0.133, -0.21, 0.039]} rotation={[0, side * 0.15, side * 0.21]}>
          <Cloth at={[0, 0, 0]} size={[0.133, 0.275, 0.287]} color={base} />
          <Cloth at={[0, -0.125, 0.151]} size={[0.135, 0.021, 0.015]} color={trim} />
        </group>
      ))}

      {(outfit === 'winter' || outfit === 'scarlet') && <NeckWrap color={scarf} trim={trim} plaid={outfit === 'winter'} />}
      {utility && (
        <>
          {outfit !== 'scarlet' && <NeckWrap color={scarf} trim={trim} />}
          <mesh position={[0, -0.073, 0]}>
            <cylinderGeometry args={[0.219, 0.224, 0.052, 10]} />
            <meshStandardMaterial color={outfit === 'scarlet' ? '#b86e48' : '#241f2a'} roughness={0.87} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 0.103, -0.061, 0.192]}>
              <Cloth at={[0, 0, 0]} size={[0.075, 0.084, 0.033]} color={pants} />
              <Cloth at={[0, 0.018, 0.021]} size={[0.077, 0.027, 0.018]} color={base} />
              <Cloth at={[0, 0.007, 0.034]} size={[0.023, 0.009, 0.010]} color={trim} glow={luminous} />
            </group>
          ))}
          {outfit === 'scarlet' ? [0.115, 0.159, 0.204].map((y) => (
            <Cloth key={y} at={[-0.049, y, 0.193]} size={[0.093, 0.016, 0.018]} color={trim} angle={-0.20} />
          )) : <Cloth at={[0.015, 0.102, 0.197]} size={[0.044, 0.38, 0.026]} color="#241e2a" angle={-0.76} />}
          <Button at={[0.01, -0.069, 0.237]} color={trim} size={0.022} />
          {standing && (
            <group position={[0.119, -0.045, -0.200]} rotation={[0.10, 0.14, 0.24]}>
              <Cloth at={[0, 0, 0]} size={[0.240, 0.67, 0.041]} color={outfit === 'scarlet' ? '#922e32' : base} angle={0.17} />
              <Cloth at={[0, -0.295, 0.024]} size={[0.24, 0.021, 0.011]} color={trim} angle={0.17} glow={luminous} />
            </group>
          )}
        </>
      )}
      {outfit === 'streamer' && (
        <>
          <mesh position={[0, 0.276, -0.017]} rotation={[Math.PI / 2, 0.12, 0]}>
            <torusGeometry args={[0.155, 0.045, 6, 14]} />
            <meshStandardMaterial color="#d5af9e" roughness={0.9} />
          </mesh>
          {[-0.091, 0.088].map((x) => <Cloth key={x} at={[x, 0.141, 0.173]} size={[0.014, 0.20, 0.014]} color="#eed2b6" />)}
          {[0.032, 0.058, 0.089, 0.062, 0.043].map((height, index) => (
            <Cloth key={index} at={[(index - 2) * 0.022, 0.05 + height / 2, 0.203]} size={[0.015, height, 0.014]} color={trim} glow />
          ))}
        </>
      )}
    </>
  );
}

export function SleeveTrim({ outfit }: { outfit: OutfitId }) {
  if (outfit === 'original') return null;
  const { trim } = OUTFITS[outfit];
  const textured = outfit === 'shadow' || outfit === 'neon' || outfit === 'streamer';
  return <>{[0.048, 0.026].map((y) => (
    <mesh key={y} position={[0, y, 0]}>
      <cylinderGeometry args={[0.060, 0.058, 0.012, 14]} />
      <meshStandardMaterial color={trim} roughness={0.8} emissive={textured ? trim : '#000000'} emissiveIntensity={textured ? 0.25 : 0} />
    </mesh>
  ))}</>;
}

export function ShoeDetails({ outfit, at }: { outfit: OutfitId; at: Point }) {
  if (outfit === 'original') return null;
  const casual = outfit === 'classic' || outfit === 'varsity' || outfit === 'winter' || outfit === 'streamer';
  const { trim } = OUTFITS[outfit];
  return (
    <group position={at}>
      <Cloth at={[0, -0.038, 0.015]} size={[0.151, 0.033, 0.224]} color={casual ? '#e7cdb1' : '#29232a'} />
      {[-0.013, 0.022, 0.057].map((z) => <Cloth key={z} at={[0, 0.061, z]} size={[0.090, 0.010, 0.012]} color={casual ? '#fae3c5' : trim} angle={z * 2} />)}
    </group>
  );
}

const HAIR_TUFTS: Record<HairStyleId, Point[]> = {
  parted: [[-0.072, 0.139, 0.184], [0.076, 0.167, 0.179], [0.132, 0.153, 0.129]],
  fluffy: [[-0.157, 0.173, 0.129], [-0.069, 0.221, 0.168], [0.018, 0.231, 0.174], [0.107, 0.228, 0.144], [0.158, 0.183, 0.121]],
  textured: [[-0.147, 0.141, 0.160], [-0.091, 0.172, 0.189], [-0.018, 0.139, 0.215], [0.06, 0.177, 0.197], [0.133, 0.156, 0.160]],
  wavy: [[-0.145, 0.132, 0.162], [-0.060, 0.159, 0.193], [0.021, 0.199, 0.186], [0.109, 0.187, 0.167]],
  short: [],
  neat: [[-0.125, 0.171, 0.135], [-0.056, 0.186, 0.142], [0.035, 0.203, 0.142], [0.130, 0.191, 0.115]],
  messy: [[-0.155, 0.143, 0.154], [-0.084, 0.212, 0.180], [-0.021, 0.122, 0.218], [0.074, 0.240, 0.130], [0.162, 0.151, 0.111]],
};

export function AvatarHair({ style, color, underHat, detailed }: { style: HairStyleId; color: string; underHat: boolean; detailed: boolean }) {
  const fluffy = style === 'fluffy';
  const short = style === 'short';
  const shape: ThreeElements['mesh']['scale'] = short ? [0.984, 0.75, 0.969] : [1, underHat ? 0.82 : 1, 1];
  const tuftSize = fluffy ? 0.090 : style === 'textured' ? 0.063 : 0.080;
  return (
    <>
      <mesh position={[0, short ? 0.076 : 0.051, -0.022]} scale={shape}>
        <sphereGeometry args={[0.246, detailed ? 26 : 14, detailed ? 16 : 10, 0, Math.PI * 2, 0, Math.PI * (short ? 0.54 : 0.62)]} />
        <meshStandardMaterial color={color} roughness={0.82} flatShading={!detailed} />
      </mesh>
      {HAIR_TUFTS[style].map(([x, y, z], index) => (
        <mesh key={index} position={[x, underHat ? Math.min(y, 0.132) : y, z]} rotation={[0.3, 0, Math.sin(index * 2.45 + 0.7) * 0.65]} scale={[style === 'wavy' ? 1.35 : 1, style === 'neat' || underHat ? 0.61 : 1, 0.87]}>
          <dodecahedronGeometry args={[tuftSize, detailed ? 1 : 0]} />
          <meshStandardMaterial color={color} roughness={0.83} flatShading={!detailed} />
        </mesh>
      ))}
      {style === 'wavy' && [-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.194, -0.033, -0.087]} rotation={[0.1, 0, side * 0.24]} scale={[0.7, 1.16, 0.88]}>
          <dodecahedronGeometry args={[0.088, detailed ? 1 : 0]} />
          <meshStandardMaterial color={color} roughness={0.83} flatShading={!detailed} />
        </mesh>
      ))}
    </>
  );
}

export function AvatarHat({ hat, color, trim }: { hat: HatId; color: string; trim: string }) {
  if (hat === 'none') return null;
  if (hat === 'headphones') {
    return (
      <>
        <mesh position={[0, 0.052, -0.013]}>
          <torusGeometry args={[0.252, 0.025, 7, 24, Math.PI]} />
          <meshStandardMaterial color="#302a37" roughness={0.58} />
        </mesh>
        {[-1, 1].map((side) => <group key={side} position={[side * 0.246, 0.010, 0]} rotation={[0, 0, Math.PI / 2]}>
          <mesh><cylinderGeometry args={[0.079, 0.081, 0.071, 12]} /><meshStandardMaterial color={color} roughness={0.57} /></mesh>
          <mesh position={[0, -side * 0.038, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.058, 0.009, 7, 16]} />
            <meshStandardMaterial color={trim} emissive={trim} emissiveIntensity={0.75} roughness={0.52} />
          </mesh>
        </group>)}
      </>
    );
  }
  if (hat === 'hood') {
    return (
      <group position={[0, 0.02, -0.075]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1.1, 0.9, 1.17]}>
          <sphereGeometry args={[0.265, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color={color} roughness={0.95} flatShading />
        </mesh>
        <mesh position={[0, 0.009, 0.151]} scale={[1.04, 1.14, 1]}>
          <torusGeometry args={[0.239, 0.027, 6, 18]} />
          <meshStandardMaterial color={trim} roughness={0.78} />
        </mesh>
      </group>
    );
  }
  if (hat === 'beret') {
    return (
      <group rotation={[0.02, 0, -0.23]} position={[0.016, 0.219, 0]}>
        <mesh scale={[1.18, 0.36, 0.93]}><sphereGeometry args={[0.24, 12, 8]} /><meshStandardMaterial color={color} roughness={0.94} flatShading /></mesh>
        <mesh position={[0.017, 0.083, -0.018]}><cylinderGeometry args={[0.017, 0.019, 0.047, 7]} /><meshStandardMaterial color={trim} roughness={0.84} /></mesh>
      </group>
    );
  }
  return (
    <group position={[0, hat === 'beanie' ? 0.105 : 0.145, -0.020]} rotation={[hat === 'cap' ? 0.05 : -0.07, 0, 0]}>
      {hat === 'bucket' ? (
        <>
          <mesh position={[0, 0.075, 0]}><cylinderGeometry args={[0.198, 0.239, 0.185, 14]} /><meshStandardMaterial color={color} roughness={0.88} flatShading /></mesh>
          <mesh position={[0, -0.036, 0]}><cylinderGeometry args={[0.242, 0.307, 0.061, 16]} /><meshStandardMaterial color={color} roughness={0.9} flatShading /></mesh>
          <mesh position={[0, 0.003, 0]}><cylinderGeometry args={[0.24, 0.242, 0.022, 14]} /><meshStandardMaterial color={trim} roughness={0.82} /></mesh>
        </>
      ) : (
        <>
          <mesh scale={[1, hat === 'cap' ? 0.72 : 0.98, 1]}>
            <sphereGeometry args={[0.251, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
            <meshStandardMaterial color={color} roughness={0.9} flatShading />
          </mesh>
          {hat === 'beanie' ? (
            <>
              <mesh position={[0, 0.004, 0]}><cylinderGeometry args={[0.257, 0.255, 0.063, 16]} /><meshStandardMaterial color={trim} roughness={0.92} flatShading /></mesh>
              <mesh position={[0, 0.257, 0]}><dodecahedronGeometry args={[0.061, 0]} /><meshStandardMaterial color={trim} roughness={0.92} flatShading /></mesh>
            </>
          ) : (
            <>
              <mesh position={[0, -0.016, 0.227]} rotation={[-0.13, 0, 0]} scale={[1.03, 0.105, 0.69]}><sphereGeometry args={[0.246, 14, 7]} /><meshStandardMaterial color={trim} roughness={0.8} flatShading /></mesh>
              <Cloth at={[0, 0.067, 0.228]} size={[0.083, 0.052, 0.018]} color={trim} />
            </>
          )}
        </>
      )}
    </group>
  );
}
