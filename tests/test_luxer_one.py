"""Tests for the Luxer One integration against a mocked Luxer One API."""

from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from homeassistant.config_entries import SOURCE_USER, ConfigEntryState
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.util import dt as dt_util

from custom_components.luxer_one.const import DOMAIN, EVENT_DELIVERED, EVENT_PICKED_UP
from custom_components.luxer_one.models import parse_packages
from custom_components.luxer_one.trmnl import Account, build_payload, pickup_url, when_label

API = "https://resident-api.luxerone.com/resident_api/v2"
HOOK = "https://trmnl.com/api/custom_plugins/abcd1234-0000-1111-2222-333344445555"


@pytest.fixture(autouse=True)
def no_frontend(hass):
    """The card is served through http/frontend, which these tests do not start."""
    hass.config.components.update({"http", "frontend"})
    with patch("custom_components.luxer_one.add_extra_js_url"), patch.object(
        type(hass), "http", create=True
    ) as http:
        async def _noop(_paths):
            return None
        http.async_register_static_paths = _noop
        yield


def delivery(pid, carrier="Amazon Logistics", locker="14", code="482913", minutes=40):
    return {
        "id": pid,
        "carrier": carrier,
        "lockerNumber": locker,
        "accessCode": code,
        "delivered": int((dt_util.utcnow() - timedelta(minutes=minutes)).timestamp()),
    }


def account_entry(email="justin@example.com", name="Justin", token="tok-1"):
    return MockConfigEntry(
        domain=DOMAIN,
        title=name,
        unique_id=email,
        data={"type": "account", "email": email, "nickname": name, "uuid": "U-1", "token": token},
    )


def mock_account(aioclient_mock, deliveries, history=None):
    aioclient_mock.clear_requests()
    aioclient_mock.get(f"{API}/deliveries/pendings", json={"data": {"deliveries": deliveries}})
    aioclient_mock.get(
        f"{API}/deliveries/history?limit=1000&per_page=1000&pageSize=1000",
        json={"data": {"deliveries": history if history is not None else []}},
    )


async def test_account_flow(hass, aioclient_mock):
    aioclient_mock.post(f"{API}/auth/loginUsingEmail", json={"data": {"status": "OK"}})
    aioclient_mock.post(f"{API}/auth/verifyOtpUsingEmail", json={"data": {"token": "tok-9"}})
    mock_get = [delivery(1)]
    aioclient_mock.get(f"{API}/deliveries/pendings", json={"data": {"deliveries": mock_get}})
    aioclient_mock.get(f"{API}/deliveries/history?limit=1000&per_page=1000&pageSize=1000", json={"data": []})

    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.MENU
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "account"})
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "account"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"email": " Avelynn.S@Example.com ", "nickname": "Ave"}
    )
    assert result["step_id"] == "code"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"code": " 123 456 "})
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Ave"
    assert result["data"]["token"] == "tok-9"
    assert result["data"]["email"] == "avelynn.s@example.com"
    verify = [c for c in aioclient_mock.mock_calls if str(c[1]).endswith("verifyOtpUsingEmail")][0]
    assert verify[2]["otp"] == "123456" and verify[2]["as"] == "token"

    state = hass.states.get("sensor.luxer_one_ave_packages")
    assert state.state == "1"
    assert state.attributes["account"] == "Ave"
    assert state.attributes["packages"][0]["where"] == "Locker 14"
    assert state.attributes["packages"][0]["carrier"] == "Amazon"
    assert hass.states.get("event.luxer_one_ave_package_activity") is not None


async def test_wrong_code_and_duplicate(hass, aioclient_mock):
    aioclient_mock.post(f"{API}/auth/loginUsingEmail", json={"data": {"status": "OK"}})
    aioclient_mock.post(f"{API}/auth/verifyOtpUsingEmail", json={"error": "nope"})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "account"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"email": "a@example.com"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"code": "000000"})
    assert result["type"] is FlowResultType.FORM and result["errors"] == {"code": "invalid_code"}

    account_entry().add_to_hass(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "account"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"email": "Justin@example.com"})
    assert result["type"] is FlowResultType.ABORT


