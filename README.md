# textcat-ng

Webapp to compose avalanche bulletins and translate them to multiple languages.

![Screenshot](/uploads/1fa4ffe7f2f00798f9d3a8d8f5243925/Screenshot_2022-11-28_at_22-39-33_Avalanche.report.png)

## Development setup

Requirements: Node.js (CI uses Node 26) and pnpm in the version pinned as
`packageManager` in `package.json`, e.g. `npm install --global pnpm@12.9.1`.

The satzkatalog text files come from the npm package `@eaws/satzkatalog`.
[satzkatalog](https://gitlab.com/eaws/satzkatalog) (private) publishes it to
its GitLab npm registry for each `satzkatalog-x.y.z` tag. Installing it
requires:

1. Access to [eaws/satzkatalog](https://gitlab.com/eaws/satzkatalog) (at least
   Reporter).
2. A [personal access token](https://gitlab.com/-/user_settings/personal_access_tokens?name=npm-registry&scopes=read_api)
   with scope `read_api`, configured in your user npmrc (`~/.npmrc`, or the
   file `$NPM_CONFIG_USERCONFIG` points to; never in the project's `.npmrc`)
   for both endpoints: package metadata comes from the instance-level
   endpoint, tarballs from satzkatalog's project-level endpoint (project ID
   20468291):

   ```ini
   //gitlab.com/api/v4/packages/npm/:_authToken=glpat-...
   //gitlab.com/api/v4/projects/20468291/packages/npm/:_authToken=glpat-...
   ```

   Check with `pnpm view @eaws/satzkatalog version`.

Then:

```sh
pnpm install
pnpm dev          # textcat-ng on http://localhost:5173/
pnpm dev-editor   # textcat-ng-editor on http://localhost:5173/
pnpm test
pnpm lint
pnpm build        # textcat-ng to dist/, textcat-ng-editor to dist/editor/
```

A Vite plugin (`vite.config.ts`) serves `satzkatalog.*.txt` and
`satzkatalog.version.txt` from `node_modules/@eaws/satzkatalog/` at `/assets/`
in dev and emits them to `dist/assets/` and `dist/editor/assets/` on build.

To update the satzkatalog, bump `@eaws/satzkatalog` in `package.json` and run
`pnpm install`. To try unreleased satzkatalog changes, use textcat-ng-editor
with your local satzkatalog clone (see below).

### Configuration

Build-time settings are `VITE_*` variables in `.env` (see
`src/vite-env.d.ts`). Override them locally in `.env.local` (not committed),
e.g. `VITE_LANGUAGES`, `VITE_DEFAULT_LANG`, `VITE_SENTENCE_LIST`,
`VITE_MOVE_BUTTONS`. `VITE_TEXTCAT_EDITOR` is set by `pnpm dev-editor` and
`pnpm build`.

### DeepL translation for Joker sentences

Obtain a DeepL authentication key via https://www.deepl.com/pro-api and set
in `.env.local`:

```env
VITE_DEEPL_API=https://api-free.deepl.com/v2/translate
VITE_DEEPL_API_KEY=...:fx
```

`VITE_*` variables end up in the JavaScript bundle, so the key is public in
any deployed build. `VITE_DEEPL_LANGUAGES` lists the languages DeepL
translates.

## GitLab CI

Configured in `.gitlab-ci.yml`:

- `build` (every pipeline): `pnpm install`, `pnpm test`, `pnpm lint`,
  `pnpm build`; keeps `dist/` (textcat-ng, textcat-ng-editor and the
  satzkatalog text files) as artifact.
- `deploy to development`: rsync of `dist/` to
  https://dev.avalanche.report/textcat-ng/ (editor:
  https://dev.avalanche.report/textcat-ng/editor/), automatically on
  `master`, manually on any other branch or tag.
- `deploy to production`: manual job for tags, rsync of `dist/` to
  https://avalanche.report/textcat-ng/ (editor:
  https://avalanche.report/textcat-ng/editor/).

CI/CD variables (_Settings → CI/CD → Variables_):

| Variable                | Environment                 | Purpose                                                                                                                                                                                        |
| ----------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SATZKATALOG_NPM_TOKEN` | all                         | Masked. [Deploy token](https://gitlab.com/eaws/satzkatalog/-/settings/repository#js-deploy-tokens) `textcat-ng` of eaws/satzkatalog with scope `read_package_registry`, used by `pnpm install` |
| `SSH_PRIVATE_KEY`       | all                         | SSH key for rsync to the webserver                                                                                                                                                             |
| `SSH_KNOWN_HOSTS`       | all, `development`          | `known_hosts` of the webserver                                                                                                                                                                 |
| `SFTP_SERVER`           | `development`, `production` | rsync destination (`user@host:path`)                                                                                                                                                           |

`SATZKATALOG_NPM_TOKEN` must not be protected, since `build` runs on all
branches.

## textcat-ng-editor

textcat-ng-editor edits the satzkatalog files of a local satzkatalog clone
directly. It requires the File System Access API, i.e. Chrome or another
Chromium-based browser.

1. Clone [satzkatalog](https://gitlab.com/eaws/satzkatalog).
2. Open textcat-ng-editor (https://avalanche.report/textcat-ng/editor/ or
   `pnpm dev-editor`).
3. Click "Open satzkatalog/data directory" and select the `data` directory of
   your satzkatalog clone. Phrases changed in the editor are written to these
   files.
4. Whenever the files change outside the editor (e.g. after `git pull`), press
   "Reload satzkatalog".
5. Commit and push the changes in the satzkatalog clone.

## Sanity check of the satzkatalog

Find pitfalls in the satzkatalog text files (unknown references, duplicate
curly names, `_NO` phrases not matching their first part, line
count/region/reference mismatches against DE, swapped lines, untranslated
lines, …) and breaking changes between two versions:

```sh
pnpm sanity-check ../satzkatalog
pnpm sanity-check '../satzkatalog#origin/main' '../satzkatalog#satzkatalog-2027.3.0'
```

`<dir>#<git-rev>` reads the given revision via `git archive`. With a second
(old) version, only issues introduced since then are listed (`--all` lists
all). `--quiet` hides infos, `--json` emits JSON. The command exits with 1 if
errors are found.

## Translation

This project uses Transifex for its translations:
https://app.transifex.com/albina-euregio/textcat-ng/dashboard/. Pull
translations to `src/i18n/` with `pnpm tx-pull-json` (requires the
[Transifex CLI](https://developers.transifex.com/docs/cli)).

## Author and License

- Author: Simon Legner ([simon04](https://gitlab.com/simon04))
- License: [GPL v3](https://www.gnu.org/licenses/gpl-3.0.en.html)
