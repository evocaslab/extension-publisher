import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-vue"],
  // Without this, Vite's TypeScript transform resolves the root tsconfig's `extends` from the component's folder.
  vite: () => ({ tsconfig: "tsconfig.json" }),
  outDirTemplate: "{{browser}}-mv{{manifestVersion}}",
  manifest: {
    name: "Shelfkeeper",
    description: "Copies signed releases of your self-hosted tools from GitHub into Nextcloud folders.",
    permissions: ["storage", "alarms"],
    // Nothing is granted at install time; GitHub and the Nextcloud server are asked for when an entry needs them.
    optional_host_permissions: ["https://*/*"],
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'self'" },
  },
});
