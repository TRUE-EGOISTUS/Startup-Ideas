from app.models import ModeratorInvitation, Notification, User, UserRole


def test_moderator_invitation_resend_accept_and_revoke_flow(
    client, db_session, user_factory, authenticate, monkeypatch
):
    root = user_factory(
        email="moderator-root@example.com",
        username="moderator-root",
        is_superuser=True,
    )
    raw_tokens = iter(["initial-invite-token", "resent-invite-token"])
    sent = []
    monkeypatch.setattr("app.users.secrets.token_urlsafe", lambda _: next(raw_tokens))
    monkeypatch.setattr(
        "app.users.send_moderator_invitation_email",
        lambda email, token: sent.append((email, token)),
    )

    authenticate(client, root)
    created = client.post(
        "/users/admin/moderator-invitations",
        params={"email": "new-moderator@example.com"},
    )
    assert created.status_code == 200
    invitation = db_session.query(ModeratorInvitation).one()
    initial_hash = invitation.token_hash
    assert sent[-1] == ("new-moderator@example.com", "initial-invite-token")

    resent = client.post(
        f"/users/admin/moderator-invitations/{invitation.id}/resend"
    )
    assert resent.status_code == 200
    db_session.refresh(invitation)
    assert invitation.token_hash != initial_hash
    assert sent[-1] == ("new-moderator@example.com", "resent-invite-token")
    listed = client.get("/users/admin/moderators")
    assert listed.status_code == 200
    assert listed.json()["invitations"][0]["email"] == "new-moderator@example.com"

    accepted = client.post(
        "/users/accept-moderator-invitation",
        params={"token": "resent-invite-token"},
        json={"username": "new-moderator", "password": "Strong-password-123"},
    )
    assert accepted.status_code == 200
    created_user = db_session.query(User).filter_by(username="new-moderator").one()
    assert accepted.json()["can_moderate_companies"] is True
    assert accepted.json()["role"] == "specialist"
    assert created_user.is_verified is True
    assert created_user.specialist_profile is not None
    assert invitation.accepted_at is not None

    assert client.post(
        f"/users/admin/moderator-invitations/{invitation.id}/resend"
    ).status_code == 404
    assert client.post(
        "/users/accept-moderator-invitation",
        params={"token": "resent-invite-token"},
        json={"username": "another-name", "password": "Strong-password-123"},
    ).status_code == 400


def test_superuser_can_grant_and_revoke_moderator_privileges(
    client, db_session, user_factory, authenticate
):
    root = user_factory(
        email="grant-root@example.com",
        username="grant-root",
        is_superuser=True,
    )
    candidate = user_factory(email="candidate@example.com", username="candidate")
    company = user_factory(
        email="moderation-company@example.com",
        username="moderation-company",
        role=UserRole.COMPANY,
        verification_status="pending",
        is_verified=False,
    )
    authenticate(client, root)

    candidates = client.get(
        "/users/admin/moderator-candidates",
        params={"search": "candidate"},
    )
    assert candidates.status_code == 200
    assert [item["id"] for item in candidates.json()] == [candidate.id]

    granted = client.post(f"/users/admin/moderators/{candidate.id}/grant")
    assert granted.status_code == 200
    db_session.refresh(candidate)
    assert candidate.can_moderate_companies is True

    approved = client.post(
        f"/users/admin/company-verifications/{company.id}/approve"
    )
    assert approved.status_code == 200
    db_session.refresh(company)
    assert company.verification_status == "verified"

    revoked = client.post(f"/users/admin/moderators/{candidate.id}/revoke")
    assert revoked.status_code == 200
    db_session.refresh(candidate)
    assert candidate.can_moderate_companies is False
    assert candidate.token_version == 1
    assert db_session.query(Notification).filter_by(
        user_id=candidate.id,
        notification_type="moderator_granted",
    ).count() == 1
    assert db_session.query(Notification).filter_by(
        user_id=candidate.id,
        notification_type="moderator_revoked",
    ).count() == 1
