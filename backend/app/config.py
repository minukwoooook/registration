from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Read from environment variables (DB_DSN, DB_USER, ...)."""

    db_dsn: str
    db_user: str
    db_password: str
    db_pool_min: int = 1
    db_pool_max: int = 10
    # Sync worker threads and queue (architecture.md → sync runner). 0 workers: none start (the
    # DB tests run Sync attempts themselves).
    sync_workers: int = 2
    sync_queue_size: int = 1000
    internal_api_token: str
    # /api/v1/ext/*: the shared key, accepted as the LEGACY API Client while callers move to their
    # own API Tokens (ADR-0050). Empty = only tokens open the API.
    external_api_token: str = ""
    # Fernet key that encrypts the API Token text so an ADMIN can view it again (ADR-0050).
    # Empty or malformed = issuing and viewing are refused; authentication never needs it.
    ext_token_key: str = ""
    # Browser origins allowed to call /api/v1/ext/*, comma separated (ADR-0043). localhost and
    # 127.0.0.1 on any port are always allowed; empty = localhost only.
    cors_allowed_origins: str = ""
    # An instance that serves only /api/v1/ext/* and /healthz, without the Sync worker (P9zzx:
    # the closed network). The screen API trusts X-User-Id alone, so it is never served there.
    ext_only: bool = False
    # Mail deep links: this prefix + the app path (the portal's /common/v3/reg in the company).
    mail_link_base: str = ""
    # Mail goes only to these domains, comma separated (spec.md → 메일 수신자). The default is the
    # company's, so a missing setting never lets a mail out; local and tests add example.com.
    mail_allowed_domains: str = "samsung.com,partner.sec.co.kr,partner.samsung.com"
    # Daily log files (architecture.md → 로그): the PVC path in the company; empty = stderr only.
    log_dir: str = ""
    # Local only: registers POST /internal/dev/clock (D7). Never set in production.
    dev_clock_enabled: bool = False
    # Local only: registers the fake Checkbox plugin (app.actions.dev_fake). Never in production.
    dev_plugins_enabled: bool = False
    # Jira Server/DC for the jira_project_admin plugin; unset (local) means not registered.
    jira_base_url: str = ""
    jira_token: str = ""
    # The Jira option API connections (JIRA_INSTANCES and per-key <KEY>_URL/_NAME/_TOKEN) are
    # read from the environment by app.option_apis.jira, since their names vary.
