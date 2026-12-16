def test_health_and_authenticated_database_check(
    client, db_session, user_factory, authenticate, monkeypatch
):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    user = user_factory(email="health-check@example.com", username="health-check")
    authenticate(client, user)
    monkeypatch.setattr("app.database.engine", db_session.get_bind())

    database = client.get("/db-check")
    assert database.status_code == 200
    assert database.json() == {"database": "connected", "select": 1}
