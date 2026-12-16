from uuid import uuid4

from app.models import Message, Project, ProjectMember, ProjectMessage, Task, UserRole


def test_task_chat_is_limited_to_task_participants(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="chat-author@example.com",
        username="chat-author",
        role=UserRole.COMPANY,
    )
    specialist = user_factory(email="chat-worker@example.com", username="chat-worker")
    outsider = user_factory(email="chat-outsider@example.com", username="chat-outsider")
    task = Task(
        display_id=1,
        title="Chat task",
        author_id=author.id,
        assigned_to_id=specialist.id,
        execution_mode="classic",
        status="in_progress",
        visibility="public",
    )
    db_session.add(task)
    db_session.commit()

    authenticate(client, author)
    created = client.post(
        f"/tasks/{task.id}/messages/",
        json={"text": "Status update"},
    )
    assert created.status_code == 200
    assert created.json()["sender_name"] == author.username

    authenticate(client, specialist)
    messages = client.get(f"/tasks/{task.id}/messages/")
    assert messages.status_code == 200
    assert [item["text"] for item in messages.json()] == ["Status update"]

    authenticate(client, outsider)
    denied = client.get(f"/tasks/{task.id}/messages/")
    assert denied.status_code == 403
    assert db_session.query(Message).filter_by(task_id=task.id).count() == 1


def test_project_chat_requires_membership_and_validates_channel(
    client, db_session, user_factory, authenticate, monkeypatch, tmp_path
):
    creator = user_factory(
        email="project-creator@example.com",
        username="project-creator",
        role=UserRole.COMPANY,
    )
    member = user_factory(email="project-member@example.com", username="project-member")
    outsider = user_factory(email="project-outsider@example.com", username="project-outsider")
    project = Project(
        id=uuid4(),
        display_id=1,
        name="Team project",
        created_by=creator.id,
    )
    db_session.add(project)
    db_session.flush()
    db_session.add_all([
        ProjectMember(project_id=project.id, user_id=creator.id, role="author"),
        ProjectMember(project_id=project.id, user_id=member.id, role="developer"),
    ])
    db_session.commit()

    authenticate(client, creator)
    created = client.post(
        f"/projects/{project.id}/messages",
        json={"text": "Implementation started", "channel": " Team "},
    )
    assert created.status_code == 200
    assert created.json()["sender_name"] == creator.username
    assert created.json()["channel"] == "team"
    message_id = created.json()["id"]

    monkeypatch.setattr("app.chat.CHAT_ATTACHMENT_DIR", tmp_path)
    uploaded = client.post(
        f"/projects/{project.id}/messages/{message_id}/attachment",
        files={"file": ("notes.txt", b"private project attachment", "text/plain")},
    )
    assert uploaded.status_code == 200
    attachment_url = uploaded.json()["attachment_url"]
    assert attachment_url == f"/projects/{project.id}/messages/{message_id}/attachment"

    authenticate(client, member)
    messages = client.get(f"/projects/{project.id}/messages")
    assert messages.status_code == 200
    assert [item["text"] for item in messages.json()] == ["Implementation started"]
    download = client.get(attachment_url)
    assert download.status_code == 200
    assert download.content == b"private project attachment"
    assert download.headers["cache-control"] == "private, no-store"

    authenticate(client, outsider)
    denied = client.post(
        f"/projects/{project.id}/messages",
        json={"text": "Unauthorized"},
    )
    assert denied.status_code == 403
    assert client.get(attachment_url).status_code == 403
    assert db_session.query(ProjectMessage).filter_by(project_id=project.id).count() == 1
