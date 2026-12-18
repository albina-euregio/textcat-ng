import { IntlText, mergeIntlTexts } from "./intlText";
import { Lang, LanguageVariant } from "./language";
import {
  CurlyName,
  FULL_STOP,
  isPhrase,
  mapLineFragment,
  newPhraseLine,
  Phrase,
  REMOVE_ME_HEADER,
  serializePhrase,
  uniqueLineFragments,
} from "./phrase";
import {
  isSentence,
  Sentence,
  sentencePreview,
  serializeSentence,
} from "./sentence";
import { longestCommonPrefix } from "./util";
import {
  isJoker,
  Joker,
  newPhrase,
  WrittenPhrase,
  WrittenText,
} from "./writtenText";
import { t } from "../i18n";

export class UnknownLineError extends Error {
  constructor(line: number, context: string) {
    super(t("unknownLine", line, context));
  }
}

export class UnknownPhraseError extends Error {
  constructor(phrase: string) {
    super(t("unknownPhrase", phrase));
  }
}

export class IncompleteJokerError extends Error {
  constructor() {
    super(t("incompleteJoker"));
  }
}

export class CyclicPhraseError extends Error {
  constructor(curlyName: string) {
    super(`Cyclic or too deeply nested phrase {${curlyName}}`);
  }
}

/** maximum nesting of phrase references */
const MAX_DEPTH = 32;

/**
 * Guards the recursion over phrase references against cyclic or absurdly
 * deep references in a broken catalogue (which would otherwise hang or
 * overflow the stack). Uses the chain of ancestors so that cycles are cut
 * immediately instead of expanding exponentially until a depth limit.
 */
function isRecursionTooDeep(
  ancestors: readonly CurlyName[],
  curlyName: CurlyName,
): boolean {
  return ancestors.length > MAX_DEPTH || ancestors.includes(curlyName);
}

export enum SearchMode {
  PREFIX,
  WORDS,
}

export class TextCatalogue {
  public readonly lang: Lang;
  private data: Record<CurlyName, Phrase> = {};
  public sentences: Sentence[] = [];
  public sentencesHandle: FileSystemDirectoryHandle | undefined;
  public phrases: Phrase[] = [];
  public phrasesHandle: FileSystemDirectoryHandle | undefined;
  public readonly regions: Set<string> = new Set<string>();
  /** curly names defined more than once (the last definition wins) */
  public readonly duplicates: { curlyName: CurlyName; source?: string }[] = [];
  public lastModified?: string;
  /** content of satzkatalog.version.txt, e.g. "satzkatalog-2027.3.0, 2026-12-16" */
  public version?: string;
  /** set if this catalogue failed to load; the catalogue is empty then */
  public error?: string;

  constructor(lang: Lang) {
    this.lang = lang;
  }

  sentence(curlyName: CurlyName): Sentence | undefined {
    const sentence = this.data[curlyName];
    return isSentence(sentence) ? sentence : undefined;
  }

  searchSentences(query: string, mode = SearchMode.WORDS): Sentence[] {
    query = query.toLowerCase();
    if (mode === SearchMode.PREFIX) {
      return this.sentences.filter((s) => this.hasPrefix(s, query) === "");
    } else {
      const words = this.splitSearchText(query);
      return this.sentences.filter((s) =>
        words.every((word) => this.containsString(s, word)),
      );
    }
  }

  splitSearchText(searchText: string): string[] {
    return searchText.toLowerCase().split(/[\s.:,]+/g);
  }

