/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { bulletinTexts } from "./__fixtures__/bulletin";
import { Lang } from "./language";
import { AllTextCatalogues, TextCatalogue } from "./textCatalogue";
import { beforeAll, describe, expect, it } from "vite-plus/test";

const LANGS: Lang[] = ["de", "en", "fr", "it", "es", "ca", "oc", "sl"];
const satzkatalog = dirname(
  createRequire(import.meta.url).resolve("@eaws/satzkatalog/package.json"),
);

let catalogs: AllTextCatalogues;
beforeAll(() => {
  catalogs = new AllTextCatalogues(
    Object.fromEntries(
      LANGS.map((lang) => [
        lang,
        new TextCatalogue(lang).parse(
          readFileSync(
            join(satzkatalog, `satzkatalog.${lang.toUpperCase()}.txt`),
            "utf8",
          ),
        ),
      ]),
    ) as Record<Lang, TextCatalogue>,
  );
});

describe.each(bulletinTexts())("bulletin $name", (text) => {
  it("translates to the published German text", () => {
    const translations = catalogs.translateAll(text.writtenText);
    expect(translations.de_AT).toBe(text.published.de_AT);
  });

  it.each(LANGS)("translates to %s without error", (lang) => {
    const translation = catalogs.translateAll(text.writtenText)[lang];
    expect(translation).toBeTruthy();
    // a failure of the whole text (e.g. a crash) – placeholders such as
    // "{⚠ von_Anfangs}" stem from satzkatalog data bugs and are tolerated
    expect(translation).not.toMatch(/^⚠|undefined/);
  });
});
