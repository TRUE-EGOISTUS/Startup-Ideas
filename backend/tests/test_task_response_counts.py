import unittest
from types import SimpleNamespace
from uuid import uuid4

from app.tasks import _task_response_count


class TaskResponseCountTests(unittest.TestCase):
    def test_open_task_count_uses_submitted_solutions(self):
        task_id = uuid4()
        task = SimpleNamespace(id=task_id, execution_mode="open", responses=[])

        self.assertEqual(_task_response_count(task, {task_id: 3}), 3)

    def test_classic_task_count_uses_responses(self):
        task_id = uuid4()
        task = SimpleNamespace(
            id=task_id,
            execution_mode="classic",
            responses=[object(), object()],
        )

        self.assertEqual(_task_response_count(task, {task_id: 3}), 2)

    def test_open_task_without_solutions_has_zero_count(self):
        task = SimpleNamespace(id=uuid4(), execution_mode="open", responses=[])

        self.assertEqual(_task_response_count(task, {}), 0)


if __name__ == "__main__":
    unittest.main()
