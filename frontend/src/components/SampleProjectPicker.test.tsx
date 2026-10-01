import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { server } from "../mocks/server";
import type { Hub } from "../api/types";
import { CARD } from "../test/projectFixtures";
import { API, renderAt } from "../test/render";
import { SampleProjectPicker, type Sample } from "./SampleProjectPicker";

const HUB: Hub = {
  project: { ...CARD, id: 1 },
  revisions: [{ id: 5, name: "EVT1", mto: null, milestones: [] }],
  commonSystems: [],
  revisionMatrix: [],
  recommendedOnly: [],
};

function Harness({ onChange }: { onChange: (s: Sample) => void }) {
  const [sample, setSample] = useState<Sample>({ projectId: null, revisionId: null });
  return (
    <SampleProjectPicker
      value={sample}
      onChange={(s) => {
        setSample(s);
        onChange(s);
      }}
    />
  );
}

describe("SampleProjectPicker", () => {
  it("searches a Project, then picks one of its Revisions", async () => {
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
    );
    const onChange = vi.fn();
    renderAt(<Harness onChange={onChange} />);
    expect(screen.getByLabelText("샘플 Revision")).toBeDisabled();
    await userEvent.type(screen.getByLabelText("샘플 Project"), "A");
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    expect(onChange).toHaveBeenLastCalledWith({ projectId: 1, revisionId: null });
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    const rev = HUB.revisions[0];
    await userEvent.click(await screen.findByTitle(rev.name));
    expect(onChange).toHaveBeenLastCalledWith({ projectId: 1, revisionId: rev.id });
  });
});
