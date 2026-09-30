from app.repositories.rows import is_y, yn


def test_yn_maps_bool_to_flag():
    assert yn(True) == "Y"
    assert yn(False) == "N"


def test_is_y_maps_flag_to_bool():
    assert is_y("Y") is True
    assert is_y("N") is False
    assert is_y(None) is False
