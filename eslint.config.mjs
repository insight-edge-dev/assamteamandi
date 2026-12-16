import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default tseslint.config(
  {
    ignores: [
      '**/.cache/**',
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'tmp/**',
      '**/generated/**',
      '**/next-env.d.ts',
      // Vendored third-party agent skills (licences in .agents/licenses); not
      // application source, maintained upstream.
      '.agents/**',
      // Design references, owner artwork manifests and one-off asset
      // preparation scripts; not shipped and not application source.
      'design/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...nextVitals.map((config) => ({
    ...config,
    files: ['apps/{web,admin}/**/*.{js,mjs,ts,tsx}'],
  })),
  {
    files: ['apps/{web,admin}/**/*.{js,mjs,ts,tsx}'],
    settings: {
      next: { rootDir: ['apps/web/', 'apps/admin/'] },
      react: { version: '19.3.1' },
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
);
