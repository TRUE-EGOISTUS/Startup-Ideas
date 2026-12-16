from uuid import UUID

from app.models import (
    Idea,
    IdeaResponse,
    Project,
    ProjectInvite,
    ProjectMember,
    ProjectMessage,
    UserRole,
)


def test_idea_response_count_is_public_but_response_identity_is_author_only(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="idea-author@example.com",
        username="idea-author",
        role=UserRole.COMPANY,
    )
    specialist = user_factory(email="idea-worker@example.com", username="idea-worker")

    authenticate(client, author)
    created = client.post(
        "/ideas/",
        json={
            "title": "Build an app",
            "short_description": "Find a small team",
            "roles_needed": "Developer",
        },
    )
    assert created.status_code == 200
    idea_id = created.json()["id"]

    authenticate(client, specialist)
    response = client.post(
        f"/ideas/{idea_id}/interest",
        json={"role": "developer", "message": "Interested"},
    )
    assert response.status_code == 200
    response_id = response.json()["id"]

    public_list = client.get("/ideas/")
    public_idea = next(item for item in public_list.json() if item["id"] == idea_id)
    assert public_idea["responses_count"] == 1
    assert "responses" not in public_idea
    assert client.get(f"/ideas/{idea_id}/responses").status_code == 403

    authenticate(client, author)
    author_responses = client.get(f"/ideas/{idea_id}/responses")
    assert author_responses.status_code == 200
    assert author_responses.json()[0]["user_nickname"] == specialist.username

    accepted = client.put(f"/ideas/{idea_id}/responses/{response_id}/accept")
    assert accepted.status_code == 200
    converted = client.post(f"/ideas/{idea_id}/convert-to-project")
    assert converted.status_code == 200

    project_id = UUID(converted.json()["id"])
    project = db_session.query(Project).filter_by(id=project_id).one()
    idea_uuid = UUID(idea_id)
    assert db_session.query(Idea).filter_by(id=idea_uuid).first() is None
    assert db_session.query(IdeaResponse).filter_by(idea_id=idea_uuid).count() == 0
    members = db_session.query(ProjectMember).filter_by(project_id=project.id).all()
    assert {member.user_id for member in members} == {author.id, specialist.id}


def test_idea_roles_status_and_response_lifecycle(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="idea-lifecycle-author@example.com",
        username="idea-lifecycle-author",
        role=UserRole.COMPANY,
    )
    specialist = user_factory(
        email="idea-lifecycle-specialist@example.com",
        username="idea-lifecycle-specialist",
    )
    authenticate(client, author)
    created = client.post(
        "/ideas/",
        json={
            "title": "Design a product",
            "short_description": "Idea lifecycle",
            "roles_specialists": "Designer, developer, DESIGNER",
            "roles_companies": "Marketing",
        },
    )
    assert created.status_code == 200
    idea_id = created.json()["id"]
    assert created.json()["roles_needed"] == "Designer, developer, Marketing"

    updated = client.put(
        f"/ideas/{idea_id}",
        json={"roles_specialists": "Designer, Analyst, analyst"},
    )
    assert updated.status_code == 200
    assert updated.json()["roles_specialists"] == "Designer, Analyst"
    assert updated.json()["roles_needed"] == "Designer, Analyst, Marketing"
    authenticate(client, specialist)
    assert client.put(
        f"/ideas/{idea_id}",
        json={"title": "Not the author"},
    ).status_code == 403
    response = client.post(
        f"/ideas/{idea_id}/interest",
        json={"role": " designer ", "message": "I can help"},
    )
    assert response.status_code == 200
    response_id = response.json()["id"]
    assert response.json()["role"] == "Designer"
    assert client.post(
        f"/ideas/{idea_id}/interest",
        json={"role": "Unknown role"},
    ).status_code == 400
    assert client.post(
        f"/ideas/{idea_id}/interest",
        json={"role": "Designer"},
    ).status_code == 400
    assert client.get("/ideas/my-responses", params={"status": "invalid"}).status_code == 400

    authenticate(client, author)
    assert client.get(
        f"/ideas/{idea_id}/responses",
        params={"status": "invalid"},
    ).status_code == 400
    accepted = client.put(f"/ideas/{idea_id}/responses/{response_id}/accept")
    assert accepted.status_code == 200
    assert client.put(f"/ideas/{idea_id}/responses/{response_id}/unaccept").status_code == 200
    assert db_session.query(IdeaResponse).filter_by(id=response_id).one().status == "pending"
    rejected = client.put(f"/ideas/{idea_id}/responses/{response_id}/reject")
    assert rejected.status_code == 200
    assert db_session.query(IdeaResponse).filter_by(id=response_id).first() is None

    paused = client.put(f"/ideas/{idea_id}/status", params={"status": "paused"})
    assert paused.status_code == 200
    client.cookies.clear()
    assert client.get("/ideas/").json() == []
    assert client.get(f"/ideas/{idea_id}").status_code == 404

    authenticate(client, author)
    assert client.get(f"/ideas/{idea_id}").status_code == 200
    reopened = client.put(f"/ideas/{idea_id}/status", params={"status": "open"})
    assert reopened.status_code == 200
    removed_role = client.delete(
        f"/ideas/{idea_id}/roles",
        params={"role": "Marketing", "account_type": "company"},
    )
    assert removed_role.status_code == 200
    idea_record = db_session.query(Idea).filter_by(id=UUID(idea_id)).one()
    db_session.refresh(idea_record)
    assert idea_record.roles_needed == "Designer, Analyst"


def test_deleting_idea_removes_dependent_project_data(
    client, db_session, user_factory, authenticate
):
    author = user_factory(
        email="delete-tree-author@example.com",
        username="delete-tree-author",
        role=UserRole.COMPANY,
    )
    member = user_factory(email="delete-tree-member@example.com", username="delete-tree-member")
    idea = Idea(
        display_id=1,
        title="Delete tree",
        short_description="Delete all related records",
        author_id=author.id,
    )
    db_session.add(idea)
    db_session.flush()
    project = Project(
        display_id=1,
        name="Dependent project",
        idea_id=idea.id,
        created_by=author.id,
    )
    db_session.add(project)
    db_session.flush()
    invite = ProjectInvite(
        project_id=project.id,
        user_id=member.id,
        invited_by=author.id,
        role="Designer",
        status="pending",
    )
    db_session.add_all([
        IdeaResponse(
            idea_id=idea.id,
            user_id=member.id,
            role="Designer",
        ),
        ProjectMember(project_id=project.id, user_id=author.id, role="author"),
        ProjectMember(project_id=project.id, user_id=member.id, role="Designer"),
        invite,
        ProjectMessage(
            project_id=project.id,
            user_id=author.id,
            text="Retained only while project exists",
        ),
    ])
    db_session.commit()

    authenticate(client, author)
    deleted = client.delete(f"/ideas/{idea.id}")

    assert deleted.status_code == 200
    assert db_session.query(Idea).filter_by(id=idea.id).count() == 0
    assert db_session.query(IdeaResponse).filter_by(idea_id=idea.id).count() == 0
    assert db_session.query(Project).filter_by(id=project.id).count() == 0
    assert db_session.query(ProjectMember).filter_by(project_id=project.id).count() == 0
    assert db_session.query(ProjectInvite).filter_by(project_id=project.id).count() == 0
    assert db_session.query(ProjectMessage).filter_by(project_id=project.id).count() == 0
