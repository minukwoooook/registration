import { describe, expect, it } from "vitest";
import { TYPE_DESCRIPTION, TYPE_ICON } from "./inputTypes";

describe("inputTypes", () => {
  it("describes and draws every Input type with the S8 wording", () => {
    expect(TYPE_DESCRIPTION).toEqual({
      TEXT: "직접 적는 짧은 텍스트",
      DROPDOWN: "목록에서 하나 선택",
      BUTTON: "선택지를 버튼으로 표시",
      CHECKBOX: "확인 여부를 체크",
    });
    expect(Object.keys(TYPE_ICON).sort()).toEqual(Object.keys(TYPE_DESCRIPTION).sort());
  });
});
