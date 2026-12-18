import { type Lang, LANGUAGES } from "./language";
import { AllTextCatalogues, TextCatalogue } from "./textCatalogue";
import type { BuildTextcatWorkerType } from "./textCatalogueWorker";
import BuildTextcatWorker from "./textCatalogueWorker?worker";

/** time after which a language that has not finished loading is given up */
const TIMEOUT_MS = 60_000;

/**
 * Builds the catalogues of all languages in parallel.
 *
 * Never rejects: a language that fails to load (missing or broken file)
 * yields an empty catalogue with {@link TextCatalogue.error} set,
 * so that the remaining languages (most importantly German) keep working.
 */
export async function buildAllTextcat(
  dirHandle: FileSystemDirectoryHandle | undefined,
  languages: readonly Lang[] = LANGUAGES,
): Promise<AllTextCatalogues> {
  const catalogues = Object.fromEntries(
    await Promise.all(languages.map((lang) => buildTextcat(lang))),
  ) as Record<Lang, TextCatalogue>;
  return new AllTextCatalogues(catalogues);

  function buildTextcat(lang: Lang): Promise<[Lang, TextCatalogue]> {
    return new Promise((resolve) => {
      const worker: BuildTextcatWorkerType = new BuildTextcatWorker();
      const timeout = setTimeout(
        () => fail(`Timeout loading textcat for ${lang}`),
        TIMEOUT_MS,
      );
      function done(data: Partial<TextCatalogue>) {
        clearTimeout(timeout);
        worker.terminate();
        const catalogue = new TextCatalogue(lang);
        Object.assign(catalogue, data);
        if (catalogue.error) console.error(catalogue.error);
        resolve([lang, catalogue]);
      }
      function fail(error: unknown) {
        done({ error: String(error) });
      }
      worker.onerror = (e) => {
        e.preventDefault();
        fail(e.message || `Failed to build textcat for ${lang}`);
      };
      worker.onmessage = (e) => {
        console.debug("Coordinator got message", e.data);
        done(e.data);
      };
      worker.postMessage({ dirHandle, lang });
    });
  }
}
