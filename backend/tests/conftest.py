import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import CompanyProfile, SpecialistProfile, User, UserRole, VerificationStatus
from app.auth import create_access_token


@pytest.fixture
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    test_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = test_session()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture
def client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        test_client.close()
        app.dependency_overrides.clear()


@pytest.fixture
def user_factory(db_session):
    def create_user(
        *,
        email,
        username,
        role=UserRole.SPECIALIST,
        verification_status=VerificationStatus.VERIFIED.value,
        is_verified=True,
        is_superuser=False,
        can_moderate_companies=False,
    ):
        user = User(
            email=email,
            username=username,
            hashed_password="unused-test-password-hash",
            role=role,
            verification_status=verification_status,
            is_verified=is_verified,
            is_active=True,
            is_superuser=is_superuser,
            can_moderate_companies=can_moderate_companies,
        )
        db_session.add(user)
        db_session.flush()
        if role == UserRole.SPECIALIST:
            db_session.add(SpecialistProfile(user_id=user.id))
        elif role == UserRole.COMPANY:
            db_session.add(CompanyProfile(user_id=user.id))
        db_session.flush()
        return user

    return create_user


@pytest.fixture
def authenticate():
    def set_user(client, user):
        token = create_access_token({
            "sub": user.email,
            "token_version": user.token_version,
        })
        client.cookies.set("access_token", token)
        return client

    return set_user
