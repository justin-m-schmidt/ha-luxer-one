"""Client for the Luxer One resident API.

Luxer One signs residents in with a one-time code sent by email. The token that
comes back is long-lived, and an account keeps one signed-in client at a time.
"""

from __future__ import annotations

import asyncio
from typing import Any

import aiohttp

from .const import API_BASE

TIMEOUT = aiohttp.ClientTimeout(total=20)


class LuxerError(Exception):
    """Luxer One could not be reached or answered unexpectedly."""


class LuxerAuthError(LuxerError):
    """The token was refused: the account has to sign in again."""


class LuxerOneClient:
    """Thin async wrapper around the endpoints the resident app uses."""

    def __init__(self, session: aiohttp.ClientSession, token: str | None = None) -> None:
        self._session = session
        self.token = token

    async def _request(
        self, method: str, path: str, body: dict[str, Any] | None = None, auth: bool = True
    ) -> tuple[int, dict[str, Any], Any]:
        headers = {"accept": "application/json", "content-type": "application/json"}
        if auth and self.token:
            headers["authorization"] = f"LuxerOneApi {self.token}"
        try:
            async with self._session.request(
                method, API_BASE + path, headers=headers, json=body, timeout=TIMEOUT
            ) as res:
                status = res.status
                try:
                    payload = await res.json(content_type=None)
                except (ValueError, aiohttp.ContentTypeError):
                    payload = {}
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise LuxerError(f"Could not reach Luxer One ({type(err).__name__})") from err
        if not isinstance(payload, dict):
            payload = {"data": payload}
        data = payload.get("data")
        if not isinstance(data, (dict, list)):
            data = payload
        if auth and (status in (401, 403) or payload.get("error") == "ApiAuthorizationRequired"):
            raise LuxerAuthError("Luxer One signed this client out")
        return status, payload, data

    async def request_code(self, email: str) -> bool:
        """Ask Luxer One to email a sign-in code. False when the address is not accepted."""
        _, payload, data = await self._request("POST", "/auth/loginUsingEmail", {"email": email}, auth=False)
        status = data.get("status") if isinstance(data, dict) else None
        return (status or payload.get("status")) == "OK"

    async def verify_code(self, email: str, uuid: str, code: str) -> str | None:
        """Trade the emailed code for a token. None when the code is refused."""
        _, payload, data = await self._request(
            "POST",
            "/auth/verifyOtpUsingEmail",
            {"email": email, "uuid": uuid, "otp": code, "as": "token"},
            auth=False,
        )
        token = (data.get("token") if isinstance(data, dict) else None) or payload.get("token")
        return token if isinstance(token, str) and token else None

    async def pending(self) -> list[dict[str, Any]]:
        """Packages waiting for pickup."""
        status, payload, data = await self._request("GET", "/deliveries/pendings")
        deliveries = None
        if isinstance(data, dict):
            deliveries = data.get("deliveries")
        if deliveries is None:
            deliveries = payload.get("deliveries")
        if deliveries is None and isinstance(data, list):
            deliveries = data
        if not isinstance(deliveries, list):
            raise LuxerError(f"Luxer One answered unexpectedly (HTTP {status})")
        return [d for d in deliveries if isinstance(d, dict)]

    async def history(self, query: str = "") -> list[dict[str, Any]] | None:
        """One page of the delivery history, or None when the answer holds no list."""
        _, _, data = await self._request("GET", f"/deliveries/history{query}")
        found: Any = None
        if isinstance(data, list):
            found = data
        elif isinstance(data, dict):
            for key in ("deliveries", "history", "packages"):
                if isinstance(data.get(key), list):
                    found = data[key]
                    break
            else:
                found = next((v for v in data.values() if isinstance(v, list)), None)
        if not isinstance(found, list):
            return None
        return [p for p in found if isinstance(p, dict)]
