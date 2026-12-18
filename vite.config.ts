import vue from "@vitejs/plugin-vue";
import { execSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { defineConfig, type Plugin } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

function git(command: string): string {
  return execSync(`git ${command}`, { encoding: "utf8" }).trim();
}

/**
 * Provides the text files of the npm package @eaws/satzkatalog
 * (satzkatalog.*.txt, published by https://gitlab.com/eaws/satzkatalog)
 * as assets/satzkatalog.*.txt – served in dev, emitted on build.
 */
function satzkatalog(): Plugin {
  const dir = path.dirname(
    createRequire(import.meta.url).resolve("@eaws/satzkatalog/package.json"),
  );
  const files = fs
    .readdirSync(dir)
    .filter((file) => /^satzkatalog\..+\.txt$/.test(file));
  return {
    name: "satzkatalog",
    configureServer(server) {
      server.middlewares.use("/assets/", (req, res, next) => {
        const file = req.url?.slice(1).split("?")[0];
        if (!file || !files.includes(file)) return next();
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(fs.readFileSync(path.join(dir, file)));
      });
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({
          type: "asset",
          fileName: `assets/${file}`,
          source: fs.readFileSync(path.join(dir, file)),
        });
      }
    },
  };
}

process.env.VITE_TEXTCAT_EDITOR ??= "0";
process.env.VITE_GIT_VERSION = [
  git("describe --always"),
  git("log -1 --format=%ad --date=short"),
].join(", ");

// https://vitejs.dev/config/
export default defineConfig({
  base: "./",
  build: { sourcemap: true },
  plugins: [vue(), satzkatalog()],
  staged: {
    "*": "vp fmt",
    "*.{js,jsx,ts,tsx}": "vp check --fix",
    "*.vue": "eslint --fix",
  },
  fmt: {
    ignorePatterns: ["pnpm-lock.yaml"],
    printWidth: 80,
  },
  lint: { options: { typeAware: true, typeCheck: true } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.browser.test.ts"],
        },
      },
      {
        // real browser: web workers, fetch of the satzkatalog assets
        extends: true,
        test: {
          name: "browser",
          include: ["src/**/*.browser.test.ts"],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
