from datetime import datetime, timedelta, timezone

from app.models import Task, TaskExecution, UserRole


def add_task(db_session, author, *, mode="classic", deadline=None, status="open"):
    task = Task(
        display_id=1,
        title="Test task",
        description="A task for workflow tests",
        author_id=author.id,
        execution_mode=mode,
        deadline=deadline,
        status=status,
        visibility="public",
    )
    db_session.add(task)
    db_session.commit()
    return task


def test_task_creation_requires_verified_company_and_converts_moscow_deadline(
    client, db_session, user_factory, authenticate
):
    company = user_factory(
        email="company@example.com",
        username="company",
        role=UserRole.COMPANY,
        verification_status="pending",
    )
    authenticate(client, company)
    payload = {
        "title": "Open task",
        "execution_mode": "open",
        "deadline": "2030-01-02T12:00:00",
        "executor_deadline_minutes": 30,
        "required_skills": " Python, python, React ",
    }

    denied = client.post("/tasks/", json=payload)
    assert denied.status_code == 403

    company.verification_status = "verified"
    db_session.commit()
    created = client.post("/tasks/", json=payload)

    assert created.status_code == 200
    task = db_session.query(Task).filter_by(title="Open task").one()
    assert task.deadline == datetime(2030, 1, 2, 9, 0)
    assert task.executor_deadline_minutes is None
    assert task.required_skills == "python, react"
    assert created.json()["deadline_msk"] == "2030-01-02T12:00:00.000"


def test_classic_task_response_assignment_completion_and_review(
    client, db_session, user_factory, authenticate
):
    company = user_factory(
        email="author@example.com",
        username="author",
        role=UserRole.COMPANY,
    )
    specialist = user_factory(email="worker@example.com", username="worker")
    task = add_task(db_session, company)

    authenticate(client, specialist)
    response = client.post(
        f"/tasks/{task.id}/responses",
        json={"message": "I can complete this"},
    )
    assert response.status_code == 200
    response_id = response.json()["id"]
    duplicate = client.post(
        f"/tasks/{task.id}/responses",
        json={"message": "A second response"},
    )
    assert duplicate.status_code == 400

    authenticate(client, company)
    accepted = client.put(f"/tasks/{task.id}/responses/{response_id}/accept")
    assert accepted.status_code == 200
    db_session.refresh(task)
    assert task.status == "in_progress"
    assert task.assigned_to_id == specialist.id

    authenticate(client, specialist)
    completed = client.post(
        f"/tasks/{task.id}/complete",
        json={"solution_url": "https://example.test/solution", "comment": "Done"},
    )
    assert completed.status_code == 200
    assert completed.json()["execution_id"]

    authenticate(client, company)
    reviewed = client.post(
        f"/tasks/{task.id}/review",
        json={"rating": 5, "feedback": "Great work"},
    )
    assert reviewed.status_code == 200
    db_session.refresh(task)
    execution = db_session.query(TaskExecution).filter_by(task_id=task.id).one()
    assert task.status == "open"
    assert task.assigned_to_id is None
    assert execution.status == "reviewed"
    assert execution.rating == 5
    assert specialist.specialist_profile.rating == 5


def test_open_task_rejects_late_submissions_and_closes_after_last_review(
    client, db_session, user_factory, authenticate
):
    company = user_factory(
        email="open-author@example.com",
        username="open-author",
        role=UserRole.COMPANY,
    )
    specialist = user_factory(email="open-worker@example.com", username="open-worker")
    task = add_task(
        db_session,
        company,
        mode="open",
        deadline=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1),
    )
    execution = TaskExecution(
        task_id=task.id,
        user_id=specialist.id,
        solution_url="https://example.test/solution",
        comment="Submitted before deadline",
        status="pending",
    )
    db_session.add(execution)
    db_session.commit()

    authenticate(client, specialist)
    late_submission = client.post(
        f"/tasks/{task.id}/open-solution",
        json={"comment": "Late work"},
    )
    assert late_submission.status_code == 400
    db_session.refresh(task)
    assert task.status == "reviewing"
    assert db_session.query(TaskExecution).filter_by(task_id=task.id).count() == 1

    authenticate(client, company)
    accepted = client.put(
        f"/tasks/{task.id}/solutions/{execution.id}/accept",
        params={"rating": 4, "feedback": "Reviewed"},
    )
    assert accepted.status_code == 200
    db_session.refresh(task)
    db_session.refresh(execution)
    assert execution.status == "accepted"
    assert task.status == "closed"


def test_open_solution_can_be_submitted_before_deadline(
    client, db_session, user_factory, authenticate
):
    company = user_factory(
        email="future-author@example.com",
        username="future-author",
        role=UserRole.COMPANY,
    )
    specialist = user_factory(email="future-worker@example.com", username="future-worker")
    task = add_task(
        db_session,
        company,
        mode="open",
        deadline=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=1),
    )

    authenticate(client, specialist)
    result = client.post(
        f"/tasks/{task.id}/open-solution",
        json={"solution_url": "https://example.test/solution"},
    )
    assert result.status_code == 200
    assert result.json()["status"] == "pending"
    assert db_session.query(TaskExecution).filter_by(task_id=task.id).count() == 1
