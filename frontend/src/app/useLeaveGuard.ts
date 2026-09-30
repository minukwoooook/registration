import { Modal } from "antd";
import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";

// Warn before leaving a screen with unsaved changes: in-app navigation (including tab changes
// kept in the URL) asks for confirmation, and closing/reloading the page gets the browser prompt.
export function useLeaveGuard(dirty: boolean): void {
  const blocker = useBlocker(dirty);
  const asking = useRef(false);

  useEffect(() => {
    if (blocker.state !== "blocked") {
      asking.current = false;
      return;
    }
    if (asking.current) return; // the blocker object changes identity on every render
    asking.current = true;
    Modal.confirm({
      title: "저장하지 않은 변경이 있습니다",
      content: "떠나면 변경 내용이 사라집니다.",
      okText: "저장하지 않고 떠나기",
      cancelText: "계속 편집",
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    });
  }, [blocker]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
