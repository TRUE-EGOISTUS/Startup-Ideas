from app.auth import create_access_token, get_password_hash, verify_password
from app.models import Notification, User, UserRole


def test_company_moderation_is_available_to_moderators(
    client, db_session, user_factory, authenticate
):
    moderator = user_factory(
        email="moderator@example.com",
        username="moderator",
        can_moderate_companies=True,
    )
    company = user_factory(
        email="pending-company@example.com",
        username="pending-company",
        role=UserRole.COMPANY,
        verification_status="pending",
        is_verified=False,
    )

    authenticate(client, moderator)
    approved = client.post(f"/users/admin/company-verifications/{company.id}/approve")
    assert approved.status_code == 200
    db_session.refresh(company)
    assert company.verification_status == "verified"
    assert db_session.query(Notification).filter_by(
        user_id=company.id,
        notification_type="company_approved",
    ).count() == 1



def test_blocking_invalidates_existing_sessions_and_superuser_cannot_be_blocked(
    client, db_session, user_factory, authenticate
):
    superuser = user_factory(
        email="root@example.com",
        username="root",
        is_superuser=True,
    )
    target = user_factory(email="target@example.com", username="target")
    old_token = create_access_token({
        "sub": target.email,
        "token_version": target.token_version,
    })

    authenticate(client, superuser)
    blocked = client.post(f"/users/admin/accounts/{target.id}/block")
    assert blocked.status_code == 200
    db_session.refresh(target)
    assert target.is_active is False
    assert target.token_version == 1

    assert client.post(f"/users/admin/accounts/{superuser.id}/block").status_code == 400
    client.cookies.set("access_token", old_token)
    assert client.get("/users/me").status_code == 403

    authenticate(client, superuser)
    unblocked = client.post(f"/users/admin/accounts/{target.id}/unblock")
    assert unblocked.status_code == 200
    db_session.refresh(target)
    assert target.is_active is True
    client.cookies.set("access_token", old_token)
    assert client.get("/users/me").status_code == 401


def test_password_change_invalidates_old_access_token(
    client, db_session, user_factory, authenticate
):
    user = user_factory(email="password@example.com", username="password-user")
    user.hashed_password = get_password_hash("old-password-1")
    db_session.commit()
    authenticate(client, user)

    changed = client.post(
        "/users/me/change-password",
        json={"old_password": "old-password-1", "new_password": "new-password-2"},
    )

    assert changed.status_code == 200
    db_session.refresh(user)
    assert user.token_version == 1
    assert verify_password("new-password-2", user.hashed_password)
    assert client.get("/users/me").status_code == 401


def test_specialist_profile_update_is_role_checked(
    client, user_factory, authenticate
):
    specialist = user_factory(email="profile@example.com", username="profile-user")
    authenticate(client, specialist)

    updated = client.put(
        "/users/me/profile/specialist",
        json={"bio": "Experienced specialist", "skills": "Python, SQL"},
    )
    assert updated.status_code == 200
    assert updated.json()["bio"] == "Experienced specialist"

    denied = client.put(
        "/users/me/profile/company",
        json={"company_name": "Not permitted"},
    )
    assert denied.status_code == 403
