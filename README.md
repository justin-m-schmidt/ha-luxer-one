# Luxer One for Home Assistant

Packages waiting in your [Luxer One](https://www.luxerone.com) lockers, in Home Assistant.

- **Several accounts.** Add each person's Luxer One account; every package is marked with whose it is.
- **Sensors.** Packages waiting (with carrier, locker, access code and delivery time of each) and a lifetime count of packages picked up, per account.
- **Events.** `luxer_one_package_delivered` and `luxer_one_package_picked_up`, plus an event entity per account, for notifications and automations.
- **Packages card.** `custom:luxer-one-packages-card` shows each access code and its locker QR code, one package at a time, in the same design as the [locker codes page](https://github.com/justin-m-schmidt/luxer-one-locker-codes-page-for-trmnl).
- **TRMNL display (optional).** Sends the combined list to the "Luxer One (Home Assistant)" plugin on a [TRMNL](https://trmnl.com) e-ink display.

Unofficial; not affiliated with Luxer One.

## Why

Luxer One keeps one signed-in client per account besides the phone app. A TRMNL plugin that signs in by itself and Home Assistant cannot both be connected. With this integration Home Assistant is the one connection, and it passes the packages on to the display.

## Install

1. In Home Assistant open **Settings > Marketplace** (HACS before 2026.11), choose **Add from link** and enter `justin-m-schmidt/ha-luxer-one` as an integration.
2. Install **Luxer One** and restart Home Assistant.
3. **Settings > Devices & services > Add integration > Luxer One > Luxer One account.** Enter the email from the Luxer One app, then the code Luxer One emails you. Repeat for each person.

If Luxer One signs an account out later, Home Assistant asks you to sign in again and emails a new code only once you confirm.

## Entities

For an account with the nickname "Alex":

| Entity | What it is |
| --- | --- |
| `sensor.luxer_one_alex_packages` | Packages waiting. The `packages` attribute lists them; it is kept out of the history database because it holds access codes. |
| `sensor.luxer_one_alex_picked_up` | Packages picked up so far. |
| `event.luxer_one_alex_package_activity` | Fires `delivered` and `picked_up`. |

Event data: `account`, `carrier`, `locker`, `location`, `where`, `access_code`, `delivered`, `perishable`, `package_id`, `waiting`.

## Packages card

```yaml
type: custom:luxer-one-packages-card
```

On a phone it shows one package at a time with its access code and locker QR code. In a wide window it shows every package in a list, totals per person, and a QR code that puts the codes on your phone.

It finds every Luxer One account by itself. Options: `title`, `entities` (a list of packages sensors, to limit it), `height` (any CSS length; by default the card fills a panel view).

## TRMNL display

Add **Luxer One > TRMNL display** and paste the webhook URL from the plugin's settings on trmnl.com. Home Assistant sends the list whenever it changes and every 15 minutes.

## Credits

QR codes are drawn with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT). Carrier marks on the TRMNL screen are from [Icons8](https://icons8.com).

The plugin's source is in [`trmnl-plugin/src`](trmnl-plugin/src). It is a webhook plugin: import the files into a private plugin on trmnl.com, then copy its webhook URL.

## Notification example

```yaml
alias: Luxer One package notification
mode: queued
triggers:
  - trigger: event
    event_type: luxer_one_package_delivered
actions:
  - action: notify.mobile_app_your_phone
    data:
      title: "Package for {{ trigger.event.data.account }}"
      message: "{{ trigger.event.data.carrier }} · {{ trigger.event.data.where }} · Code {{ trigger.event.data.access_code }}"
      data:
        tag: "luxer_one_{{ trigger.event.data.package_id }}"
```
