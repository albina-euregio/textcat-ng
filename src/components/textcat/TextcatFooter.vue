<script setup lang="ts">
import { t } from "../../i18n";
import { readOnly } from "../state";

defineProps<{
  /** satzkatalog version, e.g. "satzkatalog-2027.4.0, 2026-12-18" */
  catalogVersion?: string;
}>();

const version = import.meta.env.VITE_GIT_VERSION;
</script>

<template>
  <footer>
    <hr />
    <ul class="inline">
      <li>
        <abbr :title="t('textcat-ng')">textcat-ng</abbr>
      </li>
      <li>
        {{ t("version") }}
        {{ version }}
      </li>
      <li v-if="catalogVersion">
        satzkatalog {{ catalogVersion.replace(/^satzkatalog-/, "") }}
      </li>
      <li>{{ t("tipp.scroll") }}</li>
      <li v-if="!readOnly">{{ t("tipp.move") }}</li>
      <li>
        <a
          href="https://gitlab.com/albina-euregio/textcat-ng"
          target="_blank"
          rel="noopener noreferrer"
        >
          gitlab.com/albina-euregio/textcat-ng
        </a>
      </li>
      <li>
        <a
          href="https://gitlab.com/albina-euregio/textcat-ng/-/blob/master/LICENSE"
          target="_blank"
          rel="noopener noreferrer"
        >
          GPL v3
        </a>
      </li>
      <slot />
    </ul>
  </footer>
</template>
