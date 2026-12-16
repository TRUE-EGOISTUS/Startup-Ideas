from datetime import datetime, timezone

from app.models import (
    CompanyProfile,
    Task,
    TaskExecution,
    TaskResponseModel,
    UserRole,
)


def test_company_moderation_and_admin_account_search(
    client, db_session, user_factory, authenticate
):
    root = user_factory(
        email="users-admin@example.com",
        username="users-admin",
        is_superuser=True,
    )
    pending = user_factory(
        email="users-pending@example.com",
        username="users-pending",
        role=UserRole.COMPANY,
        verification_status="pending",
        is_verified=False,
    )
    rejected = user_factory(
        email="users-rejected@example.com",
        username="users-rejected",
        role=UserRole.COMPANY,
        verification_status="rejected",
        is_verified=False,
    )
    db_session.query(CompanyProfile).filter_by(user_id=pending.id).one().company_name = "Pending Startup"
    db_session.query(CompanyProfile).filter_by(user_id=rejected.id).one().company_name = "Rejected Startup"
    db_session.commit()
    authenticate(client, root)

    pending_list = client.get(
        "/users/admin/company-verifications",
        params={"status": "pending", "search": "Pending Startup"},
    )
    assert pending_list.status_code == 200
    assert [item["id"] for item in pending_list.json()] == [pending.id]

    rejected_result = client.post(
        f"/users/admin/company-verifications/{pending.id}/reject",
        params={"reason": "Missing company registration"},
    )
    assert rejected_result.status_code == 200
    db_session.refresh(pending)
    assert pending.verification_status == "rejected"
    assert pending.verification_rejection_reason == "Missing company registration"

    resubmitted = client.post(
        f"/users/admin/company-verifications/{pending.id}/resubmit"
    )
    assert resubmitted.status_code == 200
    db_session.refresh(pending)
    assert pending.verification_status == "pending"
    assert pending.verification_rejection_reason is None

    accounts = client.get(
        "/users/admin/accounts",
        params={"role": "company", "search": "users-rejected"},
    )
    assert accounts.status_code == 200
    assert [item["id"] for item in accounts.json()] == [rejected.id]
    assert all(item["id"] != root.id for item in client.get("/users/admin/accounts").json())

    authenticate(client, pending)
    assert client.get("/users/admin/accounts").status_code == 403


def test_home_specialists_skill_search_weekly_metrics_and_public_profile(
    client, db_session, user_factory, authenticate
):
    specialist = user_factory(
        email="home-specialist@example.com",
        username="home-specialist",
    )
    specialist.specialist_profile.skills = " React, UI   UX, react, "
    specialist.specialist_profile.bio = "Frontend developer"
    company = user_factory(
        email="home-company@example.com",
        username="home-company",
        role=UserRole.COMPANY,
    )
    task = Task(
        display_id=1,
        title="Weekly activity",
        author_id=company.id,
        status="open",
        visibility="public",
    )
    db_session.add(task)
    db_session.flush()
    now = datetime.now(timezone.utc)
    db_session.add_all([
        TaskResponseModel(
            task_id=task.id,
            user_id=specialist.id,
            message="Response",
            created_at=now,
        ),
        TaskExecution(
            task_id=task.id,
            user_id=specialist.id,
            rating=4,
            status="reviewed",
            created_at=now,
        ),
    ])
    db_session.commit()

    listing = client.get(
        "/users/specialists/home",
        params={"search": "Frontend home-specialist", "skill": " REACT "},
    )
    assert listing.status_code == 200
    assert listing.json() == [{
        "id": specialist.id,
        "username": specialist.username,
        "skills": ["react", "ui ux"],
        "avatar_url": None,
        "weekly_activity": 2,
        "weekly_rating": 4.0,
    }]
    assert client.get(
        "/users/specialists/home",
        params={"skill": "python"},
    ).json() == []

    authenticate(client, specialist)
    public_profile = client.get(f"/users/{specialist.id}")
    assert public_profile.status_code == 200
    assert public_profile.json()["specialist_profile"]["skills"] == " React, UI   UX, react, "
    assert client.get("/users/99999").status_code == 404
