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
  revisions: [{ id: 5, name: "EVT1", milestones: [] }],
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
    // The code and Revision name come along: they are :project_code and :revision.
    expect(onChange).toHaveBeenLastCalledWith({
      projectId: 1,
      revisionId: null,
      projectCode: "PRJ1",
      revisionName: null,
    });
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    const rev = HUB.revisions[0];
    await userEvent.click(await screen.findByTitle(rev.name));
    expect(onChange).toHaveBeenLastCalledWith({
      projectId: 1,
      revisionId: rev.id,
      projectCode: "PRJ1",
      revisionName: "EVT1",
    });
  });

  it("lists the first Projects as soon as the box opens, before any term", async () => {
    const urls: string[] = [];
    server.use(
      http.get(`${API}/projects`, ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]);
      }),
    );
    renderAt(<Harness onChange={() => {}} />);
    await userEvent.click(screen.getByLabelText("샘플 Project"));
    expect(await screen.findByTitle("PRJ1 · A칩")).toBeInTheDocument();
    expect(new URL(urls.at(-1)!).searchParams.get("q")).toBe("");
  });

  it("can search only Projects with a Registration and leave out the Revision", async () => {
    const urls: string[] = [];
    server.use(
      http.get(`${API}/projects`, ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]);
      }),
    );
    renderAt(
      <SampleProjectPicker
        value={{ projectId: null, revisionId: null }}
        onChange={() => {}}
        registeredOnly
        withRevision={false}
      />,
    );
    expect(screen.queryByLabelText("샘플 Revision")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("샘플 Project"), "A");
    expect(await screen.findByTitle("PRJ1 · A칩")).toBeInTheDocument();
    expect(new URL(urls.at(-1)!).searchParams.get("registered")).toBe("true");
  });
});
