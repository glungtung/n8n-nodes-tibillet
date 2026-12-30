# n8n-nodes-tibillet

**English** | [Français](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/LISEZ-MOI.md)

n8n community node for [TiBillet](https://tibillet.org), an open source tool for venues. It works with the TiBillet (Lespass) API: events and actions, rates, reservations, memberships, access control (scan), volunteering, and refills of Fedow wallets (gift currency, time currency, loyalty points).

**[Full documentation, with screenshots](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/README.md)**

The node is in English, as n8n requires for its [official verification](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines). A [French version of the documentation](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/fr/README.md) is also available.

![Creation of an event in n8n, with the answer of TiBillet](https://raw.githubusercontent.com/glungtung/n8n-nodes-tibillet/main/docs/images/n8n-event-create.png)

## Installation

In n8n: *Settings*, *Community nodes*, *Install*, then the package name `n8n-nodes-tibillet`. See [Getting started](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/getting-started.md).

## Operations

- **Event**: Create (with an optional rate, the event is deleted if the rate fails), Get Many (upcoming, next N days, search), Get, Update, Unpublish (cancel), Republish, Link Product, Delete (with its actions, refused by TiBillet if a reservation exists)
- **Product (Rate)**: Create (free or paid), Get Many, Get
- **Reservation**: Create (custom form, on-site payment, no online payment link), Get, Get Many (by event)
- **Membership**: Create (free, with custom form), Get
- **Scan (Access Control)**: Get Many Events, Get Many Tickets, Search Tickets, Validate Ticket, Validate Reservation (all its tickets), Get Statistics
- **Volunteering**: tasks, schedules, slots (Get Many, Get, Create, Update, Delete) and registrations (Get Many, Get, Create, Delete)
- **Wallet**: Refill (never twice with the same Idempotency Key)
- **Ticket (Legacy API)**: Get (v1, key of a venue admin)

The **TiBillet Trigger** node starts a workflow on each confirmed reservation or membership.

All the fields are described in [Operations](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/operations.md), [TiBillet Trigger](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/trigger.md) and [Access control](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/access-control.md).

## Credentials

- `TiBillet API`: **Base URL** of the venue, starting with `https://`, and **API Key**, created in the TiBillet admin with [the rights you need](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/getting-started.md#2-create-a-key-in-tibillet)
- `TiBillet Scan API` (Scan resource only): the key of [a scan device](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/access-control.md)

## Compatibility

Tested with n8n 2.19.2. The trigger creates its webhooks by itself if TiBillet has the *Webhooks* right on its API keys. Otherwise, copy its production URL into the TiBillet admin.

## Usage

[Three example workflows](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/examples.md) are ready to import: list the upcoming events, get the details of each reservation, and a registration form. If something fails, see [Errors and common problems](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/errors.md).

## Resources

- [TiBillet API reference](https://github.com/TiBillet/Lespass/blob/main/api_v2/README.md)
- [How to install a community node in n8n](https://docs.n8n.io/integrations/community-nodes/installation/)
- [Changelog](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/CHANGELOG.md)
- [Build, test and publish this node](https://github.com/glungtung/n8n-nodes-tibillet/blob/main/DEVELOPMENT.md)
