# Access control

[Documentation](README.md) | [En français](../fr/access-control.md)

The *Scan (Access Control)* resource lists, searches and validates tickets, like the TiBillet scan application. It uses its own key: the one of a scan device.

## 1. Create a scan device

In the TiBillet admin, open *Calendar and Ticketing*, then *Scan App*, and add a device. Write its name in *Application name*, for example "n8n", then click *Save and continue editing*: its *Pairing Code* appears.

![Scan device in the TiBillet admin, with its pairing QR code](../images/en/tibillet-scan-device.png)

## 2. Get its key

1. Read the QR code with your phone, or with any QR code reader. It contains an address like `https://my-venue.example.org/scan/TOKEN/pair`
2. Open this address in a browser within 5 minutes. It works only once
3. The page displays a short text with `api_key`: this is the key

If the 5 minutes have passed, reload the page of the device to get a new code.

## 3. Give the key to n8n

In n8n, create a *TiBillet Scan API* credential:

- *Base URL*: the address of your venue, starting with `https://`
- *Scan API Key*: the value of `api_key`

To block this key later, turn on *Archived* on the device.

## Operations

| Operation | What it does |
|---|---|
| *Get Many Events* | Lists the events to scan |
| *Get Many Tickets* | Lists the tickets of an event |
| *Search Tickets* | Searches the tickets of an event, 50 results at most |
| *Validate Ticket* | Validates one ticket |
| *Validate Reservation* | Validates all the tickets of a reservation that are not scanned yet |
| *Get Statistics* | Counts the valid tickets (`valid_tickets`) and the scanned ones (`scanned_tickets`) |

| Field | What to put |
|---|---|
| *Event (UUID)* (*) | The event, for every operation except *Get Many Events* |
| *Ticket (UUID)* (*) | For *Validate Ticket*: the `uuid` of the ticket |
| *Reservation (UUID)* (*) | For *Validate Reservation*: `uuid` in the trigger, `identifier` in the *Reservation* resource |
| *Search Text* (*) | For *Search Tickets*: last name, first name, email address, rate, product, or start of the UUID of the ticket or the reservation |
| *Return All* | For *Get Many Tickets*: turn off to read the list page by page |

*Get Many Tickets* also has *Options*:

| Field | What to put |
|---|---|
| *Page* | The page to read. Ignored if *Return All* is on |
| *Tickets per Page* | 40 by default. Ignored if *Return All* is on |
| *Sort By* | *First Name*, *Last Name*, *Reservation*, *Reservation Date*, *Status* or *Ticket UUID* |
| *Direction* | *Ascending* or *Descending* |

## Read the answer

![Validation of a reservation: the answer of TiBillet on the right](../images/n8n-scan.png)

A refused ticket is not an error in n8n: the workflow goes on. Read `success` and `code` in the answer, for example with an *If* node:

| `code` | `success` | Meaning |
|---|---|---|
| `ticket_scanned` | `true` | The ticket is validated |
| `reservation_validated` | `true` | The tickets of the reservation are validated. `validated_count` says how many |
| `ticket_already_scanned` | `false` | The ticket was already scanned |
| `ticket_canceled` | `false` | The ticket is cancelled |
| `ticket_not_valid` | `false` | The ticket is not valid, for example not paid |
| `nothing_to_validate` | `false` | The reservation has no ticket left to validate |

An unknown event, ticket or reservation is an error, see [Errors and common problems](errors.md).

The signed QR code of the tickets never appears in n8n: the node removes it, because it would allow anyone to copy a ticket.
