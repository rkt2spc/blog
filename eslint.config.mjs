import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettierRecommended from 'eslint-plugin-prettier/recommended'

export default defineConfig([
  js.configs.recommended,
  ...nextVitals,
  ...nextTs,
  prettierRecommended,
  {
    files: ['*.config.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Not a Next.js or React app: Hono turns its JSX into plain HTML
    files: ['analytics/**'],
    rules: {
      'react/jsx-key': 'off',
      '@next/next/no-head-element': 'off',
      '@next/next/no-img-element': 'off',
    },
  },
  globalIgnores([
    '.next/**',
    '**/.cloudflare/**',
    'out/**',
    'build/**',
    'public/**',
    'next-env.d.ts',
  ]),
])
