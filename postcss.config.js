import { fileURLToPath } from 'node:url';

// Vuetify's top-level layers, in Vuetify's order. Declared before the library's layer, so the order holds whether the
// library's styles load before or after Vuetify's.
const VUETIFY_LAYERS = 'vuetify-core, vuetify-components, vuetify-overrides, vuetify-utilities, vuetify-final';

// above Vuetify's component styles, below its utility classes: a utility class on the grid wins
const LIBRARY_LAYER = 'vuetify-overrides.dynamicforms-vue-grid';

const SRC = fileURLToPath(new URL('./src/', import.meta.url));

/** puts every stylesheet of src/ (CSS files and SFC style blocks) into the library's cascade layer */
export function libraryLayer() {
  return {
    postcssPlugin: 'dynamicforms-library-layer',
    Once(root, { AtRule }) {
      if (!root.source?.input.file?.startsWith(SRC) || !root.nodes.length) return;
      const layer = new AtRule({ name: 'layer', params: LIBRARY_LAYER });
      layer.append(root.nodes.slice());
      root.append(new AtRule({ name: 'layer', params: VUETIFY_LAYERS }), layer);
    },
  };
}
libraryLayer.postcss = true;

export default { plugins: [libraryLayer()] };
