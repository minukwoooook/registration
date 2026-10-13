# Backend는 Python 3.10에서 돌아가게 만든다

**배경**: 회사 개발 환경의 Backend 런타임은 Python 3.10이고, 패키지는 pip로 설치한다. 지금까지 Backend는 3.12 기준(`requires-python >=3.12`, `python:3.12-slim`)으로 만들어서 3.11 이후 기능(`enum.StrEnum`, `datetime.UTC`)을 쓰고 있었다.

**결정**:
- `requires-python = ">=3.10"`, 로컬(`backend/.python-version`, `python:3.10-slim`)도 3.10으로 맞춘다. 로컬에서 3.10으로 테스트해야 회사에서 깨지지 않는다.
- 3.11 이후에 나온 기능은 쓰지 않는다. ruff `target-version = "py310"`.
- `StrEnum`은 `app.compat.StrEnum`(`str, Enum` + `__str__`이 값을 돌려줌)을 쓴다. 3.12 `enum.StrEnum`과 `str()`·f-string·비교·JSON 결과가 같다.
- `UTC`는 `datetime.timezone.utc`를 쓴다(`app.clock.UTC`).
- 로컬은 계속 uv(`uv.lock`)를 쓰고, 회사용 `backend/requirements.txt`는 `make requirements`로 `uv.lock`에서 만든다(런타임 의존성만, 해시 없음).

## Considered Options

- **각 enum을 `class X(str, Enum)`으로 직접 정의**: 기각. 3.10에서 `str(X.A)`가 `'X.A'`라서 3.12 `StrEnum`과 동작이 달라진다.
- **requirements.txt를 손으로 관리**: 기각. `uv.lock`과 버전이 어긋난다.

## Consequences

- 회사 런타임을 3.11 이상으로 올리면 `app/compat.py`를 지우고 `enum.StrEnum`으로 되돌린다.
- 의존성을 바꾸면 `make requirements`를 실행해서 `requirements.txt`를 같이 커밋한다.
- 일부 의존성은 3.10을 지원하는 버전으로 고정된다(예: `websockets`).
