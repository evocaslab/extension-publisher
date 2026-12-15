// For tools that do not read .vue files themselves (the type-aware lint); vue-tsc reads the real component.
declare module "*.vue" {
  import type { DefineComponent } from "vue";

  const component: DefineComponent;
  export default component;
}