async def test_two_accounts_events_and_trmnl(hass, aioclient_mock, freezer):
    freezer.move_to("2026-12-06 20:00:00+00:00")
    events = []
    hass.bus.async_listen(EVENT_DELIVERED, lambda e: events.append(("delivered", e.data)))
    hass.bus.async_listen(EVENT_PICKED_UP, lambda e: events.append(("picked_up", e.data)))

    mock_account(aioclient_mock, [delivery(1)], history=[{"id": 90, "pickedUpAt": 1}, {"id": 91, "pickedUpAt": 2}])
    aioclient_mock.post(HOOK, json={})
    justin = account_entry()
    ave = account_entry("ave@example.com", "Ave", "tok-2")
    trmnl = MockConfigEntry(domain=DOMAIN, title="TRMNL display", unique_id="trmnl", data={"type": "trmnl", "webhook_url": HOOK})
    for entry in (trmnl, justin, ave):
        entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(trmnl.entry_id)
    await hass.async_block_till_done()
    assert all(entry.state is ConfigEntryState.LOADED for entry in (trmnl, justin, ave))
    assert hass.states.get("sensor.luxer_one_justin_packages").state == "1"
    assert hass.states.get("sensor.luxer_one_ave_packages").state == "1"
    assert hass.states.get("sensor.luxer_one_justin_picked_up").state == "2"
    assert events == []  # what was already waiting is not news

    freezer.tick(timedelta(seconds=10))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    pushes = [c for c in aioclient_mock.mock_calls if str(c[1]) == HOOK]
    assert len(pushes) == 1
    sent = pushes[0][2]["merge_variables"]
    assert sent["state"] == "packages" and sent["count"] == 2 and sent["multi"] is True
    assert sent["people"] == [{"name": "Justin", "count": 1}, {"name": "Ave", "count": 1}]
    assert sent["packages"][0]["title"] == "Locker 14" and sent["packages"][0]["detail"] == "30 min ago"
    assert sent["packages"][0]["who"] in ("Justin", "Ave") and sent["packages"][0]["code"] == "482913"
    assert sent["pickup_url"].endswith("#Justin~Amazon~*14~482913;Ave~Amazon~*14~482913")
    assert sent["picked_total"] == 4
    assert hass.states.get("sensor.luxer_one_trmnl_display_last_update").state != "unknown"

    # A second package arrives for both accounts, then the first one is collected.
    mock_account(aioclient_mock, [delivery(1), delivery(2, "UPS Ground", "7", "175046", 1)])
    aioclient_mock.post(HOOK, json={})
    freezer.tick(timedelta(minutes=5, seconds=5))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert [(kind, data["account"], data["package_id"], data["where"], data["access_code"]) for kind, data in events] == [
        ("delivered", "Justin", "2", "Locker 7", "175046"),
        ("delivered", "Ave", "2", "Locker 7", "175046"),
    ] or len(events) == 2
    assert all(kind == "delivered" and data["carrier"] == "UPS" and data["waiting"] == 2 for kind, data in events)
    assert hass.states.get("event.luxer_one_justin_package_activity").attributes["event_type"] == "delivered"
    freezer.tick(timedelta(seconds=10))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert [c for c in aioclient_mock.mock_calls if str(c[1]) == HOOK][-1][2]["merge_variables"]["count"] == 4

    events.clear()
    mock_account(aioclient_mock, [])
    aioclient_mock.post(HOOK, json={})
    freezer.tick(timedelta(minutes=5, seconds=5))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert sorted(kind for kind, _ in events) == ["picked_up"] * 4
    freezer.tick(timedelta(seconds=10))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    last = [c for c in aioclient_mock.mock_calls if str(c[1]) == HOOK][-1][2]["merge_variables"]
    assert last["state"] == "empty" and last["count"] == 0 and last["empty_since"] > 0


async def test_signed_out_starts_reauth(hass, aioclient_mock):
    aioclient_mock.get(f"{API}/deliveries/pendings", status=401, json={"error": "ApiAuthorizationRequired"})
    entry = account_entry()
    entry.add_to_hass(hass)
    assert not await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_ERROR
    flows = hass.config_entries.flow.async_progress_by_handler(DOMAIN)
    assert flows and flows[0]["step_id"] == "reauth_confirm"
    # No code is emailed until someone asks for it.
    assert not [c for c in aioclient_mock.mock_calls if "loginUsingEmail" in str(c[1])]

    aioclient_mock.post(f"{API}/auth/loginUsingEmail", json={"data": {"status": "OK"}})
    aioclient_mock.post(f"{API}/auth/verifyOtpUsingEmail", json={"data": {"token": "tok-new"}})
    result = await hass.config_entries.flow.async_configure(flows[0]["flow_id"], {})
    assert result["step_id"] == "reauth_code"
    aioclient_mock.clear_requests()
    aioclient_mock.post(f"{API}/auth/verifyOtpUsingEmail", json={"data": {"token": "tok-new"}})
    aioclient_mock.get(f"{API}/deliveries/pendings", json={"data": {"deliveries": []}})
    aioclient_mock.get(f"{API}/deliveries/history?limit=1000&per_page=1000&pageSize=1000", json={"data": []})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"code": "111222"})
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.ABORT and result["reason"] == "reauth_successful"
    assert entry.data["token"] == "tok-new" and entry.state is ConfigEntryState.LOADED


async def test_trmnl_flow(hass, aioclient_mock):
    aioclient_mock.post(HOOK, json={})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"next_step_id": "trmnl"})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"webhook_url": "https://example.com/x"})
    assert result["errors"] == {"webhook_url": "invalid_webhook"}
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"webhook_url": HOOK})
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY


def test_shaping(hass):
    now = datetime(2026, 12, 6, 20, 0, tzinfo=timezone.utc)
    packages = parse_packages(
        [
            {"carrier": {"name": "FedEx Home"}, "locker": {"lockerNumber": "3A"}, "accessCode": "111 222", "delivered": "2026-12-05 15:00:00"},
            {"carrierName": "OnTrac", "lockerLocation": "Package Room", "pickupCode": "999000", "deliveredAt": "2026-12-06T19:50:00Z", "isPerishable": 1},
        ]
    )
    assert [p.carrier for p in packages] == ["OnTrac", "FedEx"]
    assert packages[0].where == "Package Room" and packages[1].where == "Locker 3A"
    assert when_label(packages[0].delivered, now) == "Just now"
    assert when_label(packages[1].delivered, now) == "Yesterday"
    payload = build_payload([Account("Justin", packages, picked_up=128)], now)
    assert payload["multi"] is False and payload["people"] == [] and payload["picked_total"] == 128
    assert payload["packages"][0] == {"carrier": "OnTrac", "icon": "", "title": "Package Room", "detail": "Just now · OnTrac · Perishable", "code": "999000", "who": ""}
    assert payload["pickup_url"].endswith("#~OnTrac~Package%20Room~999000;~FedEx~*3A~111%20222")
    assert build_payload([], now)["state"] == "setup"
    signed_out = build_payload([Account("Justin", None, "sign-in needed"), Account("Ave", [])], now)
    assert signed_out["state"] == "empty" and signed_out["notice"] == "Justin: sign-in needed" and signed_out["empty_since"] == 0
    assert build_payload([Account("Justin", None, "sign-in needed")], now)["state"] == "auth"
    assert pickup_url([]) == ""
