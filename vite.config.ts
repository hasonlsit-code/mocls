import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { campfireLocalBackendPlugin } from './server/localDemoBackend';

export default defineConfig({
  plugins: [react(), campfireLocalBackendPlugin()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks: {
          'three-core': ['three'],
          'r3f-stack': ['@react-three/fiber', '@react-three/drei', '@react-three/postprocessing', 'postprocessing'],
          'ui-vendor': ['gsap', 'motion', 'lucide-react', 'zustand'],
        },
      },
    },
  },
});
