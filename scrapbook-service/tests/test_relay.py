import base64
import time

from fastapi.testclient import TestClient

from app.main import app
from app.relay import MAX_GROUP_MEMBERS, relay_rate_limiter, relay_store

client = TestClient(app)


def _setup():
    relay_store.clear()
    relay_rate_limiter.clear()


def test_relay_full_lifecycle_all_acks_immediately_delete_blob():
    _setup()

    # 1. Alice creates an ephemeral group
    create_res = client.post(
        "/v1/relay/groups",
        json={
            "name": "Goa Trip 2026",
            "creator_member_id": "alice",
            "creator_display_name": "Alice",
        },
    )
    assert create_res.status_code == 200
    g = create_res.json()
    gid = g["group_id"]
    assert g["creator_token"]
    assert g["max_members"] == MAX_GROUP_MEMBERS

    # 2. Bob & Carol join via QR metadata
    assert (
        client.post(f"/v1/relay/groups/{gid}/join", json={"member_id": "bob", "display_name": "Bob"}).status_code
        == 200
    )
    assert (
        client.post(f"/v1/relay/groups/{gid}/join", json={"member_id": "carol", "display_name": "Carol"}).status_code
        == 200
    )

    # 3. Alice uploads an opaque encrypted blob (never plain JPEG)
    ciphertext = b"\x01\x99encrypted-payload-bytes\xfe\xff"
    iv_b64 = base64.b64encode(b"12byte_iv_01").decode("ascii")
    tag_b64 = base64.b64encode(b"16byte_auth_tag!").decode("ascii")
    up_res = client.post(
        f"/v1/relay/groups/{gid}/upload",
        json={
            "sender_member_id": "alice",
            "ciphertext_b64": base64.b64encode(ciphertext).decode("ascii"),
            "iv_b64": iv_b64,
            "auth_tag_b64": tag_b64,
            "mime_type": "image/jpeg",
        },
    )
    assert up_res.status_code == 200
    up_body = up_res.json()
    tx_id = up_body["transfer_id"]
    assert up_body["pending_member_ids"] == ["bob", "carol"]

    # Sender sees 0 pending; recipients each see 1 pending item
    assert client.get(f"/v1/relay/groups/{gid}/pending?member_id=alice").json()["items"] == []
    bob_pending = client.get(f"/v1/relay/groups/{gid}/pending?member_id=bob").json()["items"]
    assert len(bob_pending) == 1
    assert bob_pending[0]["transfer_id"] == tx_id

    # 4. Bob downloads raw encrypted stream
    dl_bob = client.get(f"/v1/relay/items/{tx_id}")
    assert dl_bob.status_code == 200
    assert dl_bob.content == ciphertext
    assert dl_bob.headers["x-relay-iv"] == iv_b64
    assert dl_bob.headers["x-relay-auth-tag"] == tag_b64

    # 5. Bob ACKs -> still retained for Carol
    ack_bob = client.post(f"/v1/relay/items/{tx_id}/ack", json={"member_id": "bob"}).json()
    assert ack_bob["deleted"] is False
    assert ack_bob["remaining_pending"] == 1
    assert client.get(f"/v1/relay/items/{tx_id}").status_code == 200

    # 6. Carol ACKs -> immediately purged from memory -> 404 on subsequent fetch
    ack_carol = client.post(f"/v1/relay/items/{tx_id}/ack", json={"member_id": "carol"}).json()
    assert ack_carol["deleted"] is True
    assert ack_carol["remaining_pending"] == 0
    assert client.get(f"/v1/relay/items/{tx_id}").status_code == 404
    assert relay_store.stats()["pending_items"] == 0


def test_relay_ttl_expiration_and_sweeper_purge():
    _setup()
    g = client.post(
        "/v1/relay/groups",
        json={"name": "Short TTL", "ttl_seconds": 5, "creator_member_id": "alice"},
    ).json()
    gid = g["group_id"]
    client.post(f"/v1/relay/groups/{gid}/join", json={"member_id": "bob", "display_name": "Bob"})

    up = client.post(
        f"/v1/relay/groups/{gid}/upload",
        json={
            "sender_member_id": "alice",
            "ciphertext_b64": base64.b64encode(b"secret").decode("ascii"),
            "iv_b64": base64.b64encode(b"123456789012").decode("ascii"),
            "auth_tag_b64": base64.b64encode(b"1234567890123456").decode("ascii"),
            "ttl_seconds": 1,
        },
    ).json()
    tx_id = up["transfer_id"]
    assert client.get(f"/v1/relay/items/{tx_id}").status_code == 200

    # Simulate passing of TTL -> sweeper purges un-acked item cleanly
    purged_items = relay_store.purge_expired(now=time.time() + 2.0)
    assert purged_items >= 1
    assert client.get(f"/v1/relay/items/{tx_id}").status_code == 404

    # Past group TTL -> entire group & items purged
    purged_group = relay_store.purge_expired(now=time.time() + 10.0)
    assert purged_group >= 1
    assert client.get(f"/v1/relay/groups/{gid}/pending?member_id=bob").status_code == 404


