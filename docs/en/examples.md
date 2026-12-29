# Examples

[Documentation](README.md) | [En français](../fr/examples.md)

Three workflows ready to use. They contain no key.

To import one:

1. Open its file below and click *Download raw file* on GitHub
2. In n8n, create a workflow, open the *...* menu at the top right, then import the file
3. Choose your credential in each TiBillet node

## List the upcoming events

File: [upcoming-events.json](../examples/upcoming-events.json). Right on the key: *Events*.

![Workflow that lists the upcoming events](../images/example-upcoming-events.png)

It reads the upcoming events and keeps their name, date, place and web address. Add a node at the end to send them by email, or to put them on a website or in a chat. To run it every week, replace *Start* with a *Schedule Trigger*.

## Details of each reservation

File: [reservation-details.json](../examples/reservation-details.json). Rights on the key: *Webhooks* and *Bookings*.

![Workflow that reads the details of each reservation](../images/example-reservation-details.png)

It starts on each reservation, reads its details, and keeps the event, the email address, the number of places, the total and the status. Add your spreadsheet or your database at the end, and save by `uuid`: update the line if it exists, because the same reservation can arrive several times.

If your TiBillet does not have the *Webhooks* right, remove the credential of the trigger and follow [By hand, without a credential](trigger.md#by-hand-without-a-credential).

## Registration form

File: [registration-form.json](../examples/registration-form.json). Right on the key: *Bookings*.

![Workflow with a form, a reservation, and two final pages](../images/example-registration-form.png)

A visitor fills in a form, and TiBillet books the places. If TiBillet refuses, for example because the event is full, the visitor sees the reason:

![The form, the page after a registration, and the page after a refusal](../images/example-form-pages.png)

1. In *Create the reservation*, fill in *Rate (UUID)* with a free rate
2. Click *Execute workflow* to try the form
3. Click *Publish*, then share the *Production URL* of the form

This works thanks to *Continue (using error output)*, see [Errors and common problems](errors.md#choose-what-happens-after-an-error).
