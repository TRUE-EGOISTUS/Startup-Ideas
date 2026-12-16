import pytest
from fastapi import WebSocketDisconnect
from sqlalchemy.orm import sessionmaker
from uuid import uuid4

from app.chat import project_channel_subscriptions, project_chat_connections, task_chat_connections
from app.models import Message, Project, ProjectMember, ProjectMessage, Task, UserRole


def test_task_websocket_validates_messages_persists_and_cleans_subscriptions(
    client, db_session, user_factory, authenticate, monkeypatch
):
    author = user_factory(
        email="taskws-author@example.com",
        username="taskws-author",
        role=UserRole.COMPANY,
    )
    worker = user_factory(email="taskws-worker@example.com", username="taskws-worker")
    task = Task(
        display_id=1,
        title="Task websocket",
        author_id=author.id,
        assigned_to_id=worker.id,
        execution_mode="classic",
        status="in_progress",
    )
    db_session.add(task)
    db_session.commit()
    authenticate(client, worker)
    monkeypatch.setattr(
        "app.chat.SessionLocal",
        sessionmaker(bind=db_session.get_bind(), autoflush=False, expire_on_commit=False),
    )
    task_chat_connections.pop(task.id, None)

    with client.websocket_connect(f"/tasks/{task.id}/messages/ws") as websocket:
        websocket.send_text("not json")
        assert websocket.receive_json()["detail"] == "Invalid message format"
        websocket.send_json(["not", "an", "object"])
        assert websocket.receive_json()["detail"] == "Invalid message format"
        websocket.send_json({"text": "   "})
        assert "1-2000" in websocket.receive_json()["detail"]
        websocket.send_json({"text": "Invalid reply", "reply_to_id": "not-an-id"})
        assert websocket.receive_json()["detail"] == "Invalid reply_to_id"
        websocket.send_json({"text": "Valid text", "reply_to_id": 404})
        assert websocket.receive_json()["detail"] == "Reply target not found"
        websocket.send_json({"text": "Persisted websocket message", "client_id": "client-1"})
        result = websocket.receive_json()
        assert result["type"] == "message"
        assert result["client_id"] == "client-1"
        assert result["sender_name"] == worker.username

    assert db_session.query(Message).filter_by(
        task_id=task.id,
        text="Persisted websocket message",
    ).count() == 1
    assert task.id not in task_chat_connections


def test_project_websocket_subscribes_and_persists_channel_message(
    client, db_session, user_factory, authenticate, monkeypatch
):
    creator = user_factory(
        email="projectws-creator@example.com",
        username="projectws-creator",
        role=UserRole.COMPANY,
    )
    member = user_factory(email="projectws-member@example.com", username="projectws-member")
    project = Project(
        id=uuid4(),
        display_id=1,
        name="Project websocket",
        created_by=creator.id,
    )
    db_session.add(project)
    db_session.flush()
    db_session.add(ProjectMember(project_id=project.id, user_id=member.id, role="developer"))
    db_session.commit()
    authenticate(client, member)
    monkeypatch.setattr(
        "app.chat.SessionLocal",
        sessionmaker(bind=db_session.get_bind(), autoflush=False, expire_on_commit=False),
    )
    project_chat_connections.pop(project.id, None)
    project_channel_subscriptions.pop(project.id, None)

    with client.websocket_connect(f"/projects/{project.id}/messages/ws") as websocket:
        websocket.send_json({"type": "subscribe", "channel": "Team"})
        assert websocket.receive_json() == {"type": "subscribed", "channel": "team"}
        websocket.send_json({"type": "subscribe", "channel": "invalid channel"})
        assert websocket.receive_json()["detail"] == "Invalid channel"
        websocket.send_json({"text": "  Project channel message  ", "channel": "Team"})
        result = websocket.receive_json()
        assert result["type"] == "message"
        assert result["text"] == "Project channel message"
        assert result["channel"] == "team"

    persisted = db_session.query(ProjectMessage).filter_by(
        project_id=project.id,
        text="Project channel message",
    ).one()
    assert persisted.user_id == member.id
    assert project.id not in project_chat_connections
    assert project.id not in project_channel_subscriptions


def test_websocket_rejects_missing_authentication_and_nonparticipants(
    client, db_session, user_factory, authenticate, monkeypatch
):
    author = user_factory(
        email="ws-auth-author@example.com",
        username="ws-auth-author",
        role=UserRole.COMPANY,
    )
    outsider = user_factory(email="ws-auth-outsider@example.com", username="ws-auth-outsider")
    task = Task(
        display_id=1,
        title="Private websocket",
        author_id=author.id,
        execution_mode="classic",
        status="open",
    )
    db_session.add(task)
    db_session.commit()
    monkeypatch.setattr(
        "app.chat.SessionLocal",
        sessionmaker(bind=db_session.get_bind(), autoflush=False, expire_on_commit=False),
    )

    with pytest.raises(WebSocketDisconnect) as unauthenticated:
        with client.websocket_connect(f"/tasks/{task.id}/messages/ws"):
            pass
    assert unauthenticated.value.code == 4001

    authenticate(client, outsider)
    with pytest.raises(WebSocketDisconnect) as forbidden:
        with client.websocket_connect(f"/tasks/{task.id}/messages/ws"):
            pass
    assert forbidden.value.code == 4003
