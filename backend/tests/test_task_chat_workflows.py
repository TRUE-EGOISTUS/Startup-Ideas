from app.models import Message, MessageReaction, Notification, Task, UserRole


def create_chat_task(db_session, author, worker):
    task = Task(
        display_id=1,
        title="Task chat workflow",
        author_id=author.id,
        assigned_to_id=worker.id,
        execution_mode="classic",
        status="in_progress",
        visibility="public",
    )
    db_session.add(task)
    db_session.commit()
    return task


def test_task_chat_mentions_replies_read_receipts_reactions_and_pagination(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="taskchat-author@example.test",
        username="taskchat-author",
        role=UserRole.COMPANY,
    )
    worker = user_factory(email="taskchat-worker@example.test", username="taskchat-worker")
    task = create_chat_task(db_session, author, worker)

    authenticate(client, author)
    first = client.post(
        f"/tasks/{task.id}/messages/",
        json={"text": f"Planning with @{worker.username}"},
    )
    assert first.status_code == 200
    first_id = first.json()["id"]
    assert db_session.query(Notification).filter_by(
        user_id=worker.id,
        notification_type="chat_mention",
    ).count() == 1

    authenticate(client, worker)
    reply = client.post(
        f"/tasks/{task.id}/messages/",
        json={"text": "I will handle it", "reply_to_id": first_id},
    )
    assert reply.status_code == 200
    reply_id = reply.json()["id"]
    assert reply.json()["reply_to_id"] == first_id
    assert client.post(
        f"/tasks/{task.id}/messages/",
        json={"text": "Invalid reply", "reply_to_id": 9999},
    ).status_code == 400

    reaction = client.post(
        f"/tasks/{task.id}/messages/{first_id}/reactions",
        json={"emoji": "✅"},
    )
    assert reaction.status_code == 200
    assert reaction.json()["active"] is True
    assert client.post(
        f"/tasks/{task.id}/messages/{first_id}/reactions",
        json={"emoji": "✅"},
    ).json()["active"] is False
    assert db_session.query(MessageReaction).filter_by(
        message_id=first_id,
        user_id=worker.id,
    ).count() == 0

    marked_read = client.post(f"/tasks/{task.id}/messages/read")
    assert marked_read.status_code == 200
    db_session.refresh(db_session.query(Message).filter_by(id=first_id).one())
    assert db_session.query(Message).filter_by(id=first_id).one().read_at is not None

    authenticate(client, author)
    third = client.post(
        f"/tasks/{task.id}/messages/",
        json={"text": "Second planning update"},
    )
    third_id = third.json()["id"]
    all_messages = client.get(f"/tasks/{task.id}/messages/").json()
    assert [item["id"] for item in all_messages] == [first_id, reply_id, third_id]

    after_first = client.get(
        f"/tasks/{task.id}/messages/",
        params={"after_id": first_id, "limit": 1},
    )
    assert [item["id"] for item in after_first.json()] == [reply_id]
    before_third = client.get(
        f"/tasks/{task.id}/messages/",
        params={"before_id": third_id, "search": "Planning"},
    )
    assert [item["id"] for item in before_third.json()] == [first_id]
    assert client.get(
        f"/tasks/{task.id}/messages/",
        params={"after_id": first_id, "before_id": third_id},
    ).status_code == 400


def test_task_chat_attachment_upload_rejects_spoofed_content(
    client, db_session, user_factory, authenticate, monkeypatch, tmp_path
):
    author = user_factory(
        email="taskupload-author@example.test",
        username="taskupload-author",
        role=UserRole.COMPANY,
    )
    worker = user_factory(email="taskupload-worker@example.test", username="taskupload-worker")
    task = create_chat_task(db_session, author, worker)
    monkeypatch.setattr("app.chat.CHAT_ATTACHMENT_DIR", tmp_path)
    authenticate(client, author)

    message = client.post(
        f"/tasks/{task.id}/messages/",
        json={"text": "Attachment to follow"},
    ).json()
    uploaded = client.post(
        f"/tasks/{task.id}/messages/{message['id']}/attachment",
        files={"file": ("..\\report.txt", b"plain UTF-8 report", "text/plain")},
    )
    assert uploaded.status_code == 200
    assert uploaded.json()["attachment_name"] == "report.txt"
    assert uploaded.json()["attachment_url"] == (
        f"/tasks/{task.id}/messages/{message['id']}/attachment"
    )
    stored_files = list(tmp_path.iterdir())
    assert len(stored_files) == 1
    assert stored_files[0].read_bytes() == b"plain UTF-8 report"

    other_message = client.post(
        f"/tasks/{task.id}/messages/",
        json={"text": "Invalid attachment follows"},
    ).json()
    spoofed = client.post(
        f"/tasks/{task.id}/messages/{other_message['id']}/attachment",
        files={"file": ("spoofed.pdf", b"not a pdf", "application/pdf")},
    )
    assert spoofed.status_code == 400
    assert len(list(tmp_path.iterdir())) == 1
