import { expectLocaleParity } from "@evocaslab/extension-kit/i18n";
import { expect, it } from "vitest";

import { en, uk } from "./locales";

it("says the same things in both languages", () => {
  expect(() => {
    expectLocaleParity(en, { uk });
  }).not.toThrow();
});