def test_relay_member_limit_blob_cap_and_rate_limiting(monkeypatch):
    _setup()
    monkeypatch.setenv("MAX_RELAY_BLOB_BYTES", "32")
    monkeypatch.setenv("RELAY_RATE_LIMIT_MAX_REQUESTS", "40")

    g = client.post(
        "/v1/relay/groups",
        json={"name": "Big Group", "creator_member_id": "m0"},
    ).json()
    gid = g["group_id"]

    # Fill up to MAX_GROUP_MEMBERS (creator + 19 peers = 20)
    for i in range(1, MAX_GROUP_MEMBERS):
        res = client.post(f"/v1/relay/groups/{gid}/join", json={"member_id": f"m{i}", "display_name": f"U{i}"})
        assert res.status_code == 200

    # 21st member rejected
    full_res = client.post(f"/v1/relay/groups/{gid}/join", json={"member_id": "m_overflow", "display_name": "Extra"})
    assert full_res.status_code == 409

    # Oversized blob rejected with 413
    too_big = client.post(
        f"/v1/relay/groups/{gid}/upload",
        json={
            "sender_member_id": "m0",
            "ciphertext_b64": base64.b64encode(b"x" * 64).decode("ascii"),
            "iv_b64": base64.b64encode(b"123456789012").decode("ascii"),
            "auth_tag_b64": base64.b64encode(b"1234567890123456").decode("ascii"),
        },
    )
    assert too_big.status_code == 413

    # Strict rate limiting returns 429 + Retry-After
    relay_rate_limiter.clear()
    monkeypatch.setenv("RELAY_RATE_LIMIT_MAX_REQUESTS", "2")
    assert client.post("/v1/relay/groups", json={"name": "R1"}).status_code == 200
    assert client.post("/v1/relay/groups", json={"name": "R2"}).status_code == 200
    limited = client.post("/v1/relay/groups", json={"name": "R3"})
    assert limited.status_code == 429
    assert "Retry-After" in limited.headers


def test_relay_sqlite_persistence_group_roster_and_optional_bearer_auth(tmp_path, monkeypatch):
    from app.relay import EphemeralRelayStore, UploadRelayItemRequest

    _setup()
    db_file = str(tmp_path / "relay_persist.db")

    # 1. Store instance 1 creates group + peer + encrypted item
    store1 = EphemeralRelayStore(db_path=db_file)
    g = store1.create_group("Ladakh Roadtrip", 3600, "alice", "Alice")
    gid = g["group_id"]
    store1.join_group(gid, "bob", "Bob")

    ciphertext = b"\xaa\xbbencrypted-restart-safe"
    up = store1.upload_item(
        gid,
        UploadRelayItemRequest(
            sender_member_id="alice",
            ciphertext_b64=base64.b64encode(ciphertext).decode("ascii"),
            iv_b64=base64.b64encode(b"123456789012").decode("ascii"),
            auth_tag_b64=base64.b64encode(b"1234567890123456").decode("ascii"),
        ),
        max_blob_bytes=1024 * 1024,
    )
    tx_id = up["transfer_id"]

    # 2. Simulate container restart by constructing a brand new EphemeralRelayStore on the same SQLite DB
    store2 = EphemeralRelayStore(db_path=db_file)
    roster = store2.get_group_summary(gid)
    assert [m["display_name"] for m in roster["members"]] == ["Alice", "Bob"]
    assert roster["pending_items"] == 1

    dl = store2.get_item_for_download(tx_id)
    assert dl["ciphertext"] == ciphertext

    ack = store2.ack_item(tx_id, "bob")
    assert ack["deleted"] is True
    assert store2.stats()["pending_items"] == 0

    # 3. Verify GET /v1/relay/groups/{gid} & optional Bearer token enforcement
    monkeypatch.setenv("SCRAPBOOK_API_TOKEN", "test-relay-secret")
    _setup()
    g_unauth = client.post("/v1/relay/groups", json={"name": "Protected"})
    assert g_unauth.status_code == 401

    headers = {"Authorization": "Bearer test-relay-secret"}
    g_auth = client.post(
        "/v1/relay/groups",
        headers=headers,
        json={"name": "Protected", "creator_display_name": "Shivam"},
    )
    assert g_auth.status_code == 200
    gid_auth = g_auth.json()["group_id"]

    summary_res = client.get(f"/v1/relay/groups/{gid_auth}", headers=headers)
    assert summary_res.status_code == 200
    assert summary_res.json()["members"][0]["display_name"] == "Shivam"
