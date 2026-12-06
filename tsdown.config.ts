import { defineConfig, type UserConfig } from 'tsdown';

const config: UserConfig = defineConfig({
    entry: { cli: 'src/cli/main.ts', index: 'src/index.ts' },
    format: 'esm',
    platform: 'node',
    target: 'node22.12',
    // Types for the API only; the CLI entry exports nothing.
    dts: true,
    sourcemap: false,
    clean: true,
    treeshake: true,
    publint: false,
    fixedExtension: false,
});

export default config;
