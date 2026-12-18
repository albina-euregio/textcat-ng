export type IntlText = string;

export function mergeIntlText(text1: IntlText, text2: IntlText): IntlText {
  return `${text1} ${text2}`;
}

/**
 * Merges the given texts, skipping empty texts. Returns an empty text for
 * no texts, e.g. for an empty line `Line: ` of a satzkatalog translation.
 */
export function mergeIntlTexts(texts: IntlText[]): IntlText {
  const nonEmpty = texts.filter((text) => text !== "");
  return nonEmpty.length ? nonEmpty.reduce(mergeIntlText) : "";
}
