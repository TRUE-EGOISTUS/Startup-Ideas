# Backend operations

The Docker image applies Alembic migrations before starting the API. The migration
environment reads `DATABASE_URL`, the same setting used by the application. The
database enforces that at most one superuser can exist.

Expired open-mode tasks are marked `closed` by a worker that checks once per
minute after their deadline. Tasks, submissions, decisions, and chat history are
retained.
