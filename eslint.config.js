// The strictest presets of typescript-eslint, Vue's recommended rules and the accessibility rules; no rule is turned
// off and the source holds no suppression comment.
import js from "@eslint/js";
import pluginVue from "eslint-plugin-vue";
import a11y from "eslint-plugin-vuejs-accessibility";
import globals from "globals";
import tseslint from "typescript-eslint";

import autoImports from "./.wxt/eslint-auto-imports.mjs";

export default tseslint.config(
  { ignores: [".output/", ".wxt/", "node_modules/", "spike/", ".worktrees/", ".claude/"] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  pluginVue.configs["flat/recommended-error"],
  a11y.configs["flat/recommended"],
  autoImports,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: [".vue"],
        parser: tseslint.parser,
      },
    },
    linterOptions: { reportUnusedDisableDirectives: "error", noInlineConfig: true },
  },
  { files: ["**/*.vue"], languageOptions: { parser: pluginVue.parser } },
  {
    files: ["**/*.js", "**/*.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
