import { defineConfig } from '@fluixi/start/config';
import { nodeAdapter } from '@fluixi/start/adapter';

export default defineConfig({
  port: 3110,
  // React's files are named: they are .tsx like Fluixi's. .vue files are Vue's alone.
  frameworks: { react: 'src/react/**', vue: true },
  adapter: nodeAdapter,
});
