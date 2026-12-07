import { QuestionCircleOutlined } from "@ant-design/icons";

// Examples shown inside the Project fields, in the new form and the edit dialog (P9zzj).
// They only guide: the format is not checked.
export const PLACEHOLDER = {
  plmName: "e.g. PG-xxx, xxx-B01, xxx-D01",
  plmCode: "e.g. RGExxxx-01CS",
  name: "e.g. Thetis",
  code: "e.g. S5x9999",
};

// The (?) next to the Project Code label.
export const CODE_TOOLTIP = {
  title: "The code used in the Perforce depot path",
  icon: <QuestionCircleOutlined aria-label="About Project Code" />,
};
