"""Розбір JSON від LLM: типові помилки моделей лагодяться, а не ламають виклик."""
import pytest

from app.llm import _extract_json


@pytest.mark.parametrize(
    "raw, expected",
    [
        ('{"a": 1}', {"a": 1}),
        ('```json\n{"a": [1, 2]}\n```', {"a": [1, 2]}),
        ('Ось відповідь: {"a": 1} Сподіваюсь, допоміг {:)}', {"a": 1}),
        # кома перед закриваючою дужкою (саме так ламає MamayLM / Gemma)
        ('{"overview": "Текст", "recommendations": ["x", "y",], "misconceptions": {"m1": {"title": "t"},},}',
         {"overview": "Текст", "recommendations": ["x", "y"], "misconceptions": {"m1": {"title": "t"}}}),
        ('{"a": 1, // коментар\n "b": 2 /* ще */}', {"a": 1, "b": 2}),
        ('{"a": "рядок\nз переносом"}', {"a": "рядок\nз переносом"}),
        # кома й дужки всередині рядка не чіпаються
        ('{"a": "кома ,} всередині // і не коментар",}', {"a": "кома ,} всередині // і не коментар"}),
        ('{"a": "лапки \\" екрановані",}', {"a": 'лапки " екрановані'}),
    ],
)
def test_extract_json_repairs_common_llm_mistakes(raw, expected):
    assert _extract_json(raw) == expected


@pytest.mark.parametrize("raw", ["немає json", '{"a": }', "[1, 2]"])
def test_extract_json_still_rejects_garbage(raw):
    with pytest.raises(ValueError):
        _extract_json(raw)


# Справжній уривок MamayLM (лог docker): модель закриває `misconceptions` після m1 і пише
# кожну наступну помилку окремим об'єктом через кому.
MAMAY = (
    '{"overview": "Клас загалом засвоїв тему.", "recommendations": ["Повторити -s"], '
    '"misconceptions": {"m1": {"title": "Плутають always і never", "teacher": "t", '
    '"student_tip": "Never – «ніколи», always – «завжди». Звертай увагу на значення слів, '
    'коли читаєш або пишеш речення."}}, {"m2": {"title": "Не додають закінчення -s", '
    '"teacher": "t2", "student_tip": "s2"}}, {"m3": {"title": "Т3", "teacher": "t3", "student_tip": "s3"}}'
)


@pytest.mark.parametrize("tail", ["}", "", "}}"])  # як модель закінчує: є/нема/зайва `}`
def test_split_misconceptions_are_recovered(tail):
    data = _extract_json(MAMAY + tail)
    assert data["overview"] == "Клас загалом засвоїв тему."
    assert data["misconceptions"]["m1"]["title"] == "Плутають always і never"
    # m2, m3 після ремонту — на верхньому рівні; analysis._collect_misconceptions їх збирає
    from app.analysis import _collect_misconceptions

    ms = _collect_misconceptions(data, ["m1", "m2", "m3"])
    assert [ms[m]["title"] for m in ("m1", "m2", "m3")] == [
        "Плутають always і never",
        "Не додають закінчення -s",
        "Т3",
    ]


def test_misconceptions_as_list_are_merged():
    from app.analysis import _collect_misconceptions

    data = {"misconceptions": [{"m1": {"title": "a"}}, {"id": "m2", "title": "b"}]}
    ms = _collect_misconceptions(data, ["m1", "m2"])
    assert ms["m1"]["title"] == "a" and ms["m2"]["title"] == "b"


def test_complete_json_retries_when_model_answers_with_plain_text(monkeypatch):
    """MamayLM інколи відповідає текстом без жодної `{` → другий, суворіший запит."""
    from app import llm
    from app.config import settings

    calls = []
    answers = iter(["Звісно! Ось цікава задача про човен…", '{"question": "Q", "answer": "1"}'])

    def fake_complete(system, user, **kwargs):
        calls.append({"user": user, "temperature": kwargs.get("temperature")})
        return next(answers)

    monkeypatch.setattr(settings, "MOCK_LLM", False)
    monkeypatch.setattr(llm, "complete", fake_complete)

    assert llm.complete_json("sys", "Створи задачу.", temperature=0.5) == {"question": "Q", "answer": "1"}
    assert len(calls) == 2
    # вимога JSON стоїть і в кінці самого повідомлення, а повтор — суворіший і без випадковості
    assert "лише JSON" in calls[0]["user"] and calls[0]["temperature"] == 0.5
    assert "ТІЛЬКИ JSON" in calls[1]["user"] and calls[1]["temperature"] == 0.0


def test_complete_json_gives_up_after_two_plain_text_answers(monkeypatch):
    from app import llm
    from app.config import settings

    monkeypatch.setattr(settings, "MOCK_LLM", False)
    monkeypatch.setattr(llm, "complete", lambda system, user, **kw: "просто текст")
    with pytest.raises(llm.LLMError, match="no JSON object"):
        llm.complete_json("sys", "u")
