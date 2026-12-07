"""Constants for the Luxer One integration."""

from datetime import timedelta

DOMAIN = "luxer_one"
VERSION = "0.2.0"

API_BASE = "https://resident-api.luxerone.com/resident_api/v2"

CONF_TYPE = "type"
CONF_NICKNAME = "nickname"
CONF_UUID = "uuid"
CONF_WEBHOOK_URL = "webhook_url"
CONF_CODE = "code"

TYPE_ACCOUNT = "account"
TYPE_TRMNL = "trmnl"

SCAN_INTERVAL = timedelta(minutes=5)
HISTORY_MAX_AGE = timedelta(hours=12)
HISTORY_PAGE = 50

EVENT_DELIVERED = "luxer_one_package_delivered"
EVENT_PICKED_UP = "luxer_one_package_picked_up"

SIGNAL_UPDATE = "luxer_one_update"

CARD_URL = "/luxer_one/luxer-one-packages-card.js"
CARD_FILE = "www/luxer-one-packages-card.js"

# The page the QR code on the TRMNL screen opens. The codes travel after the "#",
# which a browser never sends to the server hosting the page.
PICKUP_PAGE = "https://justin-m-schmidt.github.io/luxer-one-locker-codes-page-for-trmnl/"

TRMNL_HEARTBEAT = timedelta(minutes=15)
TRMNL_DEBOUNCE_SECONDS = 8
TRMNL_MAX_PUSHES_PER_HOUR = 10
TRMNL_URL_PREFIXES = ("https://trmnl.com/api/custom_plugins/", "https://usetrmnl.com/api/custom_plugins/")
