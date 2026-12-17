<script setup lang="ts">
import { t } from "../i18n";
import { buildAllTextcat } from "../model/textCatalogueParallel";
import ArrowClockwise from "./bootstrap-icons/arrow-clockwise.vue";
import CheckSquare from "./bootstrap-icons/check-square.vue";
import Clipboard from "./bootstrap-icons/clipboard.vue";
import Copy from "./bootstrap-icons/copy.vue";
import FolderOpen from "./bootstrap-icons/folder2-open.vue";
import {
  catalog,
  catalogs,
  copyToClipboard,
  dirHandle,
  isClipboardEnabled,
  pasteSentenceFromClipboard,
  showTranslation,
  srcLang,
  textcatEditor,
  translations,
  writtenText,
} from "./state";
import { headerOrCurlyName } from "./state";
import TextcatEditor from "./textcat-editor/TextcatEditor.vue";
import LanguageSelect from "./textcat/LanguageSelect.vue";
import RegionSelect from "./textcat/RegionSelect.vue";
import TextComposer from "./textcat/TextComposer.vue";
import TextcatFooter from "./textcat/TextcatFooter.vue";
import TranslationCheckbox from "./textcat/TranslationCheckbox.vue";
import TranslationPreview from "./textcat/TranslationPreview.vue";
import { usePmData } from "./textcat/pmData";
import { get, set } from "idb-keyval";
import { watchEffect } from "vue";

async function reloadTextcat(userActivation = false) {
  if (!textcatEditor) {
    catalogs.value = await buildAllTextcat(undefined);
    return;
  }
  const handle = dirHandle.value;
  if (!handle) return;
  // permission on a handle restored from IndexedDB reverts to "prompt";
  // requestPermission requires a user gesture, so only prompt on click
  const options: FileSystemHandlePermissionDescriptor = { mode: "readwrite" };
  let permission = await handle.queryPermission(options);
  if (permission !== "granted" && userActivation) {
    permission = await handle.requestPermission(options);
  }
  if (permission !== "granted") {
    console.warn(`Permission for ${handle.name} is ${permission}`);
    return;
  }
  catalogs.value = await buildAllTextcat(handle);
}

watchEffect(() => {
  get<FileSystemDirectoryHandle | undefined>("dirHandle").then(
    (h) => (dirHandle.value = h),
  );
});

watchEffect(() => {
  reloadTextcat();
});

watchEffect(() => {
  document.documentElement.lang = srcLang.value;
});

async function openEditor() {
  dirHandle.value = await window.showDirectoryPicker({ mode: "readwrite" });
  set("dirHandle", dirHandle.value);
}

const { postPmData } = usePmData();
</script>

<template>
  <section>
    <button v-if="textcatEditor" @click="openEditor()">
      <FolderOpen /> {{ t("editor.open") }}
    </button>
    <button v-if="textcatEditor" @click="reloadTextcat(true)">
      <ArrowClockwise /> {{ t("editor.reload") }}
    </button>
    <div v-if="textcatEditor" class="ms-10" style="display: inline-block">
      <label>
        <input v-model="headerOrCurlyName" type="radio" value="header" />
        header
      </label>
      <label>
        <input v-model="headerOrCurlyName" type="radio" value="curlyName" />
        curlyName
      </label>
    </div>
    <h1 class="visually-hidden">textcat-ng</h1>

    <TextcatEditor v-if="textcatEditor && catalog && catalogs" />

    <TextComposer />

    <template v-if="showTranslation">
      <h2>{{ t("heading.translations") }}</h2>
      <TranslationPreview />
    </template>

    <button
      class="mt-10 primary"
      type="submit"
      @click="postPmData(writtenText, translations)"
    >
      <CheckSquare /> {{ t("translations.submit") }}
    </button>
    <button
      class="ms-10"
      :disabled="!isClipboardEnabled"
      :title="t('sentences.copy')"
      :aria-label="t('sentences.copy')"
      @click="copyToClipboard(writtenText)"
    >
      <Copy />
    </button>
    <button
      :disabled="!isClipboardEnabled"
      :title="t('sentences.paste')"
      :aria-label="t('sentences.paste')"
      @click="pasteSentenceFromClipboard(-1)"
    >
      <Clipboard />
    </button>

    <TextcatFooter>
      <li v-if="catalog?.version || catalog?.lastModified">
        satzkatalog {{ catalog.version ?? catalog.lastModified }}
      </li>
      <li><LanguageSelect /></li>
      <li><RegionSelect /></li>
      <li><TranslationCheckbox /></li>
    </TextcatFooter>
  </section>
</template>