  /**
   * Tests whether the given phrase starts with the given prefix
   * @param phrase the phrase to test
   * @param prefix the prefix to test
   * @returns false or the remaining prefix (after this phrase)
   */
  private hasPrefix(
    phrase: Phrase | undefined,
    prefix: string,
    ancestors: readonly CurlyName[] = [],
  ): false | string {
    if (phrase === undefined) return false;
    if (isRecursionTooDeep(ancestors, phrase.curlyName)) return false;
    ancestors = [...ancestors, phrase.curlyName];
    if (prefix.length === 0) return "";
    const PREFIX = prefix;
    const r = new Set<string>();
    LINES: for (const { lineFragments } of phrase.lines) {
      let prefix = PREFIX;
      for (const lineFragment of lineFragments ?? []) {
        if (prefix.length === 0) return "";
        const falseOrRemaining = mapLineFragment(
          lineFragment,
          (curlyName, curlyNameSuffix) => {
            const p = this.phrase(curlyName + curlyNameSuffix);
            return this.hasPrefix(p, prefix, ancestors);
            //TODO
          },
          (text) => {
            if (text === "[Empty]") return prefix;
            text = text.toLowerCase();
            const commonPrefix = longestCommonPrefix(text, prefix);
            if (text === commonPrefix) {
              return prefix.substring(commonPrefix.length).trim();
            } else if (prefix === commonPrefix) {
              return "";
            } else {
              return false;
            }
          },
        );
        if (falseOrRemaining === false) {
          continue LINES;
        } else {
          prefix = falseOrRemaining;
        }
      }
      r.add(prefix);
    }
    // return the shortest remaining prefix
    return r.size
      ? Array.from(r).reduce((p1, p2) => (p1.length < p2.length ? p1 : p2))
      : false;
  }

  /**
   * Tests whether the given phrase contains the given string
   * @param phrase the phrase to test
   * @param string the string to test
   * @returns whether the given phrase contains the given string
   */
  private containsString(
    phrase: Phrase | undefined,
    string: string,
    ancestors: readonly CurlyName[] = [],
  ): boolean {
    if (phrase === undefined) return false;
    if (isRecursionTooDeep(ancestors, phrase.curlyName)) return false;
    ancestors = [...ancestors, phrase.curlyName];
    if (phrase.header.toLowerCase().includes(string)) return true;
    return phrase.lines.some(({ lineFragments }) =>
      lineFragments?.some((lineFragment) =>
        mapLineFragment(
          lineFragment,
          (curlyName, curlyNameSuffix) => {
            const p = this.phrase(curlyName + curlyNameSuffix);
            return this.containsString(p, string, ancestors);
          },
          (text) => text.toLowerCase().includes(string),
        ),
      ),
    );
  }

  phrase(curlyName: CurlyName): Phrase | undefined {
    return this.data[curlyName];
  }

  remove(curlyName: CurlyName): this {
    this.sentences = this.sentences.filter((s) => s.curlyName !== curlyName);
    this.phrases = this.phrases.filter((p) => p.curlyName !== curlyName);
    delete this.data[curlyName];
    return this;
  }

  private define(current: Phrase, source?: string) {
    if (this.data[current.curlyName]) {
      this.duplicates.push({ curlyName: current.curlyName, source });
    }
    this.data[current.curlyName] = current;
  }

