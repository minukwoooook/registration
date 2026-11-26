import { ProjectOutlined } from "@ant-design/icons";
import { ParentLink } from "./ParentLink";

// The top-left link of S4 and S5 to their Project's hub (S3), wherever the page was opened from.
export function ProjectHubLink({ projectId, name }: { projectId: number; name: string }) {
  return (
    <ParentLink
      to={`/projects/${projectId}`}
      text={`${name} Project 현황으로`}
      icon={<ProjectOutlined />}
    />
  );
}
