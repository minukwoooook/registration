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
