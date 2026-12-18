# textcat-ng

Webapp to compose avalanche bulletins and translate them to multiple languages.

![Screenshot](/uploads/1fa4ffe7f2f00798f9d3a8d8f5243925/Screenshot_2022-11-28_at_22-39-33_Avalanche.report.png)

## Development setup

Requirements: Node.js and pnpm (version pinned in `package.json`, e.g. via
`corepack enable`).

The satzkatalog text files come from the npm package `@eaws/satzkatalog`.
[satzkatalog](https://gitlab.com/eaws/satzkatalog) (private) publishes it to
its GitLab npm registry for each `satzkatalog-x.y.z` tag. Installing it
requires:

1. Access to [eaws/satzkatalog](https://gitlab.com/eaws/satzkatalog) (at least
   Reporter).
2. A [personal access token](https://gitlab.com/-/user_settings/personal_access_tokens?name=npm-registry&scopes=read_api)
   with scope `read_api`, configured in `~/.npmrc` (never in the project's
   `.npmrc`) for both endpoints: package metadata comes from the
   instance-level endpoint, tarballs from satzkatalog's project-level endpoint
   (project ID 20468291):

   ```ini
   //gitlab.com/api/v4/packages/npm/:_authToken=glpat-...
   //gitlab.com/api/v4/projects/20468291/packages/npm/:_authToken=glpat-...
   ```

Then:

```sh
pnpm install
pnpm dev          # textcat-ng on http://localhost:5173/
pnpm dev-editor   # textcat-ng-editor
pnpm test
pnpm lint
pnpm build        # dist/ and dist/editor/
```

A Vite plugin (`vite.config.ts`) serves `satzkatalog.*.txt` and
`satzkatalog.version.txt` from `node_modules/@eaws/satzkatalog/` at `/assets/`
in dev and emits them to `dist/assets/` (and `dist/editor/assets/`) on build.

To update the satzkatalog, bump `@eaws/satzkatalog` in `package.json` and run
`pnpm install`. To try unreleased satzkatalog changes, use textcat-ng-editor
with your local satzkatalog clone (see below).

## GitLab CI

Configured in `.gitlab-ci.yml`:

- `build` (every pipeline): `pnpm install`, `pnpm test`, `pnpm lint`,
  `pnpm build`; keeps `dist/` as artifact. The text files of
  `@eaws/satzkatalog` are part of `dist/`.
- `deploy to development`: rsync of `dist/` to the `development` environment
  https://dev.avalanche.report/textcat-ng/ (editor:
  https://dev.avalanche.report/textcat-ng/editor/) on every commit on `master`
  (`deploy to development:manual` on any branch).
- `deploy to production`: manual job for tags, deploys to
  https://avalanche.report/textcat-ng/ (editor:
  https://avalanche.report/textcat-ng/editor/).

CI/CD variables (_Settings → CI/CD → Variables_):

| Variable                | Environment                                | Purpose                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SATZKATALOG_NPM_TOKEN` | all                                        | Masked. [Deploy token](https://gitlab.com/eaws/satzkatalog/-/settings/repository#js-deploy-tokens) `textcat-ng` of eaws/satzkatalog with scope `read_package_registry`, used by `pnpm install` |
| `SSH_PRIVATE_KEY`       | all                                        | SSH key for rsync to the webserver                                                                                                                                                             |
| `SSH_KNOWN_HOSTS`       | all, `development`, `editor-dev`           | `known_hosts` of the webserver                                                                                                                                                                 |
| `SFTP_SERVER`           | `development`, `production`, `editor`, ... | rsync destination (`user@host:path`)                                                                                                                                                           |

`SATZKATALOG_NPM_TOKEN` must not be protected, since `build` runs on all
branches.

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
