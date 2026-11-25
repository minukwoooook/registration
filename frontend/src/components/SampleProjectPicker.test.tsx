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

function Harness({
  onChange,
  anyRevision = false,
}: {
  onChange: (s: Sample) => void;
  anyRevision?: boolean;
}) {
  const [sample, setSample] = useState<Sample>({ projectId: null, revisionId: null });
  return (
    <SampleProjectPicker
      value={sample}
      anyRevision={anyRevision}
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

  it("lists only the Project's Revisions unless any Revision is allowed", async () => {
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
    );
    renderAt(<Harness onChange={() => {}} />);
    await userEvent.type(screen.getByLabelText("샘플 Project"), "A");
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    expect(await screen.findByTitle("EVT1")).toBeInTheDocument();
    expect(screen.queryByTitle("EVT0")).not.toBeInTheDocument();
  });

  describe("with any Revision (S8 미리보기)", () => {
    async function pickProject(onChange: (s: Sample) => void) {
      server.use(
        http.get(`${API}/projects`, () =>
          HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
        ),
        http.get(`${API}/projects/1/hub`, () =>
          HttpResponse.json({
            ...HUB,
            revisions: [
              { id: 5, name: "EVT1", milestones: [] },
              { id: 6, name: "DVT", milestones: [] },
            ],
          }),
        ),
      );
      renderAt(<Harness onChange={onChange} anyRevision />);
      await userEvent.type(screen.getByLabelText("샘플 Project"), "A");
      await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
      await userEvent.click(screen.getByLabelText("샘플 Revision"));
    }

    it("offers the Project's Revisions and EVT0 and EVT1, each name once", async () => {
      await pickProject(() => {});
      expect(await screen.findByTitle("DVT")).toBeInTheDocument();
      expect(screen.getByTitle("EVT0")).toBeInTheDocument();
      expect(screen.getAllByTitle("EVT1")).toHaveLength(1);
    });

    it("picks an added Revision by id", async () => {
      const onChange = vi.fn();
      await pickProject(onChange);
      await userEvent.click(await screen.findByTitle("DVT"));
      expect(onChange).toHaveBeenLastCalledWith({
        projectId: 1,
        revisionId: 6,
        projectCode: "PRJ1",
        revisionName: "DVT",
      });
    });

    it("picks EVT0 the Project does not have by name only", async () => {
      const onChange = vi.fn();
      await pickProject(onChange);
      await userEvent.click(await screen.findByTitle("EVT0"));
      expect(onChange).toHaveBeenLastCalledWith({
        projectId: 1,
        revisionId: null,
        projectCode: "PRJ1",
        revisionName: "EVT0",
      });
    });

    it("takes a typed name not in the list, upper case without spaces", async () => {
      const onChange = vi.fn();
      await pickProject(onChange);
      await userEvent.type(screen.getByLabelText("샘플 Revision"), "pvt 1");
      await userEvent.click(await screen.findByTitle("PVT1"));
      expect(onChange).toHaveBeenLastCalledWith({
        projectId: 1,
        revisionId: null,
        projectCode: "PRJ1",
        revisionName: "PVT1",
      });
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
