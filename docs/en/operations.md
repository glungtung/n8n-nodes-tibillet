# Operations

[Documentation](README.md) | [En français](../fr/operations.md)

In the *TiBillet* node, choose *Resource* (what you act on), then *Operation* (what you do).

- [Event](#event)
- [Product (Rate)](#product-rate)
- [Reservation](#reservation)
- [Membership](#membership)
- [Volunteering](#volunteering): tasks, schedules, slots and registrations
- [Wallet](#wallet)
- [Ticket (Legacy API)](#ticket-legacy-api)
- *Scan (Access Control)*: see the page [Access control](access-control.md)

Good to know:

- A star (*) marks a required field
- A field takes a fixed value or an expression, for example `{{ $json.email }}`
- The node runs once for each item it receives. *Get Many* gives one item per result
- In the answers of TiBillet, `identifier` is the UUID to use in the next nodes
- A time without a time zone is read in the local time of the venue

## Event

Right on the key: *Events*, plus *Products* for *Registration Price*, *Shared Rate to Link (Product UUID)* and *Link Product*.

| Operation | What it does |
|---|---|
| *Create* | Creates an event and publishes it |
| *Get* | Reads an event, even unpublished |
| *Get Many* | Lists the published events |
| *Update* | Changes only the fields you add |
| *Unpublish (Cancel)* | Hides the event, without deleting anything |
| *Republish* | Shows the event again |
| *Link Product* | Offers an existing product (rate) on the event |
| *Delete* | Deletes the event and its actions. TiBillet refuses if there is a reservation, even a cancelled one: use *Unpublish (Cancel)* instead |

### Create an event

| Field | What to put |
|---|---|
| *Name* (*) | The name of the event |
| *Start Date* (*) | Date and time |
| *Registration Price* | Empty: no registration. `0.00`: free registration. More than 0: paid registration, on the TiBillet website |
| *Shared Rate to Link (Product UUID)* | The UUID of an existing product, to reuse its rate instead of creating a new one. It takes priority over *Registration Price* |

In *Additional Fields*:

| Field | What to put |
|---|---|
| *Description* | The full text |
| *End Date* | Date and time |
| *Keywords* | Tags, separated by commas |
| *Maximum Capacity* | The number of places. Without it, TiBillet puts 50 |
| *Parent Event (UUID)* | The event that this action belongs to |
| *Private* | Turn on to keep the event out of the calendars of the other venues |
| *Short Description* | The summary shown on the event card, 250 characters at most |
| *Type* | *Catering*, *Concert*, *Conference*, *Festival*, *Meeting*, *Workcamp* or *Action (Volunteering, With Parent)*. Without it, TiBillet files the event as a workcamp |
| *Unpublished* | Turn on to prepare the event without showing it |

An action needs a parent event. The other way round, an event with a parent always becomes an action, whatever its type.

If the rate cannot be created, the node deletes the event, so that you can start again from scratch.

What comes out (shortened):

```json
{
  "identifier": "11111111-1111-1111-1111-111111111111",
  "name": "Jam session",
  "startDate": "2027-01-22T19:30:00+01:00",
  "endDate": "2027-01-22T22:30:00+01:00",
  "url": "https://my-venue.example.org/event/jam-session-270122-1930-11111111/",
  "maximumAttendeeCapacity": 40,
  "eventStatus": "https://schema.org/EventScheduled",
  "tarif_uuid": "22222222-2222-2222-2222-222222222222"
}
```

`tarif_uuid` is the UUID of the rate, to use in *Rate (UUID)* when you create a reservation.

### List the events

Without a filter, *Get Many* also gives the past events. In *Filters*:

| Field | What to put |
|---|---|
| *Upcoming Only* | Keeps the events that start from yesterday on, and those still running |
| *Within the Next N Days* | The same, up to N days from now. It takes priority over *Upcoming Only* |
| *Search Text* | A text to find in the name or the descriptions |

### Change, hide or delete an event

| Field | What to put |
|---|---|
| *UUID* (*) | The `identifier` of the event. Its slug (the end of its web address) also works, except for *Delete* and *Link Product* |
| *Product (UUID)* (*) | For *Link Product*: the UUID of the product to offer. The answer contains `tarif_uuid` |

*Update* changes only what you add in *Update Fields*:

| Field | What to put |
|---|---|
| *Name* | It also changes the web address of the event |
| *Start Date*, *End Date* | Date and time |
| *Description*, *Short Description* | The new texts |
| *Keywords* | Replaces all the tags of the event |
| *Maximum Capacity* | The number of places |
| *Status* | *Scheduled (Published)* or *Cancelled (Unpublished)* |

## Product (Rate)

Right on the key: *Products*.

A product carries one or more rates. *Get* and *Get Many* give them in `offers`: the `identifier` of an offer is the UUID of the rate, needed for a reservation or a membership.

| Operation | What it does |
|---|---|
| *Create* | Creates a product with one rate, linked to an event |
| *Get* | Reads a product, with its *UUID* |
| *Get Many* | Lists the published products, memberships included |

### Create a rate

| Field | What to put |
|---|---|
| *Name* (*) | The name of the product, usually the one of the event |
| *Linked Event (UUID)* (*) | The event or the action that offers this rate |
| *Price* | `0.00` for a free registration, 9999.99 at most |
| *Currency* | `EUR` by default |
| *Rate Name* | The name people see when they book, `Inscription` by default |

What *Get* gives (shortened):

```json
{
  "identifier": "33333333-3333-3333-3333-333333333333",
  "name": "Membership",
  "offers": [
    { "identifier": "44444444-4444-4444-4444-444444444444", "name": "Yearly", "price": "30.00" },
    { "identifier": "55555555-5555-5555-5555-555555555555", "name": "Monthly", "price": "3.00" }
  ]
}
```

## Reservation

Right on the key: *Bookings*.

| Operation | What it does |
|---|---|
| *Create* | Books one or more places. TiBillet sends the tickets by email once the reservation is confirmed |
| *Get* | Reads a reservation, with its *UUID* |
| *Get Many* | Lists the reservations, most recent first. Fill in *Event (UUID)* to keep only one event |

![Creation of a reservation, with the rate and the event of the previous node](../images/n8n-reservation-create.png)

### Create a reservation

| Field | What to put |
|---|---|
| *Email* (*) | The address of the person who books |
| *Rate (UUID)* (*) | The UUID of the rate, not the one of the product. It is `tarif_uuid` when you create an event, or `offers` in *Product (Rate)*, *Get* |
| *Event (UUID)* | The event to book. If it is empty, TiBillet finds it from the rate, as long as only one upcoming event offers that rate |
| *Quantity* | The number of places, 1 by default |

In *Additional Fields*:

| Field | What to put |
|---|---|
| *Already Paid (On Site)* | For a paid rate settled outside TiBillet: *Cash* or *Bank Card*. The reservation is confirmed right away |
| *Custom Form (JSON)* | The answers to the questions of the product, see [Custom form](#custom-form) |

For a paid rate without *Already Paid (On Site)*, the reservation stays pending, and TiBillet gives no payment link.

What comes out (shortened):

```json
{
  "identifier": "66666666-6666-6666-6666-666666666666",
  "reservationFor": { "identifier": "11111111-1111-1111-1111-111111111111", "name": "Jam session" },
  "underName": { "email": "alex@example.org", "givenName": null, "familyName": null },
  "reservationStatus": "https://schema.org/ReservationConfirmed",
  "reservedTicket": [{ "identifier": "22222222-2222-2222-2222-222222222222", "ticketQuantity": 2 }],
  "totalPrice": "0.00",
  "priceCurrency": "EUR"
}
```

`reservationStatus` ends with `ReservationConfirmed`, `ReservationPending` or `ReservationCancelled`.

### Custom form

If the product asks questions (T-shirt size, diet...), give the answers in *Custom Form (JSON)*. It works the same way for a reservation and a membership:

```json
{
  "t-shirt-size": "M",
  "vegetarian": true
}
```

- The key is the question in lowercase, without accents or punctuation, with hyphens instead of spaces: "T-shirt size" becomes `t-shirt-size`. It has 64 characters at most
- Answer `true` or `false` to a yes/no question
- Give only one answer to a multiple choice question
- TiBillet ignores a key it does not know, without saying so. Check the first answers in the admin
- TiBillet refuses if a required question has no answer

## Membership

Right on the key: *Memberships*.

| Operation | What it does |
|---|---|
| *Create (Free)* | Records a membership as free, even on a paid rate: the payment is made outside TiBillet. TiBillet sends an email to the member |
| *Get* | Reads a membership, with its *UUID*. The answers to the custom form are not in it: they arrive through the [trigger](trigger.md), in `custom_form` |

### Create a membership

| Field | What to put |
|---|---|
| *Email* (*) | The address of the member |
| *Membership Rate (UUID)* (*) | The UUID of the rate. It is in `offers` with *Product (Rate)*, *Get Many* |

In *Additional Fields*:

| Field | What to put |
|---|---|
| *Custom Amount* | The amount chosen by the person, for an open price rate |
| *Custom Form (JSON)* | The answers to the questions of the product, see [Custom form](#custom-form) |
| *First Name* | If it is empty, TiBillet writes "API" |
| *Last Name* | If it is empty, TiBillet writes "Member" |
| *Valid Until* | Replaces the end date calculated by TiBillet |

## Volunteering

Right on the key: *Volunteering*.

| Resource | What it is | Operations |
|---|---|---|
| *Volunteer Task* | What there is to do, for example "Welcome desk" | *Create*, *Get*, *Get Many*, *Update*, *Delete* |
| *Volunteer Schedule* | A public page that groups slots | *Create*, *Get*, *Get Many*, *Update*, *Delete* |
| *Volunteer Slot* | A task, on a date, with a number of volunteers | *Create*, *Get*, *Get Many*, *Update*, *Delete* |
| *Volunteer Registration* | A volunteer on a slot | *Create*, *Get*, *Get Many*, *Delete* |

A slot needs a task and a schedule: create these two first.

*Get*, *Update* and *Delete* ask for the *UUID* of the object. For a schedule, its slug also works. *Update* changes only what you add in *Update Fields*.

### Volunteer Task

| Field | What to put |
|---|---|
| *Name* (*) | A single line, also used as the subject of the emails |
| *Description* | What volunteers need to know |

A task still used by a slot cannot be deleted (error 409).

### Volunteer Schedule

| Field | What to put |
|---|---|
| *Name* (*) | The title of the page |
| *Slug* (*) | The end of its web address, with lowercase letters, digits and hyphens |
| *Description* | In *Additional Fields*: the text of the page |
| *Published* | In *Additional Fields*: turn on so that volunteers can see the schedule and sign up |
| *Cancellation Deadline (Hours)* | In *Additional Fields*: a volunteer can no longer cancel less than N hours before the slot |

*Delete* also deletes the slots and the registrations of the schedule, without telling the volunteers.

### Volunteer Slot

| Field | What to put |
|---|---|
| *Schedule (UUID)* (*) | The schedule that shows the slot. It cannot change afterwards |
| *Task (UUID)* (*) | What there is to do |
| *Full Day* | Turn on for a whole day: only the date of *Start* counts |
| *Start* (*) | Date and time |
| *End* | Date and time, less than 24 hours after the start. Not needed for a full day |
| *Volunteers Needed* | The number of volunteers, 1 by default |

To change the times with *Update*, always give *Start*, and also *End* if it is not a full day.

*Get Many* accepts these *Filters*: *Schedule (UUID)*, *Task (UUID)*, *From* and *To*.

### Volunteer Registration

| Field | What to put |
|---|---|
| *Slot (UUID)* (*) | An upcoming slot, in a published schedule |
| *Email* (*) | The address of the volunteer |
| *First Name*, *Last Name* | Required if TiBillet does not know the name of this person yet |

- TiBillet sends a confirmation email to the volunteer
- If the person is already registered on this slot, the answer is the existing registration
- *Get Many* accepts these *Filters*: *Slot (UUID)* and *Schedule (UUID)*

## Wallet

Right on the key: *Wallet refill (asset)*, with the asset to refill.

*Refill* adds a gift currency, a time currency or loyalty points to the wallet of a person. Never euros.

| Field | What to put |
|---|---|
| *Email* (*) | The address of the person |
| *Asset (UUID)* (*) | The asset chosen on the key |
| *Amount* (*) | A whole number, in hundredths: `100` adds 1.00 to the wallet. 10000 at most, so 100.00 at a time |
| *Idempotency Key* (*) | A text that is unique for this refill, for example the UUID of the registration |

If the workflow runs twice with the same *Idempotency Key*, the person is refilled only once, and `alreadyCredited` is `true` the second time.

## Ticket (Legacy API)

Right on the key: *Tickets*, and the key must belong to an admin of the venue.

*Get (V1, Admin Key)* reads a ticket with its *UUID*. To list or validate tickets, use [Access control](access-control.md) instead.
