from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.orm import sessionmaker

from app.models import Notification, Task, TaskExecution, TaskResponseModel, UserRole


def test_archiver_closes_reviewed_tasks_and_preserves_pending_reviews(
    db_session, user_factory, monkeypatch
):
    author = user_factory(
        email="archive-author@example.com",
        username="archive-author",
        role=UserRole.COMPANY,
    )
    worker = user_factory(email="archive-worker@example.com", username="archive-worker")
    expired = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=2)
    future = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=1)
    ready = Task(
        display_id=1,
        title="Ready to archive",
        author_id=author.id,
        execution_mode="open",
        status="open",
        deadline=expired,
    )
    awaiting_review = Task(
        display_id=2,
        title="Still reviewing",
        author_id=author.id,
        execution_mode="open",
        status="open",
        deadline=expired,
    )
    previously_reviewed = Task(
        display_id=3,
        title="Previously reviewed",
        author_id=author.id,
        execution_mode="open",
        status="reviewing",
        deadline=expired,
    )
    future_task = Task(
        display_id=4,
        title="Not expired",
        author_id=author.id,
        execution_mode="open",
        status="open",
        deadline=future,
    )
    classic_task = Task(
        display_id=5,
        title="Classic task",
        author_id=author.id,
        execution_mode="classic",
        status="open",
        deadline=expired,
    )
    db_session.add_all([ready, awaiting_review, previously_reviewed, future_task, classic_task])
    db_session.flush()
    db_session.add_all([
        TaskExecution(
            task_id=awaiting_review.id,
            user_id=worker.id,
            status="pending",
        ),
        TaskExecution(
            task_id=previously_reviewed.id,
            user_id=worker.id,
            status="accepted",
        ),
    ])
    db_session.commit()
    monkeypatch.setattr(
        "app.tasks.SessionLocal",
        sessionmaker(bind=db_session.get_bind(), autoflush=False, expire_on_commit=False),
    )

    from app.tasks import archive_expired_open_tasks

    assert archive_expired_open_tasks() == 2
    db_session.expire_all()
    assert db_session.get(Task, ready.id).status == "closed"
    assert db_session.get(Task, awaiting_review.id).status == "reviewing"
    assert db_session.get(Task, previously_reviewed.id).status == "closed"
    assert db_session.get(Task, future_task.id).status == "open"
    assert db_session.get(Task, classic_task.id).status == "open"


def test_task_detail_resets_expired_classic_executor_and_requeues_responses(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="executor-deadline-author@example.com",
        username="executor-deadline-author",
        role=UserRole.COMPANY,
    )
    worker = user_factory(
        email="executor-deadline-worker@example.com",
        username="executor-deadline-worker",
    )
    waiting_worker = user_factory(
        email="executor-deadline-waiting@example.com",
        username="executor-deadline-waiting",
    )
    task = Task(
        id=uuid4(),
        display_id=1,
        title="Expired executor deadline",
        author_id=author.id,
        assigned_to_id=worker.id,
        execution_mode="classic",
        status="in_progress",
        current_executor_deadline=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1),
        visibility="public",
    )
    waiting_response = TaskResponseModel(
        task_id=task.id,
        user_id=waiting_worker.id,
        message="Waiting",
        status="queued",
    )
    db_session.add_all([task, waiting_response])
    db_session.commit()

    authenticate(client, author)
    response = client.get(f"/tasks/{task.id}")

    assert response.status_code == 200
    db_session.refresh(task)
    db_session.refresh(waiting_response)
    assert task.status == "open"
    assert task.assigned_to_id is None
    assert task.current_executor_deadline is None
    assert waiting_response.status == "pending"
    failure = db_session.query(TaskExecution).filter_by(
        task_id=task.id,
        user_id=worker.id,
    ).one()
    assert failure.rating == 1
    assert failure.status == "submitted"
    assert db_session.query(Notification).filter_by(
        user_id=worker.id,
        notification_type="task_deadline_expired",
    ).count() == 1
