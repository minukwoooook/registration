import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { message } from "antd";

// Common error handling (D4 → P0): every failed request shows the server's message.
// Screens that handle an error themselves (e.g. field errors) set meta: { silent: true }.
const notify = (error: Error, meta?: Record<string, unknown>) => {
  if (!meta?.silent) message.error(error.message);
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (e, q) => notify(e, q.meta) }),
  mutationCache: new MutationCache({ onError: (e, _v, _c, m) => notify(e, m.meta) }),
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
