from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Read from environment variables (DB_DSN, DB_USER, ...)."""

    db_dsn: str
    db_user: str
    db_password: str
    db_pool_min: int = 1
    db_pool_max: int = 10
    internal_api_token: str
    # Mail deep links: this prefix + the app path (the portal's /common/v3/reg in the company).
    mail_link_base: str = ""
    # Local only: registers POST /internal/dev/clock (D7). Never set in production.
    dev_clock_enabled: bool = False
    # Local only: registers the fake Checkbox plugin (app.actions.dev_fake). Never in production.
    dev_plugins_enabled: bool = False
    # Jira Server/DC for the jira_project_admin plugin; unset (local) means not registered.
    jira_base_url: str = ""
    jira_token: str = ""