  parse(text: string, source?: string): this {
    let current: Sentence | Phrase | undefined;
    let currentRegion: string | undefined = undefined;
    text.split(/[\r\n]+/).forEach((line) => {
      // same normalization as build-textfiles.py of the satzkatalog:
      // strip byte order marks (e.g. from concatenated files), unwrap "Line: Begin: …"
      line = line
        .replace(/\uFEFF/g, "")
        .replace(/^Line: (Begin|End): /, "$1: ");
      if (!line.trim()) {
        return;
      }
      const colonIndex = line.indexOf(":");
      const key = line.substring(0, colonIndex).trim();
      const value = line.substring(colonIndex + 1).trim();
      switch (key) {
        case "ST_Header":
          current = {
            $type: "Sentence",
            header: value,
            curlyName: "",
            lines: [
              {
                line: "",
                lineFragments: [],
              },
            ],
          };
          break;
        case "ST_CurlyName":
          if (isSentence(current)) {
            current.curlyName = value;
            this.define(current, source);
          } else {
            console.warn("Ignoring", line);
          }
          break;
        case "PA_Pos":
          if (isSentence(current)) {
            // ignore PA_Pos
          } else {
            console.warn("Ignoring", line);
          }
          break;
        case "PA_PosGerman":
          if (isSentence(current)) {
            // ignore PA_PosGerman
          } else {
            console.warn("Ignoring", line);
          }
          break;
        case "RS_Header":
          current = {
            $type: "Phrase",
            header: value,
            curlyName: "",
            lines: [],
          };
          break;
        case "RS_CurlyName":
          if (isSentence(current)) {
            const line = current.lines[0];
            line.line = `${line.line} {${value}}`.trim();
            line.lineFragments?.push(`{${value}}`);
          } else if (isPhrase(current)) {
            current.curlyName = value;
            this.define(current, source);
          }
          break;
        case "Line":
          if (isPhrase(current)) {
            current.lines?.push(newPhraseLine(value, currentRegion));
          }
          break;
        case "Begin":
          currentRegion = value;
          this.regions.add(currentRegion);
          break;
        case "End":
          currentRegion = undefined;
          break;
        default:
          console.warn("Ignoring", line);
      }
    });
    this.phrases = Object.values(this.data)
      .filter(isPhrase)
      .sort((s1, s2) => s1.curlyName.localeCompare(s2.curlyName));
    this.sentences = Object.values(this.data)
      .filter(isSentence)
      .sort((s1, s2) => s1.header.localeCompare(s2.header));
    return this;
  }

  translateLineFragments(
    lineFragments?: string[],
    headerOrCurlyName: "header" | "curlyName" = "header",
  ): IntlText {
    if (!lineFragments || lineFragments.length === 0) return "";
    return mergeIntlTexts(
      lineFragments
        .filter((lineFragment) => lineFragment !== FULL_STOP)
        .map((lineFragment) =>
          mapLineFragment<string>(
            lineFragment,
            (curlyName, curlyNameSuffix) =>
              "{" +
              this.phrase(curlyName + curlyNameSuffix)?.[headerOrCurlyName] +
              "}",
            (text) => text,
          ),
        ),
    );
  }

  translate(writtenText: WrittenText): IntlText {
    if (!writtenText || writtenText.length === 0) return "";
    return mergeIntlTexts(
      writtenText.map((writtenPhrase) => this.translateSentence(writtenPhrase)),
    ).replace(/[.:]\s+\(--\)/g, "");
  }

  private translateSentence(writtenPhrase: WrittenPhrase): IntlText {
    return this.translatePhrase(writtenPhrase, "")
      .replace(/\[Empty\] /g, "")
      .replace(/ \[Empty\]/g, "")
      .replace(/\s+\(-\)/g, "")
      .replace(/\(-\)\s+/g, "")
      .replace(/^./, (s) => s.toLocaleUpperCase(this.lang));
  }

  private translateJoker(writtenPhrase: Joker): IntlText {
    const text = writtenPhrase.args[this.lang];
    if (!text) {
      throw new IncompleteJokerError();
    }
    return text;
  }

