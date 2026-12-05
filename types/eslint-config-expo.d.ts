// eslint-config-expo ships no types for its flat config.
declare module 'eslint-config-expo/flat.js' {
  import type { Linter } from 'eslint';

  const config: Linter.Config[];
  export default config;
}
