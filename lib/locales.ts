import { genericEn, genericUk } from "@evocaslab/extension-kit/i18n";

export const en = {
  ...genericEn,
  "options.title": "Shelfkeeper",
  "options.intro": "One entry per tool. Each has its own Nextcloud folder.",
  "options.entry": "Entry {n}",
  "options.repository": "GitHub repository (owner/name)",
  "options.package": "Package name",
  "options.publicKey": "Public key (base64)",
  "options.folder": "Nextcloud folder address",
  "options.keep": "Versions to keep (1 to {max})",
  "options.languages": "Guide languages (comma separated)",
  "options.token": "GitHub token (read-only)",
  "options.remove": "Remove entry",
  "options.add": "Add entry",
  "options.sessionOnly": "Keep tokens only for this browser session",
  "options.save": "Save",
  "options.saved": "Saved.",
  "options.saveFailed": "Could not save.",
} as const;

export type Key = keyof typeof en;

export const uk: Readonly<Record<Key, string>> = {
  ...genericUk,
  "options.title": "Shelfkeeper",
  "options.intro": "Один запис на інструмент. Кожен має власну теку в Nextcloud.",
  "options.entry": "Запис {n}",
  "options.repository": "Репозиторій GitHub (власник/назва)",
  "options.package": "Назва пакета",
  "options.publicKey": "Публічний ключ (base64)",
  "options.folder": "Адреса теки Nextcloud",
  "options.keep": "Скільки версій зберігати (від 1 до {max})",
  "options.languages": "Мови посібника (через кому)",
  "options.token": "Токен GitHub (лише читання)",
  "options.remove": "Видалити запис",
  "options.add": "Додати запис",
  "options.sessionOnly": "Зберігати токени лише для цього сеансу браузера",
  "options.save": "Зберегти",
  "options.saved": "Збережено.",
  "options.saveFailed": "Не вдалося зберегти.",
};
