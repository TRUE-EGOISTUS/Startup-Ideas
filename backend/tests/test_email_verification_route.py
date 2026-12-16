import unittest

from app.auth import router


class EmailVerificationRouteTests(unittest.TestCase):
    def test_email_verification_is_post_only(self):
        route = next(route for route in router.routes if getattr(route, "path", None) == "/auth/verify-email")

        self.assertEqual(route.methods, {"POST"})


if __name__ == "__main__":
    unittest.main()
