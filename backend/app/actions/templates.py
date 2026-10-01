"""{{in.<key>}} templates in plugin parameters: the Input value of the same Registration.

The same context rules as :in_<key> apply (spec.md → 플러그인 Action).
"""

import re

_TEMPLATE = re.compile(r"\{\{\s*in\.([a-z][a-z0-9_]*)\s*\}\}")


def template_keys(text: str) -> list[str]:
    """Input Keys the text refers to, in first-use order."""
    return list(dict.fromkeys(_TEMPLATE.findall(text)))


def render(text: str, values: dict[str, str]) -> str:
    return _TEMPLATE.sub(lambda m: values.get(m.group(1), ""), text)
