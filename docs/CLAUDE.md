# docs/ rules

Start from the index in [README.md](README.md): each file has a "when to read" column.

- The docs are written in **Korean**. Domain terms stay in English (Project, Revision, System, Registration, Input, Item, …). Use the exact terms in [CONTEXT.md](../CONTEXT.md) and avoid the words it lists under `_Avoid_` (e.g. never call a System Version a "Revision"; never say "Submit" or "Active" for a Registration Status).
- **Change the docs first.** If the implementation has to depart from them, update the docs before writing code. If the decision is hard to reverse, add an ADR (`adr/NNNN-*.md`, listed in `adr/README.md`).
- When you review or change a design doc, give a recommendation and **ask the user before you edit it**.
- One owner per rule. Link to the owner instead of copying: DB rules → [db/CLAUDE.md](../db/CLAUDE.md); Query executor binds → [spec.md](spec.md) → ADMIN Query 바인드 변수; stage done criteria → [implementation-plan.md](implementation-plan.md); colours → `frontend/src/app/theme.ts`.
- Link with relative Markdown links and cite spec sections by heading name. `make lint` fails on dead links and missing anchors (`scripts/check_md_links.py`), so keep headings stable or update the links.
- `docs/progress.md` holds only the status table and open items. Put per-stage history in `docs/progress/PN-*.md` and stage plans in `docs/plan/PN-*.md`.
- **A new feature is registered before it is built.** Write `plan/PN-<name>.md`, add the stage to [implementation-plan.md](implementation-plan.md) (diagram node and stage table row), and add a `진행 중` row with a plan link to the status table in `progress.md`. While the stage runs, record what is done and what remains in `progress/PN-*.md`, so a session that resumes can find where to continue. When the stage is done, change the status to `완료` and tag the commit.
- `db-guide.html` is for humans; the agent does not read it (denied in `.claude/settings.json`). [erd.md](erd.md) is the source.
