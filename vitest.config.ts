import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// postgres: contrato com o banco real
// unit: lógica pura | integration: servidor real + sockets reais | regression: partidas gravadas e contratos | web: componentes
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', environment: 'node', include: ['packages/*/test/**/*.test.ts', 'apps/server/test/unit/**/*.test.ts'] } },
      { test: { name: 'integration', environment: 'node', include: ['apps/server/test/integration/**/*.test.ts'] } },
      // Precisa do banco do docker-compose.yml; fica fora do "npm test".
      { test: { name: 'postgres', environment: 'node', include: ['apps/server/test/postgres/**/*.test.ts'] } },
      { test: { name: 'regression', environment: 'node', include: ['apps/server/test/regression/**/*.test.ts'] } },
      { plugins: [react()], test: { name: 'web', environment: 'jsdom', include: ['apps/web/test/**/*.test.{ts,tsx}'], setupFiles: ['apps/web/test/setup.ts'] } },
    ],
  },
});
