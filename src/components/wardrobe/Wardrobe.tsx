import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { ArrowLeft, ArrowRight, Check, CircleOff, Gamepad2, GraduationCap, HardHat, RotateCcw, Scissors, Shirt, Snowflake, Sparkles, Tent, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getAvatarStyle, HAIR_COLORS, HAIR_STYLES, HATS, OUTFITS, type AvatarStyle, type HatId, type OutfitId } from '../../config/avatarStyles';
import { saveMyAvatarStyle } from '../../hooks/useRealtimeCampfire';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Member } from '../../types';
import { StylizedChibiCharacter } from '../characters/StylizedChibiCharacter';
import './wardrobe.css';

const OUTFIT_ICONS = {
  original: Tent, classic: Shirt, varsity: Shirt, winter: Snowflake, academy: GraduationCap,
  shadow: Sparkles, scarlet: Shirt, neon: Sparkles, streamer: Gamepad2,
};

const SECTIONS = [
  { key: 'outfit', label: 'Trang phục', Icon: Shirt },
  { key: 'hair', label: 'Tóc', Icon: Scissors },
  { key: 'hat', label: 'Mũ', Icon: HardHat },
] as const;

const ANGLES = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

function PreviewOrbit({ angle }: { angle: number }) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    const distance = 3.7;
    const yaw = ANGLES[(angle + ANGLES.length) % ANGLES.length];
    camera.position.set(distance * Math.sin(yaw), 1.49, distance * Math.cos(yaw));
    camera.lookAt(0, 0.84, 0);
  }, [angle, camera]);
  return (
    <OrbitControls target={[0, 0.84, 0]} enableZoom={false} enablePan={false} minPolarAngle={0.88} maxPolarAngle={1.60} enableDamping dampingFactor={0.09} />
  );
}

function PreviewLantern({ x }: { x: number }) {
  return (
    <group position={[x, 0.02, -0.22]}>
      <mesh position={[0, 0.094, 0]}><cylinderGeometry args={[0.038, 0.057, 0.19, 8]} /><meshStandardMaterial color="#73513b" roughness={0.93} /></mesh>
      <mesh position={[0, 0.216, 0]}><icosahedronGeometry args={[0.055, 1]} /><meshStandardMaterial color="#ffd48a" emissive="#ffb04c" emissiveIntensity={1.55} /></mesh>
    </group>
  );
}

function WardrobePreview({ member, style, webgl }: { member: Member; style: AvatarStyle; webgl: boolean }) {
  const [angle, setAngle] = useState(0);
  const reducedMotion = useUIStore((state) => state.reducedMotion);
  const quality = useUIStore((state) => state.graphicsQuality);
  const palette = OUTFITS[style.outfit];
  const previewMember = { ...member, avatar_config: { ...member.avatar_config, style } };

  return (
    <div className="wardrobe-preview">
      <div className="wardrobe-preview-art">
        {webgl ? (
          <Canvas dpr={[1, 1.4]} camera={{ fov: 35, near: 0.07, far: 20, position: [0, 1.49, 3.7] }} gl={{ alpha: true, antialias: true }}>
            <hemisphereLight args={['#f4dcc5', '#514c64', 2.13]} />
            <directionalLight position={[-3, 4, 4]} color="#ffd6ac" intensity={2.85} />
            <directionalLight position={[2, 2, -4]} color="#a2bdff" intensity={1.35} />
            <pointLight position={[-1.1, 0.3, 1]} color="#fcb46a" intensity={3.1} distance={3.6} />
            <mesh position={[0, -0.112, 0]}><cylinderGeometry args={[0.78, 0.88, 0.20, 12]} /><meshStandardMaterial color="#694739" roughness={0.88} flatShading /></mesh>
            <mesh position={[0, -0.018, 0]}><cylinderGeometry args={[0.73, 0.78, 0.048, 12]} /><meshStandardMaterial color="#a16c43" roughness={0.88} flatShading /></mesh>
            <mesh position={[0, -0.138, 0]}><cylinderGeometry args={[0.873, 0.887, 0.024, 12]} /><meshStandardMaterial color={palette.trim} emissive={palette.trim} emissiveIntensity={0.31} roughness={0.67} /></mesh>
            <mesh position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.46, 0.29, 1]}><circleGeometry args={[1, 28]} /><meshBasicMaterial color="#352521" transparent opacity={0.24} depthWrite={false} /></mesh>
            <PreviewLantern x={-0.61} />
            <PreviewLantern x={0.59} />
            <group position={[0, 0.012, 0]}>
              <StylizedChibiCharacter member={previewMember} seatAngle={0} targetLookAngle={null} isSpeaking={false} isArriving={false} latestReaction={null} quality={quality} reducedMotion={reducedMotion} standing />
            </group>
            <PreviewOrbit angle={angle} />
          </Canvas>
        ) : (
          <div className="wardrobe-preview-fallback" aria-label="Xem bảng màu nhân vật">
            <span style={{ background: style.hairColor }}><Scissors aria-hidden="true" /></span>
            <span style={{ background: palette.base }}><Shirt aria-hidden="true" /></span>
            <span style={{ background: palette.trim }}><HardHat aria-hidden="true" /></span>
          </div>
        )}
      </div>
      {webgl && (
        <div className="wardrobe-preview-controls" role="group" aria-label="Xoay nhân vật">
          <button type="button" title="Xoay trái" aria-label="Xoay trái" onClick={() => setAngle((view) => (view + 3) % 4)}><ArrowLeft size={17} /></button>
          <button type="button" title="Xem từ phía trước" aria-label="Xem từ phía trước" onClick={() => setAngle((view) => view + 4 - view % 4)}><RotateCcw size={16} /></button>
          <button type="button" title="Xoay phải" aria-label="Xoay phải" onClick={() => setAngle((view) => (view + 1) % 4)}><ArrowRight size={17} /></button>
        </div>
      )}
      <div className="wardrobe-preview-caption">
        <strong>{palette.label}</strong>
        <span>{palette.detail}</span>
      </div>
    </div>
  );
}

