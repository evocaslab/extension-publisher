<script setup lang="ts">
import { LANGUAGES, createTranslator, pickLocale } from "@evocaslab/extension-kit/i18n";
import { MODES, type Mode, startTheme } from "@evocaslab/extension-kit/theme";
import { onMounted, onUnmounted, ref } from "vue";

import { en, uk, type Key } from "../../lib/locales";
import { type Areas, MAX_KEEP, loadSettings, newEntry, saveSettings, type Settings } from "../../lib/settings";

const areas: Areas = { local: browser.storage.local, session: browser.storage.session };

const settings = ref<Settings>({ entries: [], sessionTokensOnly: false });
const message = ref("");

const LOCALE_KEY = "shelfkeeper.locale";
const supported = LANGUAGES.map((language) => language.code);
const locale = ref(pickLocale(supported, navigator.languages, localStorage.getItem(LOCALE_KEY)));
const t = createTranslator<Key>({ defaults: en, locales: { uk }, locale: () => locale.value });

const theme = startTheme({
  root: document.documentElement,
  media: matchMedia("(prefers-color-scheme: dark)"),
  storage: localStorage,
  key: "shelfkeeper.theme",
  events: globalThis,
});
const mode = ref<Mode>(theme.mode());
onUnmounted(theme.stop);

function setLocale(code: string): void {
  locale.value = code;
  localStorage.setItem(LOCALE_KEY, code);
  document.documentElement.lang = code;
}

function setMode(value: string): void {
  mode.value = value as Mode;
  theme.setMode(mode.value);
}

onMounted(async () => {
  document.documentElement.lang = locale.value;
  settings.value = await loadSettings(areas);
});

function add(): void {
  settings.value.entries.push(newEntry());
}

function remove(index: number): void {
  settings.value.entries.splice(index, 1);
}

function setLanguages(index: number, text: string): void {
  const entry = settings.value.entries[index];
  if (entry) {
    entry.languages = text
      .split(",")
      .map((code) => code.trim())
      .filter((code) => code !== "");
  }
}

async function save(): Promise<void> {
  try {
    await saveSettings(areas, settings.value);
    message.value = t("options.saved");
  } catch (error) {
    message.value = error instanceof Error ? error.message : t("options.saveFailed");
  }
}
</script>

<template>
  <main>
    <div class="settings-bar">
      <label for="theme-mode">
        {{ t("kit.theme") }}
        <select
          id="theme-mode"
          :value="mode"
          @change="setMode(($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="item in MODES"
            :key="item"
            :value="item"
          >
            {{ t(item === "system" ? "kit.themeSystem" : item === "light" ? "kit.themeLight" : "kit.themeDark") }}
          </option>
        </select>
      </label>
      <label for="language">
        {{ t("kit.language") }}
        <select
          id="language"
          :value="locale"
          @change="setLocale(($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="language in LANGUAGES"
            :key="language.code"
            :value="language.code"
          >
            {{ language.label }}
          </option>
        </select>
      </label>
    </div>
    <h1>{{ t("options.title") }}</h1>
    <p>{{ t("options.intro") }}</p>

    <fieldset
      v-for="(entry, index) in settings.entries"
      :key="index"
    >
      <legend>{{ t("options.entry", { n: index + 1 }) }}</legend>
      <label :for="`repository-${index}`">
        {{ t("options.repository") }}
        <input
          :id="`repository-${index}`"
          v-model="entry.repository"
          type="text"
        >
      </label>
      <label :for="`package-${index}`">
        {{ t("options.package") }}
        <input
          :id="`package-${index}`"
          v-model="entry.packageName"
          type="text"
        >
      </label>
      <label :for="`key-${index}`">
        {{ t("options.publicKey") }}
        <input
          :id="`key-${index}`"
          v-model="entry.publicKey"
          type="text"
        >
      </label>
      <label :for="`folder-${index}`">
        {{ t("options.folder") }}
        <input
          :id="`folder-${index}`"
          v-model="entry.folder"
          type="url"
        >
      </label>
      <label :for="`keep-${index}`">
        {{ t("options.keep", { max: MAX_KEEP }) }}
        <input
          :id="`keep-${index}`"
          v-model.number="entry.keep"
          type="number"
          min="1"
          :max="MAX_KEEP"
        >
      </label>
      <label :for="`languages-${index}`">
        {{ t("options.languages") }}
        <input
          :id="`languages-${index}`"
          type="text"
          :value="entry.languages.join(', ')"
          @input="setLanguages(index, ($event.target as HTMLInputElement).value)"
        >
      </label>
      <label :for="`token-${index}`">
        {{ t("options.token") }}
        <input
          :id="`token-${index}`"
          v-model="entry.token"
          type="password"
          autocomplete="off"
        >
      </label>
      <button
        type="button"
        @click="remove(index)"
      >
        {{ t("options.remove") }}
      </button>
    </fieldset>

    <p>
      <button
        type="button"
        @click="add"
      >
        {{ t("options.add") }}
      </button>
    </p>

    <p>
      <label for="session-only">
        <input
          id="session-only"
          v-model="settings.sessionTokensOnly"
          type="checkbox"
        >
        {{ t("options.sessionOnly") }}
      </label>
    </p>

    <p>
      <button
        type="button"
        @click="save"
      >
        {{ t("options.save") }}
      </button>
    </p>
    <p role="status">
      {{ message }}
    </p>
  </main>
</template>
