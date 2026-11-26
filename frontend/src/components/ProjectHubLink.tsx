import { ProjectOutlined } from "@ant-design/icons";
import { Link } from "react-router";

// The top-left link of S4 and S5 to their Project's hub (S3), wherever the page was opened from
// (screens.md → 공통). No back arrow: it names where it goes, so it does not read as "back".
export function ProjectHubLink({ projectId, name }: { projectId: number; name: string }) {
  const label = `${name} Project 현황으로 이동`;
  return (
    <Link
      to={`/projects/${projectId}`}
      aria-label={label}
      title={label}
      style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
    >
      <ProjectOutlined aria-hidden />
      {`${name} Project 현황으로`}
    </Link>
  );
}
