from datetime import datetime, timedelta, timezone

from app.models import Notification


def test_notification_counts_and_read_access_are_scoped_to_user(
    client, db_session, user_factory, authenticate
):
    first_user = user_factory(email="first@example.com", username="first")
    second_user = user_factory(email="second@example.com", username="second")
    first_notification = Notification(
        user_id=first_user.id,
        notification_type="test",
        title="Unread",
        message="First user's notification",
        is_read=False,
    )
    second_notification = Notification(
        user_id=second_user.id,
        notification_type="test",
        title="Private",
        message="Second user's notification",
        is_read=False,
    )
    db_session.add_all([first_notification, second_notification])
    db_session.commit()

    authenticate(client, first_user)
    counts = client.get("/notifications/counts")
    assert counts.status_code == 200
    assert counts.json() == {"total": 1, "unread": 1}
    listed = client.get("/notifications")
    assert [item["id"] for item in listed.json()] == [first_notification.id]
    denied = client.patch(f"/notifications/{second_notification.id}/read")
    assert denied.status_code == 404

    db_session.refresh(second_notification)
    assert second_notification.is_read is False


def test_notification_filters_pagination_read_all_and_clear_are_user_scoped(
    client, db_session, user_factory, authenticate
):
    user = user_factory(email="notification-user@example.com", username="notification-user")
    other_user = user_factory(email="notification-other@example.com", username="notification-other")
    now = datetime.now(timezone.utc)
    notifications = [
        Notification(
            user_id=user.id,
            notification_type="test",
            title=f"Item {index}",
            message="Notification body",
            is_read=index == 1,
            created_at=now + timedelta(seconds=index),
        )
        for index in range(3)
    ]
    other_notification = Notification(
        user_id=other_user.id,
        notification_type="test",
        title="Other user",
        message="Private",
        is_read=False,
    )
    db_session.add_all([*notifications, other_notification])
    db_session.commit()
    authenticate(client, user)

    unread_count = client.get("/notifications/unread-count")
    assert unread_count.status_code == 200
    assert unread_count.json() == {"count": 2}

    paged = client.get(
        "/notifications",
        params={"skip": 1, "limit": 1, "unread_only": "true"},
    )
    assert paged.status_code == 200
    assert paged.headers["x-total-count"] == "2"
    assert len(paged.json()) == 1
    assert paged.json()[0]["title"] == "Item 0"

    read_all = client.post("/notifications/read-all")
    assert read_all.status_code == 200
    assert client.get("/notifications/unread-count").json() == {"count": 0}
    db_session.refresh(other_notification)
    assert other_notification.is_read is False

    cleared = client.delete("/notifications")
    assert cleared.status_code == 200
    assert client.get("/notifications/counts").json() == {"total": 0, "unread": 0}
    assert db_session.query(Notification).filter_by(user_id=other_user.id).count() == 1
