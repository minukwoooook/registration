# frontend/ rules

React + TypeScript (Vite, Ant Design, TanStack Query, React Router, react-hook-form, React Flow + dagre).

@../docs/ui/style.md

## Where to look

- Routes and per-screen behavior: [docs/ui/screens.md](../docs/ui/screens.md). Open only the screen you are changing (S1…S12).
- Colour values: `src/app/theme.ts` (`C`, `STATE`). Sizes and responsive rules: `src/styles/page.css` (`reg-*` classes). Do not add new colours.
- API shapes: `src/api/schema.d.ts` is generated. Run `make gen-api` after a backend API change; `make lint` fails if it is stale.

## Runs inside the company portal

- The app is an **iframe in the existing portal**. The user ID arrives from the portal, is kept in memory and sent as `X-User-Id`. The portal strips `/common/v3/reg` and passes the app path plus `?userId=` as the iframe src; the app reports route changes back with `postMessage` ([ADR-0022](../docs/adr/0022-portal-integration-contract.md)).
- The company prod image is served under `/registration/` (build-time `VITE_BASE_PATH`, [ADR-0045](../docs/adr/0045-serve-under-base-path.md)); locally and in dev it is `/`. Routes and every path inside the app are app paths without the base. Navigate with the router; anything that reads `window.location` or builds a `fetch`/`window.open`/`<a href>` URL goes through `src/app/basePath.ts`, or it breaks only in prod.
- Locally the `dev-shell` page stands in for the portal (`dev-shell/index.html`).
- No logo, breadcrumb or footer: the portal already shows the product name.

## Tests

- Vitest + Testing Library next to the component (`Foo.test.tsx`). `make test-frontend`, `npm run lint` (eslint + prettier).
- Which changes need a new test and which are presentation-only: root [CLAUDE.md](../CLAUDE.md) → Tests and verification by change type.
- **antd dialogs flake under full-suite load**: a newly opened dialog (esp. `Modal.confirm`) can sit in `ant-zoom-appear-prepare` with `pointer-events: none`. No global motion-off works (tried and rejected). Retry the click per test:
  `await waitFor(async () => { await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!) }, { timeout: 5000 })` (see `InputsTab` tests).
- UI changes: check with the Playwright MCP at 1440 / 1100 / 820 px, and watch the console for errors. Nobody opens the app on a phone, so 390px (phone width) problems are out of scope unless the user asks ([P9i](../docs/plan/P9i-s4-responsive.md)).