  translatePhrase(
    writtenPhrase: WrittenPhrase,
    curlyNameSuffix: string,
    ancestors: readonly CurlyName[] = [],
  ): IntlText {
    if (isJoker(writtenPhrase)) {
      return this.translateJoker(writtenPhrase);
    }
    const key = writtenPhrase.curlyName + curlyNameSuffix;
    if (isRecursionTooDeep(ancestors, key)) {
      throw new CyclicPhraseError(key);
    }
    ancestors = [...ancestors, key];

    const phrase = this.phrase(writtenPhrase.curlyName + curlyNameSuffix);
    if (!phrase) throw new UnknownPhraseError(writtenPhrase.curlyName);

    const lineFragments =
      phrase?.lines[writtenPhrase.line]?.lineFragments ??
      uniqueLineFragments(phrase) ??
      undefined;
    if (!lineFragments && writtenPhrase.line >= 0) {
      throw new UnknownLineError(writtenPhrase.line, writtenPhrase.curlyName);
    } else if (!lineFragments) {
      return `{⚠ ${this.phrase(writtenPhrase.curlyName)?.header ?? writtenPhrase.curlyName}}`;
    }

    return mergeIntlTexts(
      lineFragments.map((lineFragment) =>
        mapLineFragment(
          lineFragment,
          (curlyName, curlyNameSuffix) =>
            this.translatePhrase(
              writtenPhrase?.args?.[curlyName] ?? newPhrase(curlyName),
              curlyNameSuffix,
              ancestors,
            ),
          (text) => text,
        ),
      ),
    );
  }

  previewPhrase(
    writtenPhrase: WrittenPhrase,
    curlyNameSuffix: string,
    headerOrCurlyName: "header" | "curlyName" = "header",
  ): IntlText {
    if (isJoker(writtenPhrase)) {
      try {
        return this.translateJoker(writtenPhrase);
      } catch (e) {
        return `⚠ ${String(e)}`;
      }
    }
    const phrase = this.phrase(writtenPhrase.curlyName + curlyNameSuffix);
    if (!phrase) return "";
    try {
      const translation = this.translatePhrase(writtenPhrase, curlyNameSuffix);
      return isSentence(phrase)
        ? sentencePreview(phrase, this, translation, headerOrCurlyName)
        : translation;
    } catch {
      return isSentence(phrase)
        ? sentencePreview(phrase, this, undefined, headerOrCurlyName)
        : `{${phrase[headerOrCurlyName]}}: ⚠ `;
    }
  }

  updateLastModified(lastModifiedString: string | null) {
    if (!lastModifiedString) return;
    const lastModified = new Date(lastModifiedString)
      .toISOString()
      .slice(0, "2021-11-18".length);
    if (!this.lastModified || this.lastModified < lastModified) {
      this.lastModified = lastModified;
    }
  }
}

export async function buildTextcat(
  dirHandle: FileSystemDirectoryHandle | undefined,
  lang: Lang,
): Promise<TextCatalogue> {
  // awk '{print $0}' DE/Sentences/* DE/Ranges/* > assets/satzkatalog.DE.txt
  const catalog = new TextCatalogue(lang);
  try {
    console.time(`parse ${lang}`);
    if (dirHandle) {
      await buildFromDirectoryHandle(dirHandle);
    } else {
      await buildFromServer();
    }
    console.timeEnd(`parse ${lang}`);
    // e.g. an HTML error page or an empty/garbled file
    if (!catalog.sentences.length) throw "no sentences found";
  } catch (e) {
    throw new Error(`Failed to build textcat from ${lang}: ${String(e)}`);
  }
  return catalog;

  async function buildFromServer() {
    const file = `satzkatalog.${lang.toUpperCase()}.txt`;
    const [response, version] = await Promise.all([
      fetchServer(file),
      fetchVersion(),
    ]);
    if (!response.ok) throw `HTTP ${response.status} for ${response.url}`;
    const text = await response.text();
    catalog.parse(text);
    catalog.updateLastModified(response.headers.get("Last-Modified"));
    catalog.version = version;
  }

  function fetchServer(file: string): Promise<Response> {
    const headers = { "Cache-Control": "no-cache" };
    return fetch(import.meta.env.DEV ? `/assets/${file}` : `./${file}`, {
      headers,
    });
  }

  async function fetchVersion(): Promise<string | undefined> {
    try {
      const response = await fetchServer("satzkatalog.version.txt");
      // avoid an index.html fallback (dev server, SPA hosting)
      const contentType = response.headers.get("Content-Type") ?? "";
      if (!response.ok || !contentType.startsWith("text/plain")) return;
      return (await response.text()).trim() || undefined;
    } catch {
      return;
    }
  }

  async function buildFromDirectoryHandle(
    dirHandle: FileSystemDirectoryHandle,
  ) {
    const langDir = await dirHandle.getDirectoryHandle(lang.toUpperCase());
    catalog.phrasesHandle = await langDir.getDirectoryHandle("Ranges");
    catalog.sentencesHandle = await langDir.getDirectoryHandle("Sentences");
    for await (const fileHandle of allFiles()) {
      if (fileHandle.kind !== "file") continue;
      const file = await fileHandle.getFile();
      const text = await file.text();
      catalog.parse(text);
      catalog.updateLastModified(new Date(file.lastModified).toISOString());
    }
  }

  async function* allFiles(): AsyncGenerator<
    FileSystemDirectoryHandle | FileSystemFileHandle,
    void,
    undefined
  > {
    yield* catalog.phrasesHandle!.values();
    yield* catalog.sentencesHandle!.values();
  }
}

