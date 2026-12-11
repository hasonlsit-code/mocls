import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { campfireLocalBackendPlugin } from './server/localDemoBackend';
import news from './api/campfire-news';
import hanoiWeather from './api/hanoi-weather';

function serveBulletin(): Plugin {
  const handlers = new Map([['/api/campfire-news', news], ['/api/hanoi-weather', hanoiWeather]]);
  const attach = ({ middlewares }: { middlewares: Connect.Server }) => {
    middlewares.use(async (request, response, next) => {
      const url = new URL(request.url ?? '/', 'http://localhost');
      const handler = handlers.get(url.pathname);
      if (!handler) return next();
      try {
        const result = await handler.fetch(new Request(url, { method: request.method }));
        response.statusCode = result.status;
        result.headers.forEach((value, name) => response.setHeader(name, value));
        response.end(await result.text());
      } catch (error) { next(error); }
    });
  };
  return { name: 'campfire-bulletin', configureServer: attach, configurePreviewServer: attach };
}

export default defineConfig({
  envPrefix: ['VITE_', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'],
  plugins: [react(), campfireLocalBackendPlugin(), serveBulletin()],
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
