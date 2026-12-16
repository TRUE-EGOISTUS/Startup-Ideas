from app.config import settings
from app.models import User


def test_registration_verification_and_login(client, db_session, monkeypatch):
    sent_tokens = []
    monkeypatch.setattr(
        "app.auth.send_verification_email",
        lambda email, token: sent_tokens.append((email, token)),
    )
    monkeypatch.setattr(settings, "COOKIE_SECURE", False)

    registration = client.post(
        "/auth/register",
        json={
            "email": "specialist@example.com",
            "username": "specialist",
            "password": "Strong-test-password-1",
            "role": "specialist",
        },
    )

    assert registration.status_code == 200, registration.text
    assert registration.json()["email"] == "specialist@example.com"
    assert sent_tokens[0][0] == "specialist@example.com"
    user = db_session.query(User).filter_by(email="specialist@example.com").one()
    assert user.is_verified is False

    assert client.get("/auth/verify-email", params={"token": sent_tokens[0][1]}).status_code == 405
    verification = client.post(
        "/auth/verify-email",
        params={"token": sent_tokens[0][1]},
    )
    assert verification.status_code == 200
    assert user.is_verified is True

    invalid_login = client.post(
        "/auth/login",
        data={"username": user.email, "password": "incorrect"},
    )
    assert invalid_login.status_code == 401

    login = client.post(
        "/auth/login",
        data={"username": user.username, "password": "Strong-test-password-1"},
    )
    assert login.status_code == 200
    assert "httponly" in login.headers["set-cookie"].lower()

    profile = client.get("/users/me")
    assert profile.status_code == 200
    assert profile.json()["email"] == user.email
