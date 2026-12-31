import { expect, test, type APIRequestContext } from "@playwright/test";
import {
  admin,
  API,
  commonSection,
  createSystem,
  projectBody,
  unique,
} from "../helpers/api";
import { openArea } from "../helpers/s8";
import { shell } from "../helpers/shell";

// P9zu: an ADMIN reorders static options and picks a fixed default from them; a static multi
// Button saves in the option order, not the pick order (plan P9zu → 만드는 순서 6).

const PM = { "X-User-Id": "pm01" };

async function pm<T>(r: APIRequestContext, path: string, data: unknown) {
  const res = await r.post(`${API}${path}`, { headers: PM, data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as T;
}

async function saved(r: APIRequestContext, regId: number) {
  const res = await r.get(`${API}/registrations/${regId}/form`, {
    headers: PM,
  });
  const form = (await res.json()) as {
    values: { inputKey: string; values: string[] }[];
  };
  return form.values.find((v) => v.inputKey === "mods")?.values;
}

test("reordered static options set the default and the saved order", async ({
  page,
  request,
}) => {
  const { id } = await createSystem(request, unique("ZUSYS"), "P");
  await admin.put(request, `/admin/systems/${id}/draft`, {
    sections: [
      commonSection({
        inputKey: "mods",
        type: "BUTTON",
        label: "Mods",
        required: false,
        attrs: [
          { key: "option_source", values: ["STATIC"] },
          { key: "multi_yn", values: ["Y"] },
        ],
        options: [
          { value: "A", label: "Alpha" },
          { value: "B", label: "Beta" },
          { value: "C", label: "Gamma" },
        ],
      }),
    ],
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });

  // 1. S8: move C to the top with the keyboard, then pick the defaults Alpha and Gamma
  await page.goto(shell("adm01", `/admin/systems/${id}?tab=inputs`));
  let app = page.frameLocator("#app");
  await app.getByRole("button", { name: "Mods", exact: true }).click();
  // 선택지 설정 is not folded (P9zw).
  const values = app.getByLabel(/^선택지 \d+ 저장 값$/);
  await expect(values).toHaveCount(3);
  // dnd-kit measures between keys: wait for the pick-up, then its announcement per move.
  const handle = app.getByRole("button", { name: "선택지 3 이동" });
  const announced = app.locator("[id^=DndLiveRegion]");
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowUp");
  await expect(announced.filter({ hasText: "droppable area 1" })).toHaveCount(
    1,
  );
  await page.keyboard.press("ArrowUp");
  await expect(announced.filter({ hasText: "droppable area 0" })).toHaveCount(
    1,
  );
  await page.keyboard.press("Space");
  await expect
    .poll(() =>
      values.evaluateAll((els) =>
        els.map((e) => (e as HTMLInputElement).value),
      ),
    )
    .toEqual(["C", "A", "B"]);

  await openArea(app, "기본값");
  await app.getByLabel("기본값 출처", { exact: true }).click();
  await app.getByTitle("정적 목록", { exact: true }).last().click();
  await app.getByLabel("기본값", { exact: true }).click();
  await app.getByTitle("Alpha", { exact: true }).last().click();
  await app.getByTitle("Gamma", { exact: true }).last().click();
  const chosen = app
    .getByRole("region", { name: "설정 영역" })
    .locator(".ant-select-selection-item-content");
  await expect(chosen).toHaveText(["Gamma", "Alpha"]);

  await app
    .getByRole("button")
    .filter({ hasText: /^Draft 저장$/ })
    .click();
  await expect(app.getByText("저장됨")).toBeVisible();
  await admin.post(request, `/admin/systems/${id}/draft/publish`, {});

  // 2. a new Registration takes the default in the option order
  const code = unique("ZUPRJ");
  const prj = await pm<{ id: number }>(
    request,
    "/projects",
    projectBody(code, `${code} 순서`),
  );
  const reg = await pm<{ id: number }>(request, "/registrations", {
    systemId: id,
    projectId: prj.id,
    revisionId: null,
    changes: [],
    itemsAdded: [],
  });
  expect(await saved(request, reg.id)).toEqual(["C", "A"]);

  // 3. S5: the list shows the option order; Beta picked last is still saved last in that order
  await page.goto(shell("pm01", `/registrations/${reg.id}`));
  app = page.frameLocator("#app");
  await app.getByRole("button", { name: "Look up Mods" }).click();
  const dialog = app.getByRole("dialog", { name: "Mods" });
  await expect(dialog.getByRole("checkbox")).toHaveCount(3);
  await expect(dialog.locator("label")).toHaveText(["Gamma", "Alpha", "Beta"]);
  await dialog.getByLabel("Beta", { exact: true }).check();
  await dialog.getByRole("button", { name: "Select" }).click();
  await app
    .getByRole("button")
    .filter({ hasText: /^Save$/ })
    .click();
  await expect(app.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
  expect(await saved(request, reg.id)).toEqual(["C", "A", "B"]);
  expect(errors).toEqual([]);
});
