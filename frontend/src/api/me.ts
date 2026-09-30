import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";
import type { Me } from "./types";

/** The signed-in user. Loaded once; the layout shows its own notice when it fails. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<Me>("/me"),
    staleTime: Infinity,
    meta: { silent: true },
  });
}
