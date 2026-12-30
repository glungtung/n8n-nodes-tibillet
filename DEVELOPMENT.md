# Developing n8n-nodes-tibillet

To use the node, see the [README](README.md).

## Build and test

```bash
npm install
npm run build        # compiles TypeScript into dist/ and copies the icon
npm test             # builds, then checks the requests that are sent (no network)
npx --ignore-scripts @n8n/scan-community-package .   # the check n8n uses to verify a node
```

GitHub Actions runs the same checks on each push to `main` and on each pull request (`.github/workflows/ci.yml`).

There is also a test suite against a real instance, the TiBillet demo by default. It deletes its events, or unpublishes them if they have reservations. The test products, reservations and memberships stay, because the API cannot delete them:

```bash
TIBILLET_API_KEY=... npm run test:live
```

Optional variables: `TIBILLET_URL` (the demo by default), `TIBILLET_SCAN_KEY` (scan tests), `TIBILLET_MEMBERSHIP_PRICE` (membership rate to test), `TIBILLET_ASSET` with `TIBILLET_CREDIT_EMAIL` and `TIBILLET_CREDIT_AMOUNT` (a real refill, only with the agreement of the venue). Outside the demo, `TIBILLET_ALLOW_ANY_URL=1` is also needed.

## Try it in a local n8n

```bash
# in this folder
npm link
# in the custom nodes folder of n8n
mkdir -p ~/.n8n/custom && cd ~/.n8n/custom
npm link n8n-nodes-tibillet
# then restart n8n: the "TiBillet" node appears in the nodes panel
```

## Documentation

`docs/en` and `docs/fr` have the same pages: change both together. The README and the changelog also exist in French: `LISEZ-MOI.md` and `docs/fr/changelog.md`. Do not name the first one `README.fr.md`: npm shows one of the files named `README.*`, and nothing guarantees which one. The pictures of n8n are shared (`docs/images`), the ones of the TiBillet admin exist in each language (`docs/images/en`, `docs/images/fr`). The example workflows are in `docs/examples`, without any credential.

## Publish a version

GitHub Actions publishes to npm (`.github/workflows/publish.yml`), with a provenance statement: n8n requires it to verify a node. Do not run `npm publish` from a computer.

1. Change the version: `npm version 0.11.0 --no-git-tag-version`, describe it in `CHANGELOG.md` and `docs/fr/changelog.md`, then commit and push to `main`. For 0.10.0, only remove the note "not published yet" at the top of `docs/en/README.md` and `docs/fr/README.md`, and put the date in `CHANGELOG.md` and `docs/fr/changelog.md`
2. Wait for the CI to pass
3. Push the tag: `git tag v0.11.0 && git push origin v0.11.0`

The tag must match the version in `package.json`. Only the `dist` folder is published, with the README, the license and `package.json`.

Then, in n8n: *Settings, Community nodes*, *Update* button on `n8n-nodes-tibillet`.

### Set up npm once

On [npmjs.com](https://www.npmjs.com/package/n8n-nodes-tibillet), in the settings of the package, *Trusted Publisher*, *GitHub Actions*:

- Organization or user: `glungtung`
- Repository: `n8n-nodes-tibillet`
- Workflow filename: `publish.yml`
- Environment name: leave empty
- Allowed actions: tick `npm publish`

Do this on the day of the release: npm drops the setting if nothing is published within 2 days.
