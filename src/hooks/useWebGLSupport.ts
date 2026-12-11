import { useEffect, useState } from 'react';
import { detectWebGLSupport } from '../utils/webgl';

export function useWebGLSupport(): boolean {
  const [supported, setSupported] = useState<boolean>(() => detectWebGLSupport());

  useEffect(() => {
    setSupported(detectWebGLSupport());
  }, []);

  return supported;
}
