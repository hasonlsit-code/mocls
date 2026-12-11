import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import type { GraphicsQuality } from '../../types';

interface PostProcessingEffectsProps {
  quality: GraphicsQuality;
}

export function PostProcessingEffects({ quality }: PostProcessingEffectsProps) {
  if (quality === 'low') {
    return null;
  }

  return (
    <EffectComposer multisampling={quality === 'high' ? 4 : 0}>
      <Bloom
        intensity={quality === 'high' ? 0.52 : 0.38}
        luminanceThreshold={0.78}
        luminanceSmoothing={0.4}
        mipmapBlur
      />
      <Vignette eskil={false} offset={0.2} darkness={0.52} />
    </EffectComposer>
  );
}
