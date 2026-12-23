import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: ['chrome120', 'safari16'], assetsInlineLimit: 0 } });
