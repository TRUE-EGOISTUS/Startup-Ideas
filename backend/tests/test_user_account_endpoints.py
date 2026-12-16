from app.models import CompanyProfile, UserRole


def test_company_profile_and_account_updates_validate_duplicates(
    client, db_session, user_factory, authenticate
):
    company = user_factory(
        email="account-company@example.com",
        username="account-company",
        role=UserRole.COMPANY,
    )
    other_user = user_factory(email="account-other@example.com", username="account-other")
    authenticate(client, company)

    profile = client.get("/users/me/profile")
    assert profile.status_code == 200
    assert profile.json()["company_name"] is None

    updated_profile = client.put(
        "/users/me/profile/company",
        json={
            "company_name": "Example Studio",
            "description": "A verified studio",
            "contact_info": "contact@example.com",
        },
    )
    assert updated_profile.status_code == 200
    assert updated_profile.json()["company_name"] == "Example Studio"

    updated_account = client.put(
        "/users/me",
        json={"username": "account-company-new"},
    )
    assert updated_account.status_code == 200
    db_session.refresh(company)
    assert company.username == "account-company-new"
    assert client.put(
        "/users/me",
        json={"username": other_user.username},
    ).status_code == 400
    assert client.put(
        "/users/me",
        json={"email": other_user.email},
    ).status_code == 400

    authenticate(client, other_user)
    assert client.put(
        "/users/me/profile/company",
        json={"company_name": "Not a company"},
    ).status_code == 403
    assert db_session.query(CompanyProfile).filter_by(user_id=company.id).one().company_name == "Example Studio"


def test_avatar_upload_checks_media_type_type_and_cleans_up_old_image(
    client, db_session, user_factory, authenticate, monkeypatch, tmp_path
):
    specialist = user_factory(
        email="avatar-user@example.com",
        username="avatar-user",
    )
    upload_directory = tmp_path / "uploads"
    upload_directory.mkdir()
    old_avatar = upload_directory / "old-avatar.png"
    old_avatar.write_bytes(b"old avatar")
    specialist.specialist_profile.avatar_url = "/static/uploads/old-avatar.png"
    db_session.commit()
    monkeypatch.setattr("app.users.UPLOAD_DIR", str(upload_directory))
    authenticate(client, specialist)

    unsupported_media = client.post(
        "/users/me/avatar",
        files={"file": ("avatar.gif", b"gif", "image/gif")},
    )
    assert unsupported_media.status_code == 415
    unsupported_type = client.post(
        "/users/me/avatar",
        data={"image_type": "banner"},
        files={"file": ("avatar.png", b"\x89PNG\r\n\x1a\nimage", "image/png")},
    )
    assert unsupported_type.status_code == 400
    assert old_avatar.exists()

    uploaded = client.post(
        "/users/me/avatar",
        data={"image_type": "avatar"},
        files={"file": ("avatar.png", b"\x89PNG\r\n\x1a\nnew-image", "image/png")},
    )
    assert uploaded.status_code == 200
    assert uploaded.json()["image_type"] == "avatar"
    db_session.refresh(specialist)
    assert specialist.specialist_profile.avatar_url == uploaded.json()["image_url"]
    assert not old_avatar.exists()
    assert len(list(upload_directory.iterdir())) == 1
