import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { DynamicFormsVueGrid } from '../../../src';
import { CachedIcon } from 'vue-cached-icon';

import '@mdi/font/css/materialdesignicons.css'
import '@dynamicforms/vuetify-inputs/styles.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    // VitePress renders the pages on the server and hydrates them
    const vuetify = createVuetify({
      ssr: true,
      components,
      directives,
      theme: {
        defaultTheme: 'light'
      }
    })

    app.use(vuetify);
    app.use(DynamicFormsVueGrid, { registerComponents: true });
    app.component('CachedIcon', CachedIcon);
  },
} satisfies Theme
