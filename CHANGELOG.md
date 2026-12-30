# Changelog

[En français](docs/fr/changelog.md)

The dates are the ones of the publication on [npm](https://www.npmjs.com/package/n8n-nodes-tibillet?activeTab=versions).

## 0.10.0 (not published yet)

Saved workflows keep working: the texts on the screen change, not the values behind them.

### Added

- TiBillet Trigger: with a `TiBillet API` credential, the node creates its webhooks when the workflow is published, and deletes them when it is unpublished. TiBillet must have the *Webhooks* right on its API keys. Without a credential, nothing changes: copy the URL of the trigger into the TiBillet admin
- Full documentation in English and in French, with screenshots and three example workflows. The *Docs* link of each node opens its page

### Changed

- The node, its error messages and its README are in English, as n8n requires to verify a node
- The code moved from GitLab to GitHub, which publishes to npm with a provenance statement

### Fixed

- With the setting *Continue (using error output)*, a refusal from TiBillet went to the normal output. It now goes to the error output
- Wallet: the help says that the amount is in hundredths (100 adds 1.00) and that loyalty points are accepted

## 0.9.3 (2026-12-28)

- The API key is tested when the `TiBillet API` credential is saved. The test of both keys (API and scan) always uses `https://`

## 0.9.2 (2026-12-24)

- An address in `http://` is refused before anything is sent, because each request carries the API key

## 0.9.1 (2026-12-17)

- README: the development part has its own page

## 0.9.0 (2026-12-17)

- New resources: Membership, Scan (access control, with its own credential) and Volunteering
- Event: filters in the list, unpublish, republish, link a product, delete with its actions
- TiBillet Trigger: choice between reservations and memberships
- Wallet: the Idempotency Key is required, so that the same refill is never done twice

## 0.8.0 (2026-07-08)

- Event: the creation can use the rate of an existing product instead of a new one

## 0.5.0 to 0.7.1 (2026-06-18 and 2026-06-19)

- Event: the creation can add a rate, free or paid, in the same step
- New operations: create a product, create a reservation
- Errors show the message of TiBillet and the HTTP status code

## 0.1.0 to 0.4.0 (2026-06-16)

- First versions: events, reservations, tickets, wallets, then the TiBillet Trigger node
