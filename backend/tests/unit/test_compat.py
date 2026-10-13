import json

from app.compat import StrEnum


class Color(StrEnum):
    RED = "red"


def test_str_enum_behaves_like_its_value():
    assert str(Color.RED) == "red"
    assert f"{Color.RED}" == "red"
    assert Color.RED == "red"
    assert isinstance(Color.RED, str)
    assert Color("red") is Color.RED
    assert json.dumps(Color.RED) == '"red"'
