import { defineConfig } from 'vitest/config';

// Tests must never point at the live database, whatever the build machine's settings are.
process.env.VITE_SUPABASE_URL = 'https://dummy.supabase.co';
process.env.VITE_SUPABASE_ANON_KEY = 'dummy';

export default defineConfig({ test: { environment: 'node', include: ['src/**/*.test.ts'] } });
