// Bundles the server (and the shared engine it imports) into dist/index.js.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: 'dist/index.js',
  sourcemap: true,
  packages: 'external',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
});
