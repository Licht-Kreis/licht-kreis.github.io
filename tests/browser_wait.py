"""Poll a test assertion without Playwright's wait_for_function page-side eval."""
from time import monotonic


def until(page, expression, timeout=6500):
    deadline = monotonic() + timeout / 1000
    while not page.evaluate(expression):
        if monotonic() >= deadline:
            raise AssertionError(expression)
        page.wait_for_timeout(40)
