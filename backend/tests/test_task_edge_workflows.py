from datetime import datetime, timedelta, timezone

from app.models import Task, TaskExecution, TaskResponseModel, UserRole


def add_task(db_session, author, *, mode="classic", deadline=None, status="open"):
    task = Task(
        display_id=1,
        title="Task edge workflow",
        author_id=author.id,
        execution_mode=mode,
        deadline=deadline,
        status=status,
        visibility="public",
    )
    db_session.add(task)
    db_session.commit()
    return task


def test_classic_response_rejection_and_assignment_requeues_after_executor_cancels(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="edge-author@example.test",
        username="edge-author",
        role=UserRole.COMPANY,
    )
    worker = user_factory(email="edge-worker@example.test", username="edge-worker")
    waiting_worker = user_factory(
        email="edge-waiting@example.test",
        username="edge-waiting",
    )
    rejected_worker = user_factory(
        email="edge-rejected@example.test",
        username="edge-rejected",
    )
    task = add_task(db_session, author)
    rejected_response = TaskResponseModel(
        task_id=task.id,
        user_id=rejected_worker.id,
        message="Not this time",
    )
    accepted_response = TaskResponseModel(
        task_id=task.id,
        user_id=worker.id,
        message="I can do it",
    )
    queued_response = TaskResponseModel(
        task_id=task.id,
        user_id=waiting_worker.id,
        message="I can wait",
    )
    db_session.add_all([rejected_response, accepted_response, queued_response])
    db_session.commit()

    authenticate(client, author)
    rejected = client.put(
        f"/tasks/{task.id}/responses/{rejected_response.id}/reject"
    )
    assert rejected.status_code == 200
    db_session.refresh(rejected_response)
    assert rejected_response.status == "rejected"

    accepted = client.put(
        f"/tasks/{task.id}/responses/{accepted_response.id}/accept"
    )
    assert accepted.status_code == 200
    db_session.refresh(queued_response)
    assert queued_response.status == "queued"

    authenticate(client, worker)
    cancelled = client.delete(f"/tasks/{task.id}/execution")
    assert cancelled.status_code == 200
    db_session.refresh(task)
    db_session.refresh(queued_response)
    assert task.status == "open"
    assert task.assigned_to_id is None
    assert queued_response.status == "pending"
    assert db_session.query(TaskExecution).filter_by(
        task_id=task.id,
        user_id=worker.id,
    ).one().feedback == "Отказ от выполнения"


def test_open_reject_all_can_close_task_and_reject_pending_solutions(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="rejectall-author@example.test",
        username="rejectall-author",
        role=UserRole.COMPANY,
    )
    first_worker = user_factory(email="rejectall-one@example.test", username="rejectall-one")
    second_worker = user_factory(email="rejectall-two@example.test", username="rejectall-two")
    task = add_task(
        db_session,
        author,
        mode="open",
        deadline=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=1),
    )
    solutions = [
        TaskExecution(task_id=task.id, user_id=first_worker.id, status="pending"),
        TaskExecution(task_id=task.id, user_id=second_worker.id, status="pending"),
    ]
    db_session.add_all(solutions)
    db_session.commit()

    authenticate(client, author)
    closed = client.post(
        f"/tasks/{task.id}/solutions/reject-all",
        params={"close_task": "true"},
    )
    assert closed.status_code == 200
    assert closed.json()["task_status"] == "closed"
    db_session.refresh(task)
    assert task.status == "closed"
    assert {solution.status for solution in solutions} == {"rejected"}
    assert client.post(
        f"/tasks/{task.id}/solutions/reject-all"
    ).status_code == 400


def test_public_task_list_filters_and_private_task_visibility(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="visibility-author@example.test",
        username="visibility-author",
        role=UserRole.COMPANY,
    )
    worker = user_factory(email="visibility-worker@example.test", username="visibility-worker")
    public = add_task(db_session, author)
    public.title = "Public Python task"
    private = Task(
        display_id=2,
        title="Private React task",
        author_id=author.id,
        status="open",
        visibility="private",
    )
    db_session.add(private)
    db_session.commit()

    public_list = client.get("/tasks/", params={"search": "Python"})
    assert public_list.status_code == 200
    assert [task["id"] for task in public_list.json()] == [str(public.id)]
    assert client.get(f"/tasks/{private.id}").status_code == 404

    authenticate(client, worker)
    assert client.get(f"/tasks/{private.id}").status_code == 404
    authenticate(client, author)
    assert client.get(f"/tasks/{private.id}").status_code == 200
