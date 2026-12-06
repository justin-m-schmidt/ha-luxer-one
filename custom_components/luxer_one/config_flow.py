"""Sign-in for Luxer One accounts, and setup of the optional TRMNL display."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any
import uuid

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_EMAIL, CONF_TOKEN
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import LuxerError, LuxerOneClient
from .const import (
    CONF_CODE,
    CONF_NICKNAME,
    CONF_TYPE,
    CONF_UUID,
    CONF_WEBHOOK_URL,
    DOMAIN,
    TRMNL_URL_PREFIXES,
    TYPE_ACCOUNT,
    TYPE_TRMNL,
)
from .coordinator import default_nickname

ACCOUNT_SCHEMA = vol.Schema({vol.Required(CONF_EMAIL): str, vol.Optional(CONF_NICKNAME): str})
CODE_SCHEMA = vol.Schema({vol.Required(CONF_CODE): str})
TRMNL_SCHEMA = vol.Schema({vol.Required(CONF_WEBHOOK_URL): str})


def _valid_webhook(url: str) -> bool:
    return url.startswith(TRMNL_URL_PREFIXES) and len(url) > len(TRMNL_URL_PREFIXES[0]) + 8 and " " not in url


class LuxerOneConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add an account (email, then the emailed code) or the TRMNL display."""

    VERSION = 1

    def __init__(self) -> None:
        self._email = ""
        self._nickname = ""
        self._uuid = ""

    def _client(self) -> LuxerOneClient:
        return LuxerOneClient(async_get_clientsession(self.hass))

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="user", menu_options=["account", "trmnl"])

    # ----- account -----

    async def async_step_account(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            email = user_input[CONF_EMAIL].strip().lower()
            await self.async_set_unique_id(email)
            self._abort_if_unique_id_configured()
            if "@" not in email:
                errors[CONF_EMAIL] = "invalid_email"
            else:
                try:
                    sent = await self._client().request_code(email)
                except LuxerError:
                    errors["base"] = "cannot_connect"
                else:
                    if sent:
                        self._email = email
                        self._nickname = (user_input.get(CONF_NICKNAME) or "").strip()[:14]
                        self._uuid = str(uuid.uuid4()).upper()
                        return await self.async_step_code()
                    errors[CONF_EMAIL] = "invalid_email"
        return self.async_show_form(
            step_id="account",
            data_schema=self.add_suggested_values_to_schema(ACCOUNT_SCHEMA, user_input or {}),
            errors=errors,
        )

    async def async_step_code(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            token, errors = await self._verify(user_input[CONF_CODE])
            if token:
                name = self._nickname or default_nickname(self._email)
                return self.async_create_entry(
                    title=name,
                    data={
                        CONF_TYPE: TYPE_ACCOUNT,
                        CONF_EMAIL: self._email,
                        CONF_NICKNAME: name,
                        CONF_UUID: self._uuid,
                        CONF_TOKEN: token,
                    },
                )
        return self.async_show_form(
            step_id="code",
            data_schema=CODE_SCHEMA,
            errors=errors,
            description_placeholders={"email": self._email},
        )

    async def _verify(self, raw_code: str) -> tuple[str | None, dict[str, str]]:
        code = "".join(str(raw_code).split())
        try:
            token = await self._client().verify_code(self._email, self._uuid, code)
        except LuxerError:
            return None, {"base": "cannot_connect"}
        if token:
            return token, {}
        # A refused code is spent, so a fresh one is sent straight away.
        try:
            await self._client().request_code(self._email)
        except LuxerError:
            pass
        return None, {CONF_CODE: "invalid_code"}

    # ----- signing in again -----

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        self._email = entry_data[CONF_EMAIL]
        self._uuid = entry_data.get(CONF_UUID) or str(uuid.uuid4()).upper()
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Ask before emailing a code, so a code is only sent when someone is there to use it."""
        errors: dict[str, str] = {}
        if user_input is not None:
            try:
                sent = await self._client().request_code(self._email)
            except LuxerError:
                sent = False
            if sent:
                return await self.async_step_reauth_code()
            errors["base"] = "cannot_connect"
        return self.async_show_form(
            step_id="reauth_confirm", errors=errors, description_placeholders={"email": self._email}
        )

    async def async_step_reauth_code(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            token, errors = await self._verify(user_input[CONF_CODE])
            if token:
                return self.async_update_reload_and_abort(
                    self._get_reauth_entry(), data_updates={CONF_TOKEN: token, CONF_UUID: self._uuid}
                )
        return self.async_show_form(
            step_id="reauth_code",
            data_schema=CODE_SCHEMA,
            errors=errors,
            description_placeholders={"email": self._email},
        )

    # ----- TRMNL display -----

    async def async_step_trmnl(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        await self.async_set_unique_id(TYPE_TRMNL)
        self._abort_if_unique_id_configured()
        errors: dict[str, str] = {}
        if user_input is not None:
            url = user_input[CONF_WEBHOOK_URL].strip()
            if _valid_webhook(url):
                return self.async_create_entry(title="TRMNL display", data={CONF_TYPE: TYPE_TRMNL, CONF_WEBHOOK_URL: url})
            errors[CONF_WEBHOOK_URL] = "invalid_webhook"
        return self.async_show_form(step_id="trmnl", data_schema=TRMNL_SCHEMA, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return LuxerOneOptionsFlow()


class LuxerOneOptionsFlow(OptionsFlow):
    """Change an account's nickname, or the display's webhook address."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        entry = self.config_entry
        errors: dict[str, str] = {}
        if entry.data.get(CONF_TYPE) == TYPE_TRMNL:
            if user_input is not None:
                url = user_input[CONF_WEBHOOK_URL].strip()
                if _valid_webhook(url):
                    return self.async_create_entry(data={CONF_WEBHOOK_URL: url})
                errors[CONF_WEBHOOK_URL] = "invalid_webhook"
            current = {CONF_WEBHOOK_URL: entry.options.get(CONF_WEBHOOK_URL) or entry.data.get(CONF_WEBHOOK_URL, "")}
            return self.async_show_form(
                step_id="init",
                data_schema=self.add_suggested_values_to_schema(TRMNL_SCHEMA, user_input or current),
                errors=errors,
            )
        if user_input is not None:
            name = (user_input.get(CONF_NICKNAME) or "").strip()[:14]
            return self.async_create_entry(data={CONF_NICKNAME: name})
        current = {CONF_NICKNAME: entry.options.get(CONF_NICKNAME) or entry.data.get(CONF_NICKNAME, "")}
        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(vol.Schema({vol.Optional(CONF_NICKNAME): str}), current),
        )
