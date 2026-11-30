import { Modal } from "antd";
import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";

// Warn before leaving a screen with unsaved changes: in-app navigation (including tab changes
// kept in the URL) asks for confirmation, and closing/reloading the page gets the browser prompt.
// With allowSearchChange, staying on the same path (only the query changes) is not leaving.
export function useLeaveGuard(dirty: boolean, opts?: { allowSearchChange?: boolean }): void {
  const allowSearch = opts?.allowSearchChange === true;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !(allowSearch && currentLocation.pathname === nextLocation.pathname),
  );
  const asking = useRef(false);

  useEffect(() => {
    if (blocker.state !== "blocked") {
      asking.current = false;
      return;
    }
    if (asking.current) return; // the blocker object changes identity on every render
    asking.current = true;
    Modal.confirm({
      title: "You have unsaved changes",
      content: "If you leave, your changes will be lost.",
      okText: "Leave without saving",
      cancelText: "Keep editing",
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
