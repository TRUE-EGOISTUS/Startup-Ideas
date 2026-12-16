import asyncio
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException

from app.chat import get_project_attachment, get_task_attachment
from app.main import PublicStaticFiles
from app.models import Message, ProjectMember, ProjectMessage, Task


class FakeQuery:
    def __init__(self, record):
        self.record = record

    def filter(self, *conditions):
        return self

    def first(self):
        return self.record


class FakeDB:
    def __init__(self, records):
        self.records = records

    def query(self, model):
        return FakeQuery(self.records.get(model))


class ChatAttachmentSecurityTests(unittest.TestCase):
    def test_chat_files_are_not_served_from_public_static_mount(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            chat_file = root / "uploads" / "chat" / "secret.txt"
            public_file = root / "uploads" / "avatars" / "avatar.png"
            chat_file.parent.mkdir(parents=True)
            public_file.parent.mkdir(parents=True)
            chat_file.write_text("private", encoding="utf-8")
            public_file.write_bytes(b"public")

            static_files = PublicStaticFiles(directory=root)
            scope = {"type": "http", "method": "GET", "headers": []}

            private_response = asyncio.run(
                static_files.get_response("uploads/chat/secret.txt", scope)
            )
            case_variant_response = asyncio.run(
                static_files.get_response("Uploads/Chat/secret.txt", scope)
            )
            public_response = asyncio.run(
                static_files.get_response("uploads/avatars/avatar.png", scope)
            )

            self.assertEqual(private_response.status_code, 404)
            self.assertEqual(case_variant_response.status_code, 404)
            self.assertEqual(public_response.status_code, 200)

    def test_task_attachment_requires_chat_access_and_serves_private_file(self):
        task_id = uuid4()
        message = SimpleNamespace(
            id=5,
            task_id=task_id,
            attachment_url="private.txt",
            attachment_name="report.txt",
        )
        task = SimpleNamespace(author_id=1, assigned_to_id=2, execution_mode="open")
        db = FakeDB({Task: task, Message: message})

        with tempfile.TemporaryDirectory() as temp_dir:
            attachment = Path(temp_dir) / "private.txt"
            attachment.write_text("task attachment", encoding="utf-8")
            with patch("app.chat.CHAT_ATTACHMENT_DIR", Path(temp_dir)):
                response = get_task_attachment(task_id, 5, db, SimpleNamespace(id=1))
                self.assertEqual(Path(response.path).read_text(encoding="utf-8"), "task attachment")
                self.assertEqual(response.headers["cache-control"], "private, no-store")

                with self.assertRaises(HTTPException) as context:
                    get_task_attachment(task_id, 5, db, SimpleNamespace(id=3))
                self.assertEqual(context.exception.status_code, 403)

    def test_project_member_can_download_legacy_attachment(self):
        project_id = uuid4()
        message = SimpleNamespace(
            id=8,
            project_id=project_id,
            attachment_url="/static/uploads/chat/legacy.txt",
            attachment_name="legacy.txt",
        )
        db = FakeDB({
            ProjectMember: SimpleNamespace(project_id=project_id, user_id=1),
            ProjectMessage: message,
        })

        with tempfile.TemporaryDirectory() as temp_dir:
            legacy_attachment = Path(temp_dir) / "legacy.txt"
            legacy_attachment.write_text("legacy attachment", encoding="utf-8")
            with patch("app.chat.LEGACY_CHAT_ATTACHMENT_DIR", Path(temp_dir)):
                response = get_project_attachment(
                    project_id, 8, db, SimpleNamespace(id=1)
                )
                self.assertEqual(
                    Path(response.path).read_text(encoding="utf-8"),
                    "legacy attachment",
                )
                self.assertEqual(response.headers["cache-control"], "private, no-store")


if __name__ == "__main__":
    unittest.main()
