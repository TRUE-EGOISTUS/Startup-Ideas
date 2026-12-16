import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock

from app.tasks import _close_expired_task_if_reviewed


def utcnow_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class ExpiredTaskArchivingTests(unittest.TestCase):
    def create_task(self, *, mode="open", deadline=None, status="open"):
        return SimpleNamespace(
            id=1,
            execution_mode=mode,
            deadline=deadline,
            status=status,
        )

    def test_expired_reviewed_open_task_is_closed(self):
        task = self.create_task(deadline=utcnow_naive() - timedelta(seconds=1))
        db = Mock()
        db.query.return_value.filter.return_value.first.return_value = None

        closed = _close_expired_task_if_reviewed(task, db)

        self.assertTrue(closed)
        self.assertEqual(task.status, "closed")
        db.flush.assert_called_once()

    def test_expired_task_with_unreviewed_solution_stays_reviewing(self):
        task = self.create_task(deadline=utcnow_naive() - timedelta(seconds=1))
        db = Mock()
        db.query.return_value.filter.return_value.first.return_value = 1

        closed = _close_expired_task_if_reviewed(task, db)

        self.assertFalse(closed)
        self.assertEqual(task.status, "reviewing")

    def test_task_is_not_closed_before_deadline(self):
        task = self.create_task(deadline=utcnow_naive() + timedelta(minutes=1))
        db = Mock()

        closed = _close_expired_task_if_reviewed(task, db)

        self.assertFalse(closed)
        self.assertEqual(task.status, "open")
        db.query.assert_not_called()

    def test_classic_task_is_not_closed_by_open_mode_archiver(self):
        task = self.create_task(
            mode="classic",
            deadline=utcnow_naive() - timedelta(seconds=1),
        )
        db = Mock()

        closed = _close_expired_task_if_reviewed(task, db)

        self.assertFalse(closed)
        self.assertEqual(task.status, "open")
        db.query.assert_not_called()


if __name__ == "__main__":
    unittest.main()
