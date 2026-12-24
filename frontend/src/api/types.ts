// Response and request types generated from the backend OpenAPI (D5, `make gen-api`).
import type { components } from "./schema";

type S = components["schemas"];

export type Me = S["CurrentUser"];
export type QueryPurpose = S["QueryPurpose"];
export type AdminQuery = S["AdminQueryOut"];
export type QueryTestResult = S["QueryTestOut"];
export type SubcatType = S["SubcatTypeOut"];
export type ProjectAttrDef = S["ProjectAttrDefOut"];
export type CodeGroup = S["CodeGroupOut"];
export type Code = S["CodeOut"];
export type Lookups = S["LookupsOut"];
export type InputTypeAttrDef = S["InputTypeAttrDefOut"];
export type UserSummary = S["UserOut"];
export type ExtTokenRow = S["ExtTokenRowOut"];
export type ExtTokenIssued = S["ExtTokenIssued"];

export type Scope = S["Scope"];
export type InputType = S["InputType"];
export type SystemInfo = S["SystemOut"];
export type Definition = S["Definition"];
export type SectionDef = S["SectionDef"];
export type InputDef = S["InputDef"];
export type AttrDef = S["AttrDef"];
export type OptionDef = S["OptionDef"];
export type VersionDefinition = S["VersionDefinitionOut"];
export type VersionSummary = S["VersionSummary"];
export type Change = S["Change"];
export type DraftWarning = S["DraftWarning"];
export type PublishResult = S["PublishOut"];
export type PredecessorList = S["PredecessorsOut"];
export type SystemBrief = S["SystemBriefOut"];
export type Dependents = S["DependentsOut"];
export type Graph = S["GraphOut"];

export type ErpProject = S["ErpProjectOut"];
export type ErpSearch = S["ErpSearchOut"];
export type PlmName = S["PlmNameOut"];
export type RevisionCandidate = S["RevisionCandidate"];
export type ProjectSummary = S["ProjectSummary"];
export type ProjectOut = S["ProjectOut"];
export type Hub = S["HubOut"];
export type ProjectCard = S["ProjectCard"];
export type Revision = S["RevisionOut"];
export type ErpDiff = S["ErpDiff"];
export type AliasItem = S["AliasItem"];
export type ProjectTeams = S["ProjectTeamsOut"];

export type RegStatus = "INCOMPLETE" | "IN_PROGRESS" | "DONE" | "DEACTIVATED";
export type Form = S["FormOut"];
export type FormSection = S["FormSection"];
export type FormInput = S["FormInput"];
export type FormValue = S["FormValue"];
export type Missing = S["MissingOut"];
export type FormPredecessor = S["FormPredecessor"];
export type LinkIssue = S["LinkIssue"];
export type RegistrationHeader = S["RegistrationHeader"];
// Request bodies: fields with a server default (source = USER) may be left out.
export type ValueChange = Omit<S["ValueChange"], "source"> & { source?: S["SaveSource"] };
export type ValuesPatch = Omit<S["ValuesPatch"], "changes"> & { changes: ValueChange[] };
export type ItemRef = S["ItemRef"];
export type SaveResult = S["SaveOut"];
export type CreateResult = S["CreateOut"];
export type SystemCandidate = S["SystemCandidate"];
export type EmbedLookup = S["EmbedLookupOut"];
export type HubCell = S["HubCell"];
export type HubMatrixRow = S["HubMatrixRow"];
export type DeleteDryRun = S["DeleteDryRun"];
export type Invalidated = S["Invalidated"];
export type StatusResult = S["StatusOut"];
export type RegDeleteDryRun = S["RegDeleteOut"];
export type HistoryPage = S["HistoryOut"];
export type HistoryEntry = HistoryPage["entries"][number];
export type RegistrationPlan = S["PlanOut"];
export type CopySource = S["CopySource"];
export type CopyPreview = S["CopyPreviewOut"];

// Recommendations, overview (S1), Default Systems and Alarm Rules (P7)
export type Reason = S["ReasonOut"];
export type Overview = S["OverviewOut"];
export type OverviewTask = S["Task"];
export type OverviewRow = S["ProjectRowOut"];
export type OverviewSystemRow = S["SystemRowOut"];
export type OverviewChip = S["Chip"];
export type DefaultPtypes = S["DefaultPtypesOut"];
export type SystemDefaultPtypes = S["SystemDefaultPtypes"];
export type DefaultRow = S["DefaultRow"];
export type ApplyPreview = S["ApplyPreviewOut"];
export type ApplyItem = S["ApplyItem"];
export type AlarmRule = S["AlarmRuleOut"];

// Health Check (P8): S8 상태 체크 tab, S6 히트맵, the job runner
export type HealthQuery = S["HealthQueryOut"];
export type HealthBinds = S["HealthBindsOut"];
export type HealthBind = S["HealthBind"];
export type HealthItem = S["HealthItem"];
export type CheckResult = S["CheckOut"];
export type HealthHistory = S["HealthHistoryOut"];
export type Heatmap = S["HeatmapOut"];
export type HeatmapRow = S["HeatmapRow"];
export type HeatmapCell = S["HeatmapCell"];
export type HeatmapDetail = S["HeatmapDetail"];
export type HeatState = "ERROR" | "WARNING" | "INCOMPLETE" | "OK" | "DONE" | "DEACTIVATED";
export type JobStarted = S["JobStarted"];
export type Job = S["JobOut"];

// Bulk apply, S12 System 기준 화면, PIVOT SQL (P9)
export type VersionApplyPreview = S["VersionApplyPreviewOut"];
export type VersionApplyItem = S["VersionApplyItem"];
export type VersionApplyReason = S["VersionApplyReason"];
export type VersionApplyResult = S["VersionApplyOut"];
export type RegistrationList = S["RegistrationListOut"];
export type ListRow = S["ListRow"];
export type ListColumn = S["ListColumn"];
export type ViewSystem = S["ViewSystem"];
export type Compare = S["CompareOut"];
export type CompareRow = S["CompareRowOut"];
export type CompareCell = S["CompareCellOut"];
export type PivotSql = S["PivotOut"];

// Sync Query (P9zo)
export type SyncQuery = S["SyncQueryOut"];
export type SyncBinds = S["SyncBindsOut"];
export type SyncBind = S["SyncBind"];
export type SyncTestOut = S["SyncTestOut"];
export type SyncStates = S["SyncStatesOut"];
export type SyncStateEntry = S["SyncStateEntry"];
export type SyncRuns = S["SyncRunsOut"];
export type SyncRunEntry = S["SyncRunEntry"];
export type SyncHistory = S["SyncHistoryOut"];
export type SyncHistEntry = S["SyncHistEntry"];

// Runtime (ADMIN Query · Action): the screen's current values, before saving.
export type FormValues = { common: Record<string, string>; item: Record<string, string> };
export type RuntimeOption = S["OptionOut"];
export type ActionResult = S["ActionOut"];
export type ActionPlugin = S["ActionPluginOut"];
export type OptionApis = S["OptionApisOut"];
