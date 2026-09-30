import { Tabs } from "antd";
import { useSearchParams } from "react-router";
import { AliasesTab } from "./AliasesTab";
import { CodesTab } from "./CodesTab";
import { ProjectAttrDefsTab } from "./ProjectAttrDefsTab";
import { SubcatTypesTab } from "./SubcatTypesTab";

const TABS = [
  { key: "subcat", label: "Sub Category 타입", children: <SubcatTypesTab /> },
  { key: "attrs", label: "Project 확장 속성", children: <ProjectAttrDefsTab /> },
  { key: "aliases", label: "팀별 과제명 · 관련 팀", children: <AliasesTab /> },
  { key: "codes", label: "코드", children: <CodesTab /> },
];

// S11 기준 정보 (/admin/settings?tab=). The tab lives in the URL.
export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const active = TABS.some((t) => t.key === params.get("tab")) ? params.get("tab")! : "subcat";
  return (
    <Tabs
      type="card"
      activeKey={active}
      onChange={(tab) => setParams({ tab })}
      items={TABS}
      destroyOnHidden
    />
  );
}
