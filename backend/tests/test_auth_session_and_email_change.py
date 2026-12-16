import pytest
from fastapi import HTTPException

from app.auth import (
    create_access_token,
    create_email_change_token,
    create_refresh_token,
    get_current_user_from_token,
    get_password_hash,
)
from app.config import settings


def test_email_change_requires_confirmation_and_revokes_old_session(
    client, db_session, user_factory, authenticate, monkeypatch
):
    user = user_factory(email="old-address@example.com", username="email-change-user")
    sent = []
    monkeypatch.setattr(
        "app.users.send_verification_email",
        lambda email, token: sent.append((email, token)),
    )
    monkeypatch.setattr(settings, "COOKIE_SECURE", False)
    authenticate(client, user)
    old_access_token = client.cookies.get("access_token")

    requested = client.put(
        "/users/me",
        json={"email": "new-address@example.com"},
    )
    assert requested.status_code == 200
    db_session.refresh(user)
    assert user.email == "old-address@example.com"
    assert user.pending_email == "new-address@example.com"
    assert sent[0][0] == "new-address@example.com"

    confirmed = client.post(
        "/auth/verify-email",
        params={"token": sent[0][1]},
    )
    assert confirmed.status_code == 200
    db_session.refresh(user)
    assert user.email == "new-address@example.com"
    assert user.pending_email is None
    assert user.token_version == 1
    assert "access_token" in confirmed.headers["set-cookie"]
    assert client.get("/users/me").status_code == 200

    with pytest.raises(HTTPException) as error:
        get_current_user_from_token(old_access_token, db_session)
    assert error.value.status_code == 401


def test_email_change_rejects_an_address_already_used_by_another_user(
    client, db_session, user_factory, authenticate
):
    user = user_factory(email="change-owner@example.com", username="change-owner")
    existing = user_factory(email="already-used@example.com", username="already-used")
    user.pending_email = existing.email
    db_session.commit()

    authenticate(client, user)
    token = create_email_change_token(user.id, existing.email)
    response = client.post("/auth/verify-email", params={"token": token})

    assert response.status_code == 409
    db_session.refresh(user)
    assert user.email == "change-owner@example.com"
    assert user.pending_email == existing.email


def test_refresh_rotates_access_cookie_and_rejects_revoked_refresh_token(
    client, db_session, user_factory, monkeypatch
):
    monkeypatch.setattr(settings, "COOKIE_SECURE", False)
    user = user_factory(email="refresh@example.com", username="refresh-user")
    refresh = create_refresh_token({
        "sub": user.email,
        "token_version": user.token_version,
    })
    client.cookies.set("refresh_token", refresh)

    refreshed = client.post("/auth/refresh")
    assert refreshed.status_code == 200
    assert "access_token" in refreshed.headers["set-cookie"]
    assert client.get("/users/me").status_code == 200

    user.token_version += 1
    db_session.commit()
    client.cookies.set("refresh_token", refresh)
    revoked = client.post("/auth/refresh")
    assert revoked.status_code == 401


def test_refresh_requires_valid_cookie_type_and_active_user(
    client, db_session, user_factory
):
    assert client.post("/auth/refresh").status_code == 401

    user = user_factory(email="refresh-invalid@example.com", username="refresh-invalid")
    client.cookies.set(
        "refresh_token",
        create_access_token({"sub": user.email, "token_version": user.token_version}),
    )
    assert client.post("/auth/refresh").status_code == 401

    user.is_active = False
    db_session.commit()
    client.cookies.set(
        "refresh_token",
        create_refresh_token({"sub": user.email, "token_version": user.token_version}),
    )
    assert client.post("/auth/refresh").status_code == 401


def test_login_rejects_unverified_and_disabled_users(client, db_session, user_factory):
    unverified = user_factory(
        email="unverified@example.com",
        username="unverified",
        is_verified=False,
    )
    unverified.hashed_password = get_password_hash("Valid-password-123")
    disabled = user_factory(email="disabled@example.com", username="disabled")
    disabled.hashed_password = get_password_hash("Valid-password-123")
    disabled.is_active = False
    db_session.commit()

    for email in (unverified.email, disabled.email):
        response = client.post(
            "/auth/login",
            data={"username": email, "password": "Valid-password-123"},
        )
        assert response.status_code == 403
