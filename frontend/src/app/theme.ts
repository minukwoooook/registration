import type { ThemeConfig } from "antd";

// Design tokens from docs/ui/style.md. The one place colours live: components use `C`
// for custom pieces (badges, chips), `STATE` for status colours, and antd reads `theme`.
export const C = {
  primary: "#315baf",
  primaryHover: "#244a95",
  primarySoft: "#f1f5fc",
  primaryDashed: "#9fb4dc",
  text: "#242a35",
  textStrong: "#303948",
  textSub: "#535c6c",
  muted: "#7a8291",
  faint: "#9299a5",
  line: "#e3e7ed",
  lineSoft: "#edf0f4",
  control: "#e1e5ec",
  bg: "#f7f8fa",
  headBg: "#fafbfc",
  chipBg: "#f2f4f8",
  // attention (amber): Draft warnings, 미완료 종료
  incBg: "#fcf3e5",
  incLine: "#e8cf9f",
  incText: "#876635",
  doneBg: "#f0f2f5",
  doneText: "#939baa",
  offLine: "#c5cbd4",
  warn: "#b98129",
  draftBg: "#fffaf1",
  required: "#b75b60",
  // value sources
  defaultBg: "#f3f0f9",
  defaultText: "#6a5a9a",
  roBg: "#f6f7f9", // a read-only (Link) field
} as const;

/** One look per status, the same on every screen (screens.md → 공통 표시 규칙). */
export const STATE = {
  progress: { bg: "#edf3fd", fg: "#577bb8" }, // IN_PROGRESS 등록 완료
  // PM action (ui/style.md → 디자인 방향): INCOMPLETE 입력 필요 filled, 추가 필요 outlined
  need: { bg: "#fdf0e8", fg: "#a85524" },
  end: { bg: "#f0f2f5", fg: "#939baa" }, // DONE 지원 종료 / 완료
  off: { bg: "#f8f9fb", fg: "#b5bbc5" }, // DEACTIVATED, 추가 전
  ok: { bg: "#eef5f0", fg: "#608672" },
  error: { bg: "#fbeff0", fg: "#b2676b" },
  warn: { bg: "#fff5e5", fg: "#ae8b4a" },
  attention: { bg: "#fcf3e5", fg: "#b28a45" }, // 미완료 종료
} as const;

/** A router link drawn as a small button, so no button nests in a link. */
export const linkButton = (primary = false) => ({
  display: "inline-flex",
  alignItems: "center",
  height: 28,
  padding: "0 12px",
  borderRadius: 6,
  fontSize: 12,
  border: `1px solid ${primary ? C.primary : "#e1e4ea"}`,
  background: primary ? C.primary : "#fff",
  color: primary ? "#fff" : C.textSub,
});

/** 입력 필요 as a button (S3 등록 표, 남은 일 패널): filled in the PM-action orange. */
export const needButton = {
  display: "inline-flex",
  alignItems: "center",
  height: 26,
  padding: "0 10px",
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: "nowrap",
  background: STATE.need.fg,
  color: "#fff",
} as const;

/** The page title of screens that keep their own title row (S3–S5, S7–S12). */
export const TITLE = { margin: 0, fontSize: 24, fontWeight: 650, letterSpacing: -0.8 } as const;

export const FONT = `Inter, "Noto Sans KR", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
export const MONO = "'IBM Plex Mono', monospace";

export const theme: ThemeConfig = {
  token: {
    colorPrimary: C.primary,
    colorLink: C.primary,
    colorLinkHover: C.primaryHover,
    colorText: C.text,
    colorTextSecondary: C.muted,
    colorTextTertiary: C.faint,
    colorBorder: C.control,
    colorBorderSecondary: C.lineSoft,
    colorBgLayout: C.bg,
    colorWarning: C.warn,
    colorError: C.required,
    colorSuccess: "#56836d",
    fontFamily: FONT,
    fontFamilyCode: MONO,
    fontSize: 14,
    borderRadius: 6,
    borderRadiusLG: 10,
    controlHeight: 32,
    controlHeightLG: 36,
  },
  components: {
    Layout: { headerBg: "#fff", bodyBg: C.bg, headerHeight: 70, headerPadding: "0 40px" },
    Menu: {
      itemColor: "#727b89",
      itemHoverColor: "#284f9e",
      horizontalItemSelectedColor: "#284f9e",
      horizontalItemHoverColor: "#284f9e",
      horizontalLineHeight: "68px",
      activeBarHeight: 2,
      itemPaddingInline: 16,
      fontSize: 13,
    },
    Button: {
      defaultBorderColor: "#e1e4ea",
      defaultColor: C.textSub,
      primaryShadow: "0 2px 3px #203d7010",
      defaultShadow: "none",
      borderRadius: 7,
    },
    Card: { headerFontSize: 14, colorBorderSecondary: C.line, borderRadiusLG: 10 },
    Table: {
      headerBg: C.headBg,
      headerColor: "#8b93a1",
      headerSplitColor: "transparent",
      borderColor: C.lineSoft,
      rowHoverBg: "#fafbfd",
      cellPaddingBlock: 16,
      cellPaddingInline: 18,
      cellPaddingBlockSM: 10,
      cellPaddingInlineSM: 12,
      cellFontSize: 12,
      cellFontSizeSM: 12,
    },
    Segmented: {
      trackBg: C.chipBg,
      itemSelectedBg: "#fff",
      itemSelectedColor: "#303b4e",
      itemColor: "#8a92a0",
    },
    Tabs: {
      itemColor: "#8a92a0",
      itemSelectedColor: "#303b4e",
      itemHoverColor: "#303b4e",
      inkBarColor: "#415f98",
      horizontalItemGutter: 26,
      titleFontSize: 13,
    },
    Tag: { defaultBg: C.chipBg, defaultColor: C.textSub },
    Modal: { titleFontSize: 20, borderRadiusLG: 12 },
    Drawer: { colorBgMask: "#24344c25" },
    Form: { labelFontSize: 12, labelColor: C.textStrong, verticalLabelPadding: "0 0 6px" },
  },
};
