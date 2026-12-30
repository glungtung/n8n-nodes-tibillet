# TiBillet for n8n: documentation

[Documentation en français](../fr/README.md)

> This documentation describes version 0.10, not published yet. Version 0.9.3, the one you can install today, has its labels in French and does not create its webhooks by itself.

[TiBillet](https://tibillet.org) manages the events, tickets, memberships and local currencies of a venue. [n8n](https://n8n.io) makes applications work together, without writing code. This node connects the two.

A few examples:

- Publish your events from a spreadsheet
- Save each reservation in a spreadsheet, or announce it in a chat
- Take registrations with your own form
- Record the memberships paid outside TiBillet
- Fill in a volunteering schedule
- Check tickets at the door

## Pages

1. [Getting started](getting-started.md): install the node, create a key, create a first event
2. [Operations](operations.md): all the resources, operations and fields
3. [TiBillet Trigger](trigger.md): start a workflow when someone books or joins
4. [Access control](access-control.md): list, search and validate tickets
5. [Errors and common problems](errors.md): what the messages mean and what to do
6. [Examples](examples.md): three workflows ready to import
7. [Changelog](../../CHANGELOG.md): what changes in each version

## Words to know

| Word | Meaning |
|---|---|
| Venue | The place that uses TiBillet. Each venue has its own address and its own keys |
| Event | A date in the calendar of the venue |
| Action | A volunteering session attached to a parent event |
| Product | What people can take: a registration, a ticket, a membership |
| Rate | A price of a product. One product can have several rates, and people book a rate |
| UUID | The identifier of an object in TiBillet, for example `11111111-1111-1111-1111-111111111111` |
| Webhook | A message that TiBillet sends by itself when something happens |

This documentation applies from version 0.10 of the node. The words *in italics* are the ones displayed on the screen.
