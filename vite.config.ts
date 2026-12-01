/// <reference types="vitest/config" />
import vue from '@vitejs/plugin-vue';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import { visualizer } from 'rollup-plugin-visualizer';

/** @type {import('vite').UserConfig} */
export default defineConfig({
  plugins: [
    vue(),
    dts({
      tsconfigPath: './tsconfig.build.json',
      processor: 'vue',
      bundleTypes: true,
      // fails the build when the generated declarations import a type by a node_modules path,
      // which does not resolve in a consumer's installation
      afterBuild: () => {
        const dist = resolve(import.meta.dirname, 'dist');
        const paths = readdirSync(dist, { recursive: true, encoding: 'utf-8' })
          .filter((file) => file.endsWith('.d.ts'))
          .flatMap((file) => readFileSync(resolve(dist, file), 'utf-8').match(/(?:from |import\()['"][^'"]*node_modules[^'"]*['"]/g) ?? []);
        if (paths.length) throw new Error(`declarations import from node_modules paths: ${paths.join(', ')}`);
      },
    }),
    visualizer({
      open: false,
      filename: 'coverage/stats.html',
      gzipSize: true,
      brotliSize: true,
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
      '~': resolve(import.meta.dirname, '../../node_modules'),
    },
    extensions: [
      '.js',
      '.mjs',
      '.ts',
    ],
  },
  build: {
    target: 'es2015',
    sourcemap: true,
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      formats: ['umd', 'es'],
      fileName: 'dynamicforms-vue-grid',
      name: 'dynamicforms-vue-grid.[name]',
    },
    rollupOptions: {
      external: [
        '@dynamicforms/translatable',
        '@dynamicforms/vue-forms',
        '@dynamicforms/vuetify-inputs',
        /^date-fns(\/.*)?$/,
        'lodash-es',
        'natural-orderby',
        'vue',
        'vue-cached-icon',
        /^vuetify\/.*/,
      ],
      output: {
        globals: (id: string) => id, // all external modules are currently not aliased to anything but their own names
      }
    }
  },
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
    coverage: {
      provider: 'v8',
      include: [
        'src/**/*'
      ],
      exclude: [
        // Pure re-export barrels, no logic to cover. src/index.ts also holds
        // DynamicFormsVueGrid.install()'s registration logic, so it stays out of this list.
        'src/table/index.ts',
        'src/table/helpers/index.ts',
        'src/table/cell-renderers/index.ts',
        // test helpers, run only by the specs
        'src/test-utils/**',
      ],
    },
    server: {
      deps: {
        inline: [/vuetify/]
      },
    },
    globals: true,
    environment: 'jsdom',
    setupFiles: ['vitest.setup.ts'],
  },
});
