import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

/** npm run lint (ESLint 9 flat config): Next's recommended rules, Core Web Vitals and TypeScript. */
const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // React Compiler rules from eslint-plugin-react-hooks 6. The app does not use the compiler (no reactCompiler in
    // next.config.ts) and leans on these patterns on purpose (reading the browser once after mount, effects that
    // reset local state), so they warn instead of failing the lint.
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
    },
  },
  { ignores: ['.next/**', 'node_modules/**', 'out/**', 'playwright-report/**', 'test-results/**', 'next-env.d.ts'] },
]

export default config
