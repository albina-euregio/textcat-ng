import type { LanguageVariant } from "../language";
import type { WrittenText } from "../writtenText";
import bulletins from "./bulletin-2026-12-17-AT-07.json";

export interface BulletinText {
  /** e.g. "c42c984e avActivityComment" */
  name: string;
  writtenText: WrittenText;
  /** the published texts, keyed by language variant */
  published: Partial<Record<LanguageVariant, string>>;
}

/**
 * Realistic texts from https://beta.lawinen.report/bulletins/2026-12-17/AT-07.json
 * (Tyrol, published with satzkatalog 2027.3.0). Tyrol publishes de_AT as "de".
 */
export function bulletinTexts(): BulletinText[] {
  return bulletins.flatMap((bulletin) =>
    Object.entries(bulletin)
      .filter(([key]) => key.endsWith("Textcat"))
      .map(([key, textcat]) => {
        const field = key.replace(/Textcat$/, "") as keyof typeof bulletin;
        const { de, ...published } = bulletin[field] as Record<string, string>;
        return {
          name: `${bulletin.id.slice(0, 8)} ${String(field)}`,
          writtenText: JSON.parse(textcat as string) as WrittenText,
          published: { ...published, de_AT: de },
        };
      }),
  );
}
