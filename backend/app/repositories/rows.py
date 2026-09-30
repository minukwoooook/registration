"""Small conversions shared by repositories (Y/N flag columns)."""


def yn(flag: bool) -> str:
    return "Y" if flag else "N"


def is_y(value: str | None) -> bool:
    return value == "Y"
