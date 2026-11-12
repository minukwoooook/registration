# CI 제안 (비활성)

이 폴더의 파일은 **아직 동작하지 않는다**. 검토한 뒤 사용자가 직접 활성화한다. 정책은 [docs/harness.md](../../docs/harness.md).

| 파일 | 활성화하려면 | 영향 |
|---|---|---|
| `github-actions.yml.example` | `.github/workflows/harness.yml`로 복사 | PR·`main` push마다 `verify.py full`(Oracle XE 포함, 20~30분 예상) |
| `pull_request_template.md` | `.github/pull_request_template.md`로 복사 | PR 본문에 인수 조건·검증 근거·문서 영향 체크리스트 |

## 활성화 전에 확인할 것

- GitHub runner에서 `gvenzl/oracle-xe:21` 이미지 pull(약 3GB)과 첫 기동 시간. 로컬에서 실행해 본 적 없다.
- 필수 검사(required check)와 보호 브랜치는 GitHub 저장소 설정에서 따로 켠다. 이 파일만으로는 병합을 막지 않는다.