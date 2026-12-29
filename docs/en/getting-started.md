# Getting started

[Documentation](README.md) | [En français](../fr/getting-started.md)

You need a TiBillet venue where you are an admin, and an n8n where you are allowed to install nodes.

## 1. Install the node

In n8n, open *Settings*, then *Community nodes*, and click *Install*. Type `n8n-nodes-tibillet`, tick the box, then click *Install*.

<img src="../images/n8n-install.png" alt="n8n window to install a community node, with the name n8n-nodes-tibillet" width="600">

n8n has not verified this node yet:

- On n8n Cloud, it cannot be installed for now
- From version 3 of n8n, first add the variable `N8N_UNVERIFIED_PACKAGES_ENABLED=true` to your server

## 2. Create a key in TiBillet

In the admin of your venue, open *Settings* (1), then the *API Keys* tab (2), and click *Add Api key* (3). In an older TiBillet, the keys are in the *External tools* menu.

![TiBillet admin: Settings, API Keys tab, Add Api key button](../images/en/tibillet-api-keys.png)

Give the key a name that no other key has: TiBillet shows an error page if the name is already taken. Then turn on only the rights you need.

![Form of a TiBillet API key, with the rights to turn on](../images/en/tibillet-api-key-rights.png)

| To use | Right to turn on |
|---|---|
| *Event* | *Events*, plus *Products* for everything about rates: *Registration Price*, *Shared Rate to Link (Product UUID)*, *Link Product* |
| *Product (Rate)* | *Products* |
| *Reservation* | *Bookings* |
| *Membership* | *Memberships* |
| *Volunteer Task*, *Volunteer Schedule*, *Volunteer Slot*, *Volunteer Registration* | *Volunteering* |
| *Wallet* | *Wallet refill (asset)*: choose the asset |
| *Ticket (Legacy API)* | *Tickets*, with the key of an admin of the venue |
| *TiBillet Trigger* | *Webhooks*, plus *Bookings* or *Memberships* |
| *Scan (Access Control)* | None. It uses another key, see [Access control](access-control.md) |

The *Webhooks* right is new, your TiBillet may not have it yet. Without it, the trigger works another way, see [TiBillet Trigger](trigger.md#by-hand-without-a-credential).

Click *Save*. TiBillet displays the key only once: copy it right away.

![The new key, displayed once at the top of the page](../images/en/tibillet-api-key-created.png)

This key gives access to the data of your venue. Keep it in n8n, never in a document or a chat.

## 3. Give the key to n8n

In n8n, create a *TiBillet API* credential:

- *Base URL*: the address of your venue, starting with `https://`
- *API Key*: the key you just copied

Click *Save*. n8n tries the key and displays *Connection tested successfully*.

![TiBillet API credential in n8n, connection tested successfully](../images/n8n-credential.png)

Create one credential per venue. If you have a venue for your tests, give it its own credential.

## 4. Create a first event

1. Create a workflow and choose *Trigger manually*
2. Add a node, search for TiBillet and choose *Create an event (with an optional rate)*

   <img src="../images/n8n-actions.png" alt="List of the TiBillet actions in n8n" width="360">

3. Choose your credential, then fill in *Name* and *Start Date*. For a free registration, write `0.00` in *Registration Price*
4. Click *Execute step*

![Creation of an event: the fields in the middle, the answer of TiBillet on the right](../images/n8n-event-create.png)

The event is online. The answer of TiBillet, on the right, contains:

- `identifier`: the UUID of the event, to use in the next nodes
- `url`: its page on your website
- `tarif_uuid`: the UUID of its rate, needed to book

To delete your test, use *Event*, *Delete*, with this `identifier`. To prepare an event without showing it, turn on *Unpublished* in *Additional Fields*.

## Next

- [All the operations](operations.md)
- [Start a workflow on each reservation](trigger.md)
- [Import a ready-made example](examples.md)
