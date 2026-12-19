"""Prove a missing route or field cannot silently reduce browser coverage."""
import unittest
from layout_coverage import ACCOUNT, CONDITIONAL, DYNAMIC, STATIC, check_fields, routes


class CoverageTests(unittest.TestCase):
    def test_registry(self):
        inline = {"example.card.title"}
        registered = inline | CONDITIONAL
        check_fields(registered, inline, CONDITIONAL)
        with self.assertRaisesRegex(AssertionError, "example.card.body"):
            check_fields(registered | {"example.card.body"}, inline, CONDITIONAL)
        with self.assertRaisesRegex(AssertionError, "error.hero.title"):
            check_fields(registered, inline, CONDITIONAL - {"error.hero.title"})
        with self.assertRaisesRegex(AssertionError, "error.hero.title"):
            check_fields(registered, inline | {"error.hero.title"}, CONDITIONAL)

    def test_routes(self):
        manifest = {path + "/page": path for path in set(STATIC) | set(DYNAMIC) | ACCOUNT}
        examples = ["/"] + [url for group in DYNAMIC.values() for url in group]
        def sitemap(paths):
            return "<urlset>" + "".join(f"<url><loc>{p}</loc></url>" for p in paths) + "</urlset>"
        routes(manifest, sitemap(examples))
        with self.assertRaisesRegex(AssertionError, "new-section"):
            routes(manifest, sitemap(examples + ["/new-section/"]))
        for path in ("/new-page", "/venues/[slug]"):
            with self.assertRaisesRegex(AssertionError, path.split("/")[1]):
                routes({**manifest, path + "/page": path}, sitemap(examples))


if __name__ == "__main__":
    unittest.main()