export type Translations = Record<LanguageVariant, IntlText>;

export class AllTextCatalogues {
  constructor(public readonly catalogs: Record<Lang, TextCatalogue>) {}
  translateAll(writtenText: WrittenText): Translations {
    console.time("translateAll");
    const translation = {} as Translations;
    Object.values(this.catalogs).forEach((catalog) => {
      const { lang } = catalog;
      if (catalog.error) {
        setTranslation(lang, `⚠ ${catalog.error}`);
        return;
      }
      try {
        setTranslation(lang, catalog.translate(writtenText));
      } catch (e) {
        console.warn(e);
        setTranslation(lang, `⚠ ${String(e)}`);
      }
    });
    console.timeEnd("translateAll");
    return translation;

    function setTranslation(lang: Lang, text: IntlText) {
      translation[lang] = text;
      if (lang === "de") {
        translation["de_AT"] = translateGerman(text);
        translation["de_CH"] = text;
      }
    }

    function translateGerman(translation: IntlText): IntlText {
      const mapping = {
        ausser: "außer",
        Ausser: "Außer",
        reissen: "reißen",
        Reissen: "Reißen",
        mitreiss: "mitreiß",
        Mitreiss: "Mitreiß",
        gross: "groß",
        Gross: "Groß",
        grösse: "größe",
        Grösse: "Größe",
        mässig: "mäßig",
        Mässig: "Mäßig",
        massnahmen: "maßnahmen",
        Massnahmen: "Maßnahmen",
        strassen: "straßen",
        Strassen: "Straßen",
        stossen: "stoßen",
        Stossen: "Stoßen",
        fuss: "fuß",
        Fuss: "Fuß",
        füsse: "füße",
        Füsse: "Füße",
      };
      const re = new RegExp(Object.keys(mapping).join("|"), "gi");
      return translation.replace(re, (s) => mapping[s as keyof typeof mapping]);
    }
  }

  async changePhrase(lang: Lang, phrase: Phrase): Promise<AllTextCatalogues> {
    const catalog = this.catalogs[lang];
    if (!catalog) return this;
    const phraseHandle = isSentence(phrase)
      ? catalog.sentencesHandle
      : catalog.phrasesHandle;
    if (!phraseHandle) return this;
    if (phrase.header == REMOVE_ME_HEADER) {
      await phraseHandle.removeEntry(`${phrase.curlyName}.txt`);
      return new AllTextCatalogues({
        ...this.catalogs,
        [lang]: catalog.remove(phrase.curlyName),
      });
    }
    const handle = await phraseHandle.getFileHandle(`${phrase.curlyName}.txt`, {
      create: true,
    });
    const writable = await handle.createWritable();
    const text = isSentence(phrase)
      ? serializeSentence(phrase)
      : serializePhrase(phrase);
    await writable.write(text);
    await writable.close();
    return new AllTextCatalogues({
      ...this.catalogs,
      [lang]: catalog.parse(text),
    });
  }
}
