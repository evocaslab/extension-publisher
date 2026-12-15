<script setup lang="ts">
import { onMounted, ref } from "vue";

import { type Areas, MAX_KEEP, loadSettings, newEntry, saveSettings, type Settings } from "../../lib/settings";

const areas: Areas = { local: browser.storage.local, session: browser.storage.session };

const settings = ref<Settings>({ entries: [], sessionTokensOnly: false });
const message = ref("");

onMounted(async () => {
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
    message.value = "Saved.";
  } catch (error) {
    message.value = error instanceof Error ? error.message : "Could not save.";
  }
}
</script>

<template>
  <main>
    <h1>Shelfkeeper</h1>
    <p>One entry per tool. Each has its own Nextcloud folder.</p>

    <fieldset
      v-for="(entry, index) in settings.entries"
      :key="index"
    >
      <legend>Entry {{ index + 1 }}</legend>
      <label :for="`repository-${index}`">
        GitHub repository (owner/name)
        <input
          :id="`repository-${index}`"
          v-model="entry.repository"
          type="text"
        >
      </label>
      <label :for="`package-${index}`">
        Package name
        <input
          :id="`package-${index}`"
          v-model="entry.packageName"
          type="text"
        >
      </label>
      <label :for="`key-${index}`">
        Public key (base64)
        <input
          :id="`key-${index}`"
          v-model="entry.publicKey"
          type="text"
        >
      </label>
      <label :for="`folder-${index}`">
        Nextcloud folder address
        <input
          :id="`folder-${index}`"
          v-model="entry.folder"
          type="url"
        >
      </label>
      <label :for="`keep-${index}`">
        Versions to keep (1 to {{ MAX_KEEP }})
        <input
          :id="`keep-${index}`"
          v-model.number="entry.keep"
          type="number"
          min="1"
          :max="MAX_KEEP"
        >
      </label>
      <label :for="`languages-${index}`">
        Guide languages (comma separated)
        <input
          :id="`languages-${index}`"
          type="text"
          :value="entry.languages.join(', ')"
          @input="setLanguages(index, ($event.target as HTMLInputElement).value)"
        >
      </label>
      <label :for="`token-${index}`">
        GitHub token (read-only)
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
        Remove entry
      </button>
    </fieldset>

    <p>
      <button
        type="button"
        @click="add"
      >
        Add entry
      </button>
    </p>

    <p>
      <label for="session-only">
        <input
          id="session-only"
          v-model="settings.sessionTokensOnly"
          type="checkbox"
        >
        Keep tokens only for this browser session
      </label>
    </p>

    <p>
      <button
        type="button"
        @click="save"
      >
        Save
      </button>
    </p>
    <p role="status">
      {{ message }}
    </p>
  </main>
</template>
