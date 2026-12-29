# TiBillet Trigger

[Documentation](README.md) | [En français](../fr/trigger.md)

This node starts a workflow when TiBillet confirms a reservation or a membership. In *Events*, choose *Reservations*, *Memberships* or *Reservations and Memberships*.

![TiBillet Trigger node, with the production URL](../images/n8n-trigger.png)

There are two ways to connect it.

## Automatic, with a credential

1. On the TiBillet key, turn on *Webhooks*, plus *Bookings* or *Memberships*
2. Choose your *TiBillet API* credential in the trigger
3. Click *Publish*

The node creates the webhooks in TiBillet when the workflow is published, and deletes them when it is unpublished. Nothing to copy.

TiBillet must have the *Webhooks* right on its keys. If it does not, or if n8n displays "This TiBillet instance cannot create webhooks through the API yet", use the other way.

## By hand, without a credential

1. Leave the credential of the trigger empty, and click *Publish*. Do this first: TiBillet turns off a webhook that gets no answer
2. In the trigger, open *Webhook URLs* and copy the *Production URL*
3. In the TiBillet admin, open *Settings*, then the *Webhooks* tab, and add a webhook
4. Paste the address in *Destination URL* (1), choose the *Event* (2) and turn on *Active* (3)

![Form of a webhook in the TiBillet admin](../images/en/tibillet-webhook.png)

To receive reservations and memberships, add two webhooks with the same address, one per event.

## What the workflow receives

| *Event* in TiBillet | What arrives |
|---|---|
| *Confirmed booking* | `object`, `uuid`, `state` and `datetime` |
| *Confirmed subscription* | The whole membership: `uuid`, `email`, `first_name`, `last_name`, `product_name`, `price_name`, `contribution_value`, `deadline`, `custom_form`... |

`object` is `reservation` or `membership`. With *Reservations and Memberships*, use it to separate the two.

A reservation arrives like this:

```json
{
  "object": "reservation",
  "uuid": "66666666-6666-6666-6666-666666666666",
  "state": "V",
  "datetime": "2027-01-10 17:05:12.482913+00:00"
}
```

`state` is `V` (confirmed), `FA` (free, email address checked) or `P` (paid). `datetime` is the time of the reservation, not the one of the event.

For the name of the event, the email address or the number of places, add a *TiBillet* node: *Reservation*, *Get*, with `{{ $json.uuid }}` in *UUID*. The [second example](examples.md#details-of-each-reservation) does it.

## Good to know

- The same reservation or membership can arrive several times, for example when it changes. Save it by `uuid`: update the line if it exists, instead of adding one
- TiBillet waits 2 seconds at most, and turns off the webhook at the first failure, for example if n8n is stopped
- The webhooks are not signed: anyone who knows the address of the trigger can call it. Do not share it
- A reservation added in the TiBillet admin, or sold at the cash register, sends no webhook
- For now, TiBillet can lose the webhook of a reservation, see [issue 555](https://github.com/TiBillet/Lespass/issues/555). To miss nothing, also run a workflow every day with *Reservation*, *Get Many*

## Nothing arrives anymore

In the TiBillet admin, *Settings*, *Webhooks* tab, look at *Active* and *Last reply*. If the webhook is off:

- With a credential, unpublish the workflow, then publish it again
- By hand, turn on *Active* again
