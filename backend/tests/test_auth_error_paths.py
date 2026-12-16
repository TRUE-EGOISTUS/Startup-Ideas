from datetime import datetime, timedelta, timezone

from app.auth import create_access_token, jwt
from app.config import settings
from app.models import CompanyProfile, User


def test_registration_rejects_duplicate_email_and_username(client, monkeypatch):
    monkeypatch.setattr("app.auth.send_verification_email", lambda *_: None)
    payload = {
        "email": "duplicate-check@example.com",
        "username": "duplicate-check",
        "password": "Strong-password-123",
        "role": "specialist",
    }
    assert client.post("/auth/register", json=payload).status_code == 200
    duplicate_email = client.post(
        "/auth/register",
        json={**payload, "username": "different-name"},
    )
    assert duplicate_email.status_code == 400
    duplicate_username = client.post(
        "/auth/register",
        json={**payload, "email": "different@example.com"},
    )
    assert duplicate_username.status_code == 400


def test_registration_rolls_back_when_verification_mail_fails(
    client, db_session, monkeypatch
):
    def fail_sending(*_):
        raise RuntimeError("mail service unavailable")

    monkeypatch.setattr("app.auth.send_verification_email", fail_sending)
    response = client.post(
        "/auth/register",
        json={
            "email": "mail-failure@example.com",
            "username": "mail-failure",
            "password": "Strong-password-123",
            "role": "company",
        },
    )
    assert response.status_code == 503
    assert db_session.query(User).filter_by(email="mail-failure@example.com").first() is None
    assert db_session.query(CompanyProfile).count() == 0


def test_email_verification_rejects_wrong_and_expired_token_types(client):
    wrong_type = create_access_token({"sub": "someone@example.com"})
    assert client.post(
        "/auth/verify-email",
        params={"token": wrong_type},
    ).status_code == 400

    expired = jwt.encode(
        {
            "sub": "someone@example.com",
            "type": "email_verification",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    assert client.post(
        "/auth/verify-email",
        params={"token": expired},
    ).status_code == 400