function OutfitPicker({ selected, onChange }: { selected: OutfitId; onChange: (id: OutfitId) => void }) {
  return (
    <div className="wardrobe-outfits" role="group" aria-label="Chọn bộ trang phục">
      {(Object.entries(OUTFITS) as [OutfitId, (typeof OUTFITS)[OutfitId]][]).map(([id, outfit]) => {
        const Icon = OUTFIT_ICONS[id];
        return (
          <button key={id} type="button" aria-pressed={selected === id} onClick={() => onChange(id)} className="wardrobe-outfit" title={outfit.detail}>
            <span className="wardrobe-outfit-illustration" style={{ background: `radial-gradient(ellipse at 50% 84%,${outfit.base},#1b2028 80%)`, color: outfit.trim }}><Icon size={28} aria-hidden="true" /></span>
            <span className="wardrobe-outfit-name">{outfit.label}</span>
            {selected === id && <Check className="wardrobe-selected" size={15} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

export function Wardrobe({ webgl, onClose }: { webgl: boolean; onClose: () => void }) {
  const member = useAuthStore((state) => state.currentMember);
  const [draft, setDraft] = useState<AvatarStyle>(() => getAvatarStyle(member?.avatar_config));
  const [section, setSection] = useState<(typeof SECTIONS)[number]['key']>('outfit');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = getAvatarStyle(member?.avatar_config);
  const dirty = draft.outfit !== saved.outfit || draft.hair !== saved.hair || draft.hairColor !== saved.hairColor || draft.hat !== saved.hat;

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  function change(patch: Partial<AvatarStyle>) {
    setDraft((current) => ({ ...current, ...patch }));
    setError('');
  }

  async function save() {
    if (saving || !dirty) return;
    setSaving(true);
    setError('');
    try {
      await saveMyAvatarStyle(draft);
      useUIStore.getState().showToast('Đã lưu phong cách nhân vật.');
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa lưu được phong cách.');
      setSaving(false);
    }
  }

  if (!member) return null;

  return (
    <dialog ref={dialog} className="wardrobe-dialog" aria-labelledby="wardrobe-title" onCancel={(event) => {
      event.preventDefault();
      if (!saving) onClose();
    }}>
      <header className="wardrobe-header">
        <div className="wardrobe-heading">
          <div className="wardrobe-leading-icon"><Shirt size={22} aria-hidden="true" /></div>
          <div><h2 id="wardrobe-title">Tủ đồ</h2><p>{member.full_name}</p></div>
        </div>
        <button type="button" className="wardrobe-close" aria-label="Đóng tủ đồ" disabled={saving} onClick={onClose}><X size={21} /></button>
      </header>

      <div className="wardrobe-content">
        <WardrobePreview member={member} style={draft} webgl={webgl} />
        <fieldset className="wardrobe-picker" disabled={saving}>
          <div className="wardrobe-tabs" role="group" aria-label="Hạng mục phong cách">
            {SECTIONS.map(({ key, label, Icon }) => (
              <button key={key} type="button" aria-pressed={section === key} onClick={() => setSection(key)}><Icon size={17} aria-hidden="true" />{label}</button>
            ))}
          </div>
          <div className="wardrobe-items" key={section}>
            {section === 'outfit' && <OutfitPicker selected={draft.outfit} onChange={(outfit) => change({ outfit })} />}
            {section === 'hair' && (
              <>
                <h3>Kiểu tóc</h3>
                <div className="wardrobe-options" role="group" aria-label="Kiểu tóc">
                  {(Object.keys(HAIR_STYLES) as AvatarStyle['hair'][]).map((hair) => (
                    <button type="button" key={hair} aria-pressed={draft.hair === hair} onClick={() => change({ hair })}>{HAIR_STYLES[hair]}{draft.hair === hair && <Check size={15} aria-hidden="true" />}</button>
                  ))}
                </div>
                <h3>Màu tóc</h3>
                <div className="wardrobe-colors" role="group" aria-label="Màu tóc">
                  {Object.entries(HAIR_COLORS).map(([color, label]) => (
                    <button key={color} type="button" title={label} aria-label={label} aria-pressed={draft.hairColor === color} style={{ background: color }} onClick={() => change({ hairColor: color })}>{draft.hairColor === color && <Check size={17} aria-hidden="true" />}</button>
                  ))}
                </div>
              </>
            )}
            {section === 'hat' && (
              <>
                <h3>Mũ và tai nghe</h3>
                <div className="wardrobe-options" role="group" aria-label="Mũ và tai nghe">
                  {(Object.keys(HATS) as HatId[]).map((hat) => (
                    <button key={hat} type="button" aria-pressed={draft.hat === hat} onClick={() => change({ hat })}>
                      {hat === 'none' && <CircleOff size={15} aria-hidden="true" />}{HATS[hat]}{draft.hat === hat && <Check size={15} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </fieldset>
      </div>
      <footer className="wardrobe-footer">
        {error && <p role="alert">{error}</p>}
        <div className="wardrobe-footer-actions">
          <button type="button" className="wardrobe-cancel" disabled={saving} onClick={onClose}>Hủy</button>
          <button type="button" className="wardrobe-save" disabled={saving || !dirty} onClick={() => void save()}><Check size={17} aria-hidden="true" />{saving ? 'Đang lưu…' : 'Lưu phong cách'}</button>
        </div>
      </footer>
    </dialog>
  );
}
