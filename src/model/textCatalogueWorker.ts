import type { Lang } from "./language";
import { buildTextcat, type TextCatalogue } from "./textCatalogue";

type Input = {
  dirHandle: FileSystemDirectoryHandle | undefined;
  lang: Lang;
};

export type Output = Partial<TextCatalogue> & { error?: string };

export interface BuildTextcatWorkerType extends Omit<
  Worker,
  "postMessage" | "onmessage"
> {
  postMessage(command: Input): void;
  onmessage: ((this: Worker, ev: MessageEvent<Output>) => void) | null;
}

self.onmessage = async (e: MessageEvent<Input>) => {
  console.debug("Worker got message", e.data);
  try {
    const catalogue = await buildTextcat(e.data.dirHandle, e.data.lang);
    postMessage(catalogue);
  } catch (error) {
    // always answer, otherwise the coordinator would wait forever
    console.error(error);
    postMessage({ error: String(error) } satisfies Output);
  }
};
