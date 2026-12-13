"""Детермінована перевірка закритих відповідей."""
import pytest

from app.checkers import check_closed


def task(answer, atype="number"):
    return {"answer": answer, "answer_type": atype}


@pytest.mark.parametrize(
    "t, given, verdict",
    [
        (task("12"), "12", True),
        (task("12"), "12 см", True),
        (task("12 см"), "P = 3 + 4 + 5 = 12", True),
        (task("12"), "7", False),
        (task("12"), "не знаю", False),
        (task("-3,5"), "-3.5", True),
        (task("0.25"), "0,25", True),
        (task("3/4", "fraction"), "0.75", True),
        (task("1/3", "fraction"), "0,333", True),
        (task("1 1/2", "fraction"), "3/2", True),
        (task("2/3", "fraction"), "3/4", False),
        (task("Б", "choice"), "б", True),
        (task("Б", "choice"), "варіант Б", True),
        (task("Б", "choice"), "В", False),
        (task("12 см", "text"), "12", True),  # «чисте» число навіть із типом text
        (task("фотосинтез", "text"), "фотосинтез", None),  # відкрита відповідь — LLM
        (task("12 см", "text"), "дванадцять", None),
        ({}, "12", None),
    ],
)
def test_check_closed(t, given, verdict):
    assert check_closed(t, given) is verdict
