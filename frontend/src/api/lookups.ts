import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";
import type { Lookups } from "./types";

/** Reference data (codes, Product Types, Sub Category types, attribute definitions). */
export function useLookups() {
  return useQuery({
    queryKey: ["lookups"],
    queryFn: () => apiFetch<Lookups>("/lookups"),
    staleTime: 60_000,
  });
}
