# n8n-nodes-tibillet

n8n community node for the [TiBillet](https://tibillet.org) (Lespass) API: events and actions, rates, reservations, memberships, access control (scan), volunteering, and refills of Fedow wallets (gift currency, time currency).

API reference: [api_v2/README.md](https://github.com/TiBillet/Lespass/blob/main/api_v2/README.md) in the Lespass repository.

## Installation

In n8n: *Settings, Community nodes, Install*, then the package name `n8n-nodes-tibillet`.

## Operations

- **Event**: Create (with an optional rate, the event is deleted if the rate fails), Get Many (upcoming, next N days, search), Get, Update, Unpublish (cancel), Republish, Link Product, Delete (with its actions, refused by TiBillet if a reservation exists)
- **Product (Rate)**: Create (free = "free booking", paid = "ticket booking"), Get Many, Get
- **Reservation**: Create (custom form, on-site payment, no online payment link), Get, Get Many (by event)
- **Membership**: Create (free, with custom form), Get
- **Scan (Access Control)**: Get Many Events, Get Many Tickets, Search Tickets, Validate Ticket, Validate Reservation (all its tickets), Get Statistics
- **Volunteering**: tasks, schedules, slots (Get Many, Get, Create, Update, Delete) and registrations (Get Many, Get, Create, Delete)
- **Wallet**: Refill (`wallet-refills`, Idempotency-Key required, `alreadyCredited` on a replay)
- **Ticket (Legacy API)**: Get (v1, key of a venue admin)

There is also a **TiBillet Trigger** node: it receives the TiBillet webhooks and starts the workflow, for reservations, memberships or both.

- With a `TiBillet API` credential: the webhooks are created when the workflow is activated and deleted when it is stopped. TiBillet must offer the `/api/v2/webhooks/` route
- Without a credential: copy the production URL of the trigger into the TiBillet admin (Webhooks), once per type

What the workflow receives:

- Confirmed booking: `object`, `uuid`, `state`, `datetime`
- Confirmed subscription: the whole membership, including `custom_form` (answers to the custom form, by question label). The webhook is sent again each time the membership changes: save it by `uuid`

TiBillet webhooks are not signed: the URL of the trigger acts as a secret. TiBillet waits 2 s at most and turns the webhook off at the first failure.

## Credentials

- `TiBillet API`: **Base URL** of the instance, starting with `https://` (e.g. `https://lespass.demo-tibillet.ovh`) and **API Key**. In the admin, tick the rights for the resources you use (Events, Products, Bookings, Memberships, Volunteering) and, to refill wallets, the allowed asset. For the trigger, tick Webhooks, plus Bookings or Memberships depending on the webhooks you want
- `TiBillet Scan API` (Scan resource only): key of a scan device. Create the device in the admin, then within 5 minutes open the address `https://<venue>/scan/<token>/pair` from its pairing QR code: the response contains `api_key` (it works only once)

Use one credential per instance (demo, production).

## Development

To build, test and publish the node, see [DEVELOPPEMENT.md](https://gitlab.com/glungtung/n8n-nodes-tibillet/-/blob/main/DEVELOPPEMENT.md) (in French).
