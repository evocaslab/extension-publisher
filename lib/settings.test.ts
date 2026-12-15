import { describe, expect, it } from "vitest";

import { type Area, type Areas, type Entry, loadSettings, newEntry, saveSettings, validateEntry } from "./settings";

function memoryArea(): Area & { data: Record<string, unknown> } {
  const data: Record<string, unknown> = {};
  return {
    data,
    get: (key) => Promise.resolve(key in data ? { [key]: data[key] } : {}),
    set: (items) => {
      Object.assign(data, items);
      return Promise.resolve();
    },
    remove: (key) => {
      Reflect.deleteProperty(data, key);
      return Promise.resolve();
    },
  };
}

function areas(): { local: ReturnType<typeof memoryArea>; session: ReturnType<typeof memoryArea> } & Areas {
  return { local: memoryArea(), session: memoryArea() };
}

const valid: Entry = {
  repository: "example-org/example-tool",
  packageName: "merge-reports",
  publicKey: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=",
  folder: "https://cloud.example.com/remote.php/dav/files/me/Extensions/merge-reports",
  keep: 3,
  languages: ["en", "uk"],
  token: "github_pat_example",
};

describe("settings", () => {
  it("saves one entry and loads it back", async () => {
    const store = areas();
    await saveSettings(store, { entries: [valid], sessionTokensOnly: false });
    expect(await loadSettings(store)).toEqual({ entries: [valid], sessionTokensOnly: false });
  });

  it("refuses keep above 3, and writes nothing", async () => {
    const store = areas();
    const entry = { ...valid, keep: 4 };
    expect(validateEntry(entry)).toEqual(["Keep must be a whole number from 1 to 3."]);
    await expect(saveSettings(store, { entries: [entry], sessionTokensOnly: false })).rejects.toThrow(/Keep must be/);
    expect(store.local.data).toEqual({});
  });

  it("refuses keep below 1 and a fraction", () => {
    expect(validateEntry({ ...valid, keep: 0 })).toHaveLength(1);
    expect(validateEntry({ ...valid, keep: 1.5 })).toHaveLength(1);
  });

  it("accepts a valid entry and refuses an empty one", () => {
    expect(validateEntry(valid)).toEqual([]);
    expect(validateEntry(newEntry()).length).toBeGreaterThan(3);
  });

  it("keeps tokens out of the entries, in memory only when asked", async () => {
    const store = areas();
    await saveSettings(store, { entries: [valid], sessionTokensOnly: true });
    expect(JSON.stringify(store.local.data)).not.toContain(valid.token);
    expect(store.session.data).toEqual({ tokens: [valid.token] });
    expect((await loadSettings(store)).entries[0]?.token).toBe(valid.token);
  });

  it("moves tokens off the disk when the switch is turned on", async () => {
    const store = areas();
    await saveSettings(store, { entries: [valid], sessionTokensOnly: false });
    expect(store.local.data.tokens).toEqual([valid.token]);
    await saveSettings(store, { entries: [valid], sessionTokensOnly: true });
    expect(store.local.data.tokens).toBeUndefined();
    expect(store.session.data.tokens).toEqual([valid.token]);
  });

  it("loads defaults from empty storage", async () => {
    expect(await loadSettings(areas())).toEqual({ entries: [], sessionTokensOnly: false });
  });
});
