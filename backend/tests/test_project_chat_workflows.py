from uuid import uuid4

from app.models import (
    Notification,
    Project,
    ProjectMember,
    ProjectMessage,
    ProjectMessageReaction,
    UserRole,
)


def test_project_announcement_pinning_reactions_read_and_search(
    client, db_session, user_factory, authenticate
):
    creator = user_factory(
        email="chatflow-creator@example.test",
        username="chatflow-creator",
        role=UserRole.COMPANY,
    )
    member = user_factory(email="chatflow-member@example.test", username="chatflow-member")
    project = Project(
        id=uuid4(),
        display_id=1,
        name="Chat workflow project",
        created_by=creator.id,
    )
    db_session.add(project)
    db_session.flush()
    db_session.add_all([
        ProjectMember(project_id=project.id, user_id=creator.id, role="author"),
        ProjectMember(project_id=project.id, user_id=member.id, role="developer"),
    ])
    db_session.commit()

    authenticate(client, member)
    assert client.post(
        f"/projects/{project.id}/messages/announce",
        json={"text": "Not authorized"},
    ).status_code == 403
    first = client.post(
        f"/projects/{project.id}/messages",
        json={"text": "  Planning sprint one  ", "channel": " Team "},
    )
    assert first.status_code == 200
    assert first.json()["text"] == "Planning sprint one"
    first_id = first.json()["id"]
    assert first.json()["channel"] == "team"
    assert client.post(
        f"/projects/{project.id}/messages",
        json={"text": "Invalid channel", "channel": "not a channel"},
    ).status_code == 400

    authenticate(client, creator)
    announcement = client.post(
        f"/projects/{project.id}/messages/announce",
        json={"text": "  Release Friday  "},
    )
    assert announcement.status_code == 200
    assert announcement.json()["is_announcement"] is True
    announcement_id = announcement.json()["id"]
    assert client.get(f"/projects/{project.id}/announcements").json()[0]["text"] == "Release Friday"
    assert db_session.query(Notification).filter_by(
        user_id=member.id,
        notification_type="project_announcement",
    ).count() == 1

    pinned = client.post(
        f"/projects/{project.id}/messages/{announcement_id}/pin"
    )
    assert pinned.status_code == 200
    assert pinned.json()["is_pinned"] is True
    unpinned = client.post(
        f"/projects/{project.id}/messages/{announcement_id}/pin"
    )
    assert unpinned.json()["is_pinned"] is False
    assert client.post(
        f"/projects/{project.id}/messages/{first_id}/pin"
    ).status_code == 404

    authenticate(client, member)
    reaction = client.post(
        f"/projects/{project.id}/messages/{first_id}/reactions",
        json={"emoji": "👍"},
    )
    assert reaction.status_code == 200
    assert reaction.json()["active"] is True
    removed_reaction = client.post(
        f"/projects/{project.id}/messages/{first_id}/reactions",
        json={"emoji": "👍"},
    )
    assert removed_reaction.json()["active"] is False
    assert db_session.query(ProjectMessageReaction).filter_by(
        message_id=first_id,
        user_id=member.id,
    ).count() == 0

    read = client.post(f"/projects/{project.id}/messages/read")
    assert read.status_code == 200
    db_session.refresh(db_session.query(ProjectMessage).filter_by(id=first_id).one())
    messages = client.get(
        f"/projects/{project.id}/messages",
        params={"search": "sprint", "channel": "team"},
    )
    assert messages.status_code == 200
    assert [item["id"] for item in messages.json()] == [first_id]
    all_messages = client.get(f"/projects/{project.id}/messages").json()
    announcement_message = next(item for item in all_messages if item["id"] == announcement_id)
    assert announcement_message["read_at"] is not None
    assert client.get(
        f"/projects/{project.id}/messages",
        params={"after_id": first_id, "before_id": announcement_id},
    ).status_code == 400
