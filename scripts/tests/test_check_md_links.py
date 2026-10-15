import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from check_md_links import check, slug


def write(root, name, text):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


def test_valid_relative_link_and_anchor_pass(tmp_path):
    a = write(tmp_path, "a.md", "# A\n[b](docs/b.md#비즈니스-규칙)\n")
    b = write(tmp_path, "docs/b.md", "# B\n## 비즈니스 규칙\n")
    assert check([a, b], tmp_path) == []


def test_dead_file_link_is_reported_with_location(tmp_path):
    a = write(tmp_path, "a.md", "# A\n\n[x](missing.md)\n")
    errors = check([a], tmp_path)
    assert len(errors) == 1
    assert "a.md:3" in errors[0] and "missing.md" in errors[0]


def test_missing_anchor_is_reported(tmp_path):
    a = write(tmp_path, "a.md", "[b](b.md#nope)\n")
    b = write(tmp_path, "b.md", "# B\n")
    assert len(check([a, b], tmp_path)) == 1


def test_same_file_anchor_is_checked(tmp_path):
    a = write(tmp_path, "a.md", "# Top\n[ok](#top)\n[bad](#gone)\n")
    assert len(check([a], tmp_path)) == 1


def test_external_links_and_fenced_code_are_ignored(tmp_path):
    a = write(tmp_path, "a.md", "[w](https://x.y/z)\n```\n[c](nope.md)\n```\n")
    assert check([a], tmp_path) == []


def test_button_label_followed_by_parenthesis_is_not_a_link(tmp_path):
    a = write(tmp_path, "a.md", "오른쪽 [+ Project](primary), [변경 이력](P5·P6)\n")
    assert check([a], tmp_path) == []


def test_duplicate_headings_get_numbered_anchors(tmp_path):
    a = write(tmp_path, "a.md", "## Dup\n## Dup\n[2](#dup-1)\n")
    assert check([a], tmp_path) == []


def test_slug_matches_github_style():
    assert slug("4-1. System 기준 화면") == "4-1-system-기준-화면"
    assert slug("`/admin/*` 규약 (v2)") == "admin-규약-v2"


def test_slug_keeps_one_hyphen_per_space_like_github():
    assert slug("선행 Input 연결 (Link / Prefill)") == "선행-input-연결-link--prefill"
