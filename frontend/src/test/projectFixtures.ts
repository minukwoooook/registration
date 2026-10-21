// Test fixtures for the Project hub screens.
import type { Lookups, ProjectCard } from "../api/types";

export const LOOKUPS: Lookups = {
  systems: [],
  systemGroups: [],
  productTypes: [
    { code: "SOC", name: "SoC" },
    { code: "SENSOR", name: "Sensor" },
  ],
  codes: {},
  subcatTypes: [],
  inputTypeAttrDefs: [],
  projectAttrDefs: [{ attrKey: "owner_div", label: "담당 사업부", sortOrder: 1, use: true }],
  teams: [
    { code: "SOC_DEV", name: "SoC개발팀" },
    { code: "VERIFY", name: "검증팀" },
  ],
};

export const CARD: ProjectCard = {
  id: 1,
  code: "PRJ1",
  name: "A-Chip",
  displayName: "A칩",
  productType: "SOC",
  plmCode: "PLM-0012",
  plmName: "A-Chip Platform",
  plmProjectCode: "PPC-0012",
  praDate: "2026-12-15",
  source: "ERP",
  status: "ONGOING",
  erpDiff: [],
  erpRowMissing: false,
  teams: ["SOC_DEV"],
  aliases: [{ teamCode: "VERIFY", alias: "A칩" }],
  attrs: [{ key: "owner_div", label: "담당 사업부", value: "System LSI" }],
  closeSuggested: false,
};

/** The fields of a predecessor (form, S4 candidate) that most tests leave alone. */
export const PRED = {
  description: null,
  scope: "P",
  available: true,
  unavailableReason: null,
  revisions: null,
};
