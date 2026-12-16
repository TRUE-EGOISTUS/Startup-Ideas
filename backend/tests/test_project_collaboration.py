from uuid import uuid4

from app.models import Notification, Project, ProjectInvite, ProjectMember, UserRole


def create_project(db_session, creator):
    project = Project(
        id=uuid4(),
        display_id=1,
        name="Collaboration project",
        created_by=creator.id,
        roles_needed="Designer, Developer, Marketing",
        roles_specialists="Designer, Developer",
        roles_companies="Marketing",
    )
    db_session.add(project)
    db_session.flush()
    db_session.add(ProjectMember(project_id=project.id, user_id=creator.id, role="author"))
    db_session.commit()
    return project


def test_invitation_acceptance_role_change_and_leaving_project(
    client, db_session, user_factory, authenticate
):
    creator = user_factory(
        email="collab-creator@example.test",
        username="collab-creator",
        role=UserRole.COMPANY,
    )
    specialist = user_factory(email="collab-specialist@example.test", username="collab-specialist")
    project = create_project(db_session, creator)

    authenticate(client, creator)
    invitation = client.post(
        f"/ideas/projects/{project.id}/invite/{specialist.id}",
        params={"role": " Designer "},
    )
    assert invitation.status_code == 200
    invitation_id = invitation.json()["invite_id"]
    assert db_session.query(Notification).filter_by(
        user_id=specialist.id,
        notification_type="project_invitation_received",
    ).count() == 1
    assert client.post(
        f"/ideas/projects/{project.id}/invite/{specialist.id}",
        params={"role": "Developer"},
    ).status_code == 400

    authenticate(client, specialist)
    invites = client.get("/ideas/projects/invitations/my")
    assert invites.status_code == 200
    assert invites.json()[0]["project_name"] == project.name
    assert client.get(f"/ideas/projects/{project.id}/members").status_code == 403
    accepted = client.post(
        f"/ideas/projects/{project.id}/invite/{invitation_id}/accept"
    )
    assert accepted.status_code == 200
    assert db_session.query(ProjectInvite).filter_by(id=invitation_id).one().status == "accepted"
    member = db_session.query(ProjectMember).filter_by(
        project_id=project.id,
        user_id=specialist.id,
    ).one()
    assert member.role == "Designer"
    assert client.get(f"/ideas/projects/{project.id}/members").status_code == 200

    authenticate(client, creator)
    changed = client.patch(
        f"/ideas/projects/{project.id}/members/{specialist.id}/role",
        params={"role": "Developer"},
    )
    assert changed.status_code == 200
    assert changed.json()["role"] == "Developer"
    assert client.delete(
        f"/ideas/projects/{project.id}/roles",
        params={"role": "Developer", "account_type": "specialist"},
    ).status_code == 400

    authenticate(client, specialist)
    left = client.delete(f"/ideas/projects/{project.id}/members/me")
    assert left.status_code == 200
    assert db_session.query(ProjectMember).filter_by(
        project_id=project.id,
        user_id=specialist.id,
    ).first() is None

    authenticate(client, creator)
    removed_role = client.delete(
        f"/ideas/projects/{project.id}/roles",
        params={"role": "Developer", "account_type": "specialist"},
    )
    assert removed_role.status_code == 200
    db_session.refresh(project)
    assert project.roles_specialists == "Designer"
    assert project.roles_needed == "Designer, Marketing"
    assert db_session.query(Notification).filter_by(
        user_id=specialist.id,
        notification_type="project_role_changed",
    ).count() == 1


def test_project_invitation_rejection_and_member_removal(
    client, db_session, user_factory, authenticate
):
    creator = user_factory(
        email="remove-creator@example.test",
        username="remove-creator",
        role=UserRole.COMPANY,
    )
    first = user_factory(email="reject-member@example.test", username="reject-member")
    second = user_factory(email="remove-member@example.test", username="remove-member")
    project = create_project(db_session, creator)

    authenticate(client, creator)
    first_invite = client.post(
        f"/ideas/projects/{project.id}/invite/{first.id}",
        params={"role": "Designer"},
    ).json()["invite_id"]
    second_invite = client.post(
        f"/ideas/projects/{project.id}/invite/{second.id}",
        params={"role": "Developer"},
    ).json()["invite_id"]

    authenticate(client, first)
    rejected = client.post(
        f"/ideas/projects/{project.id}/invite/{first_invite}/reject"
    )
    assert rejected.status_code == 200
    assert db_session.query(ProjectInvite).filter_by(id=first_invite).one().status == "rejected"

    second_invite_record = db_session.query(ProjectInvite).filter_by(id=second_invite).one()
    authenticate(client, second)
    assert client.post(
        f"/ideas/projects/{project.id}/invite/{second_invite}/accept"
    ).status_code == 200

    authenticate(client, creator)
    assert client.delete(
        f"/ideas/projects/{project.id}/members/{second.id}"
    ).status_code == 200
    assert db_session.query(ProjectMember).filter_by(
        project_id=project.id,
        user_id=second.id,
    ).first() is None
    assert second_invite_record.status == "accepted"
    assert db_session.query(Notification).filter_by(
        user_id=creator.id,
        notification_type="project_invitation_rejected",
    ).count() == 1
    assert db_session.query(Notification).filter_by(
        user_id=second.id,
        notification_type="project_member_removed",
    ).count() == 1
