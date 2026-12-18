# textcat-ng

Webapp to compose avalanche bulletins and translate them to multiple languages.

![Screenshot](/uploads/1fa4ffe7f2f00798f9d3a8d8f5243925/Screenshot_2022-11-28_at_22-39-33_Avalanche.report.png)

## Deployment

The satzkatalog text files come from the npm package `@eaws/satzkatalog`,
which [satzkatalog](https://gitlab.com/eaws/satzkatalog) publishes to the
private GitLab npm registry for each `satzkatalog-x.y.z` tag. To update the
satzkatalog, bump `@eaws/satzkatalog` in `package.json`.

Installing requires read access to satzkatalog's package registry. Locally,
add a personal access token (scope `read_api`) to `~/.npmrc`:

```ini
//gitlab.com/api/v4/packages/npm/:_authToken=glpat-...
//gitlab.com/api/v4/projects/20468291/packages/npm/:_authToken=glpat-...
```

In GitLab CI, set `SATZKATALOG_NPM_TOKEN` to a deploy token of satzkatalog
(scope `read_package_registry`).

```sh
$ pnpm install
$ pnpm run build
$ find dist -name 'satzkatalog*'
dist/assets/satzkatalog.CA.txt
dist/assets/satzkatalog.DE.txt
dist/assets/satzkatalog.EN.txt
dist/assets/satzkatalog.ES.txt
dist/assets/satzkatalog.FR.txt
dist/assets/satzkatalog.IT.txt
dist/assets/satzkatalog.OC.txt
dist/assets/satzkatalog.SL.txt
dist/assets/satzkatalog.version.txt

# copy dist/ to webserver
```

## Sanity check of the satzkatalog

Find pitfalls in the satzkatalog text files (unknown references, duplicate curly names, `_NO` phrases
not matching their first part, line count/region/reference mismatches against DE, swapped lines,
untranslated lines, …) and breaking changes between two versions:

```sh
pnpm sanity-check ../satzkatalog
pnpm sanity-check '../satzkatalog#origin/main' '../satzkatalog#satzkatalog-2025.0.0'
```

`<dir>#<git-rev>` reads the given revision via `git archive`. With a second (old) version, only issues
introduced since then are listed (`--all` lists all). `--quiet` hides infos, `--json` emits JSON.
The command exits with 1 if errors are found.

## Enable DeepL translation for Joker sentences

Obtain a DeepL authentication key via https://www.deepl.com/pro-api, and configure `.env` with the following two environment variables:

```env
VITE_DEEPL_API=https://api-free.deepl.com/v2/translate
VITE_DEEPL_API_KEY=...:fx

```

## Translation

This project uses Transifex for its translations: https://app.transifex.com/albina-euregio/textcat-ng/dashboard/

## textcat-ng-editor

### Build and deploy

1. `pnpm build` (builds the editor to `dist/editor/`)
2. Copy resulting `dist/` to webserver

### Edit satzkatalog files

1. Clone [satzkatalog](https://gitlab.com/eaws/satzkatalog)
2. Open textcat-ng-editor in Chrome (or another chromium based browser)
3. Click on "Open satzkatalog/data" directory and select the data directory from your satzkatalog clone on your computer
4. Whenever your satzkatalog files change (e.g. after pulling changes through Git), you can press the "Reload satzkatalog" button to see the changes in textcat-ng-editor

## Author and License

- Author: Simon Legner ([simon04](https://gitlab.com/simon04))
- License: [GPL v3](https://www.gnu.org/licenses/gpl-3.0.en.html)
