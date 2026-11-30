import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import vuetify from 'vite-plugin-vuetify';
import { defineConfig, postcssIsolateStyles } from 'vitepress';

import { libraryLayer } from '../../postcss.config.js';

// every vuetify/components/<Name> entry point
const vuetifyComponentsDir = join(dirname(createRequire(import.meta.url).resolve('vuetify')), 'components');
const vuetifyComponentEntries = readdirSync(vuetifyComponentsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `vuetify/components/${entry.name}`);

export default defineConfig({
  title: 'DynamicForms Vue Grid',
  description: 'Vue 3 data grid with responsive row layouts: picks the layout that fits the container, from table line to multi-line card. Virtual scroll, sort, filter.',
  srcExclude: ['readme.md'],
  transformHead({ pageData, siteConfig }) {
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '.html');
    return [['link', { rel: 'canonical', href: `https://docs.velis.si${siteConfig.site.base}${path}` }]];
  },
  themeConfig: {
    logo: '/logo.png',
    nav: [
      { text: 'Home', link: '/' },
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Reference', link: '/reference/index' },
      { text: 'Examples', link: '/examples/index' },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Getting Started',
          items: [
            { text: 'Installation', link: '/guide/getting-started#installation' },
            { text: 'Basic Usage', link: '/guide/getting-started#basic-usage' },
            { text: 'Cookbook', link: '/guide/cookbook' },
            { text: 'Accessibility', link: '/guide/accessibility' },
          ]
        },
        {
          text: 'Changelog',
          items: [
            { text: 'Changelog', link: '/guide/changelog' },
            { text: 'Migration guide', link: '/guide/migration' },
          ]
        }
      ],
      '/reference/': [
        {
          text: 'Reference',
          items: [
            { text: 'Overview', link: '/reference/index' },
            { text: '<DfGrid> Component', link: '/reference/df-grid' },
            { text: 'Column Definitions', link: '/reference/columns' },
            { text: 'Sorting', link: '/reference/sorting' },
            { text: 'Filtering', link: '/reference/filtering' },
            { text: 'Selection', link: '/reference/selection' },
            { text: 'Cell Renderers', link: '/reference/renderers' },
          ]
        }
      ],
      '/examples/': [
        {
          text: 'Examples',
          items: [
            { text: 'Full-featured Demo',              link: '/examples/table' },
            { text: 'Server-side Sorting & Filtering', link: '/examples/server-side' },
            { text: 'Cell Renderers',                  link: '/examples/renderers' },
            { text: 'Built-in Renderers',              link: '/examples/built-in-renderers' },
            { text: 'Incoming Records Indicator',      link: '/examples/incoming' },
            { text: 'Accessibility',                   link: '/examples/a11y' },
          ]
        }
      ]
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/dynamicforms/vue-grid' }
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2025 Jure Erznožnik'
    }
  },
  vite: {
    plugins: [vuetify()],
    css: {
      postcss: {
        plugins: [
          // the grid's styles are layered as in the published stylesheet
          libraryLayer(),
          // a demo renders as in an application: the page's styles (.vp-doc, not layered, and the base reset) do not
          // reach inside it or the overlays it opens
          postcssIsolateStyles({
            prefix: ':not(:where(.demo-container, .demo-container *, .v-overlay-container, .v-overlay-container *))',
          }),
        ],
      },
    },
    optimizeDeps: {
      // all of Vuetify in one pre-bundle: a module served outside it has its own overlay stack in dev, and a menu
      // opened in a dialog then renders behind the dialog
      include: ['vuetify', 'vuetify/components', 'vuetify/directives', ...vuetifyComponentEntries],
    },
    ssr: {
      noExternal: [
        /vuetify/,
        'vue-cached-icon',
      ],
    }
  },
});

