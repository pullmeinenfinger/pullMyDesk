import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['e2e/**/*.e2e.{ts,tsx}'],
    environment: 'node',
  },
});
