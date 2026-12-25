import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // Trait tests play hundreds of possessions, which takes a while on slow CI machines
  test: { testTimeout: 20_000 },
});
