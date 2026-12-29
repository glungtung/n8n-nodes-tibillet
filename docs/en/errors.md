# Errors and common problems

[Documentation](README.md) | [En français](../fr/errors.md)

## Choose what happens after an error

By default, the workflow stops when TiBillet refuses. To change this, open the node, *Settings* tab, *On Error*:

<img src="../images/n8n-on-error.png" alt="On Error setting of the node" width="520">

| *On Error* | What happens |
|---|---|
| *Stop Workflow* | The workflow stops and displays the message |
| *Continue* | The next node receives `error` (the message) and `statusCode` (the code, for example 400) |
| *Continue (using error output)* | The error goes out through a second output, with `error` and the data received by the node |

The third choice is the most useful one: one path for what works, another one for what is refused. The [form example](examples.md#registration-form) uses it to tell visitors why their registration is refused.

## Messages

The messages of the node are in English. The ones that come from TiBillet are often in French, for example "Il ne reste que 32 places pour cet événement." (only 32 places left for this event).

| In the message | What to do |
|---|---|
| `Invalid instance URL` | In the credential, *Base URL* must start with `https://` |
| `key refused` (error 403) | The key is wrong, or a right is missing. See [the rights](getting-started.md#2-create-a-key-in-tibillet) |
| `Invalid event UUID`, `Invalid reservation UUID`... | The UUID is empty or badly written. Often, the previous node did not give the expected field |
| `Invalid price` | Write a number, for example 5 or 7.50 |
| `An action must have a parent event` | Fill in *Parent Event (UUID)*, or choose another *Type* |
| `The rate could not be created` | The reason is in brackets. The event was deleted, unless the message asks you to delete it yourself |
| `TiBillet refused the deletion` | The event probably has a reservation. Use *Unpublish (Cancel)* |
| `No field to update` | Add at least one field in *Update Fields* |
| `Custom form: invalid JSON` | Check the quotes and the commas of *Custom Form (JSON)* |
| `End is required for a slot with times` | Fill in *End*, or turn on *Full Day* |
| `Start is required to change the times of a slot` | Add *Start* in *Update Fields* |
| `Idempotency Key is required` | Fill in *Idempotency Key*, for example with the UUID of the registration |
| `No ticket of reservation` | This reservation has no ticket in this event |
| `This TiBillet instance cannot create webhooks` | This TiBillet cannot do it yet. See [By hand, without a credential](trigger.md#by-hand-without-a-credential) |
| `not found`, `No Reservation matches the given query`... (error 404) | The object does not exist in this venue. Check the UUID and the *Base URL* |
| `TiBillet returned error 500` | TiBillet has a problem, or refuses without saying why. Try again, then ask the person who manages your TiBillet |

## Common problems

**The reservation stays pending.** The rate is paid. If the person paid on site, fill in *Already Paid (On Site)*.

**The rate is refused, but the UUID looks right.** It is probably the UUID of the product. The one of the rate is in `offers`, with *Product (Rate)*, *Get*.

**An answer to the custom form is missing in TiBillet.** The key does not match the question. See [Custom form](operations.md#custom-form).

**The event is displayed as a workcamp.** Choose a *Type* when you create it.

**The time is wrong by a few hours.** A time without a time zone is read in the local time of the venue. If your data is in another time zone, send it with its offset, for example `2027-01-22T19:30:00+04:00`.

**The trigger does not start anymore.** TiBillet turned off the webhook after a failure. See [Nothing arrives anymore](trigger.md#nothing-arrives-anymore).

**TiBillet shows an error page when I create a key.** Another key already has this name. Choose a new one.

**n8n 3 refuses to install the node.** Add `N8N_UNVERIFIED_PACKAGES_ENABLED=true` to the variables of the server.

## Ask for help

Open an [issue](https://github.com/glungtung/n8n-nodes-tibillet/issues) with the version of the node, the version of n8n, the operation and the message. Never paste a key, or the personal data of your members.
