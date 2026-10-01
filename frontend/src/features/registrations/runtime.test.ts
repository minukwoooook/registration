import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { API } from "../../test/render";
import { apiRuntime, formValuesFor } from "./runtime";

const TARGET = { systemId: 3, versionId: 12, projectId: 1, revisionId: 5 };
const VALUES = { common: { jira_key: "DV-A" }, item: {} };

describe("apiRuntime", () => {
  it("posts the target, the Input and the screen values", async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/runtime/options`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ options: [{ value: "a", label: "A" }], truncated: false });
      }),
    );
    const r = await apiRuntime(TARGET).options("mods", "CPU", VALUES);
    expect(r.options).toEqual([{ value: "a", label: "A" }]);
    expect(body).toEqual({ ...TARGET, inputKey: "mods", item: "CPU", formValues: VALUES });
  });

  it("asks for Block candidates by Section", async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/runtime/subcat-candidates`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ candidates: [], truncated: false });
      }),
    );
    await apiRuntime(TARGET).candidates("blk", VALUES);
    expect(body).toEqual({ ...TARGET, sectionKey: "blk", formValues: VALUES });
  });

  it("runs an Action", async () => {
    server.use(
      http.post(`${API}/runtime/action`, () =>
        HttpResponse.json({ status: "FAIL", message: "no" }),
      ),
    );
    expect(await apiRuntime(TARGET).action("ok", null, VALUES)).toEqual({
      status: "FAIL",
      message: "no",
    });
  });
});

describe("formValuesFor", () => {
  const cells = new Map<string, string[]>([
    ["jira_key|", ["DV-A"]],
    ["memo|", []],
    ["spec|CPU", ["/cpu"]],
    ["spec|GPU", ["/gpu"]],
    ["mods|", ["a", "b"]],
  ]);
  const value = (key: string, item: string | null) => cells.get(`${key}|${item ?? ""}`) ?? [];
  const sections = [
    {
      sectionKey: "common",
      subcatType: null,
      inputs: [{ inputKey: "jira_key" }, { inputKey: "memo" }, { inputKey: "mods" }],
    },
    { sectionKey: "blk", subcatType: "BLOCK", inputs: [{ inputKey: "spec" }] },
  ];

  it("takes the first value of each filled common cell and of the Item's cells", () => {
    expect(formValuesFor(sections, value, "CPU")).toEqual({
      common: { jira_key: "DV-A", mods: "a" },
      item: { spec: "/cpu" },
    });
    expect(formValuesFor(sections, value, null)).toEqual({
      common: { jira_key: "DV-A", mods: "a" },
      item: {},
    });
  });
});
