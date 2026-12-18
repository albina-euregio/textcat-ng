import { bulletinTexts } from "./__fixtures__/bulletin";
import { Lang, LANGUAGES } from "./language";
import { buildAllTextcat } from "./textCatalogueParallel";
import { expect, it } from "vite-plus/test";

it("loads all satzkatalog languages via web workers", async () => {
  const { catalogs } = await buildAllTextcat(undefined);
  for (const lang of LANGUAGES) {
    expect(catalogs[lang].error, lang).toBeUndefined();
    expect(catalogs[lang].sentences.length, lang).toBeGreaterThan(100);
  }
});

it("translates a real bulletin to the published German text", async () => {
  const all = await buildAllTextcat(undefined);
  for (const text of bulletinTexts()) {
    const translations = all.translateAll(text.writtenText);
    expect(translations.de_AT, text.name).toBe(text.published.de_AT);
    for (const lang of LANGUAGES) {
      expect(translations[lang], `${text.name} ${lang}`).not.toMatch(
        /^⚠|undefined/,
      );
    }
  }
});

it("keeps German working if another language fails to load", async () => {
  const broken = "xx" as Lang; // no satzkatalog.XX.txt
  const all = await buildAllTextcat(undefined, ["de", broken]);
  expect(all.catalogs.de.error).toBeUndefined();
  expect(all.catalogs[broken].error).toBeTruthy();
  const [text] = bulletinTexts();
  const translations = all.translateAll(text.writtenText);
  expect(translations.de_AT).toBe(text.published.de_AT);
  expect(translations[broken]).toMatch(/^⚠/);
});
