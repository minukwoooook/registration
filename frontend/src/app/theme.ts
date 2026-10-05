import type { ThemeConfig } from "antd";

// Design tokens from the canvas mockups (screens.md → 시안). The one place colours live:
// components use `C` for custom pieces (badges, chips, stepper) and antd reads `theme`.
export const C = {
  primary: "#1d4fa3",
  primaryHover: "#133a7c",
  primarySoft: "#e8effa",
  primaryDashed: "#9db3d9",
  text: "#1d232b",
  textStrong: "#39414b",
  textSub: "#4a525c",
  muted: "#5f6771",
  faint: "#8a919c",
  line: "#dde1e6",
  lineSoft: "#eef0f3",
  control: "#c9ced5",
  bg: "#f4f5f7",
  headBg: "#f8f9fb",
  chipBg: "#eef0f3",
  // Registration Status
  incBg: "#fff1de",
  incLine: "#e2a15a",
  incText: "#7a3d00",
  doneBg: "#e3e6ea",
  doneText: "#333b45",
  offLine: "#aab1ba",
  warn: "#c26a00",
  warnBg: "#fffaf3",
  draftBg: "#fff8ec",
  required: "#a8321d",
  // value sources
  defaultBg: "#f0ecf8",
  defaultText: "#553a8f",
  roBg: "#f1f3f5", // a read-only (Link) field, canvas `.in.ro`
  // Health Check heatmap squares (canvas S6 `.q`)
  heatError: "#b3261e",
  heatWarn: "#f2c200",
  heatInc: "#4a5a7a",
  heatOk: "#3a9a5b",
  heatDone: "#8d949e",
  heatOff: "#e3e6ea",
  heatNone: "#c3c8ce",
} as const;

/** A router link drawn as the mockups' small button (`.btn.s`), so no button nests in a link. */
export const linkButton = (primary = false) => ({
  display: "inline-flex",
  alignItems: "center",
  height: 26,
  padding: "0 10px",
  borderRadius: 6,
  fontSize: 12,
  border: `1px solid ${primary ? C.primary : C.control}`,
  background: primary ? C.primary : "#fff",
  color: primary ? "#fff" : C.text,
});

export const FONT = "'IBM Plex Sans KR', sans-serif";
export const MONO = "'IBM Plex Mono', monospace";

export const theme: ThemeConfig = {
  token: {
    colorPrimary: C.primary,
    colorLink: C.primary,
    colorLinkHover: C.primaryHover,
    colorText: C.text,
    colorTextSecondary: C.muted,
    colorBorder: C.control,
    colorBorderSecondary: C.line,
    colorBgLayout: C.bg,
    colorWarning: C.warn,
    colorError: C.required,
    fontFamily: FONT,
    fontFamilyCode: MONO,
    fontSize: 13,
    borderRadius: 6,
    borderRadiusLG: 8,
    controlHeight: 32,
  },
  components: {
    Layout: { headerBg: "#fff", bodyBg: C.bg, headerHeight: 52, headerPadding: "0 28px" },
    Menu: {
      itemColor: C.textSub,
      horizontalItemSelectedColor: C.primary,
      itemHoverColor: C.primary,
      horizontalLineHeight: "50px",
      fontSize: 14,
    },
    Card: { headerFontSize: 15, colorBorderSecondary: C.line },
    Table: {
      headerBg: C.headBg,
      headerColor: C.textSub,
      headerSplitColor: "transparent",
      borderColor: C.lineSoft,
      cellPaddingBlock: 9,
      cellPaddingInline: 12,
      cellFontSize: 13,
    },
    Segmented: {
      itemSelectedBg: C.primary,
      itemSelectedColor: "#fff",
      trackBg: "#fff",
      trackPadding: 0,
    },
    Tabs: { itemColor: C.textSub, itemSelectedColor: C.text, fontSize: 13 },
    Tag: { defaultBg: C.chipBg, defaultColor: C.textStrong },
    Form: { labelFontSize: 12, labelColor: C.textStrong, verticalLabelPadding: "0 0 6px" },
  },
};
