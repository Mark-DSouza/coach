import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Route, Routes } from "react-router";
import { Layout } from "@/components/layout";
import type { Api } from "@/lib/api";
import { ApiContext } from "@/lib/queries";
import { UnitsProvider } from "@/lib/units-context";
import { Activities, ActivityDetail } from "@/views/activities";
import { Load } from "@/views/load";
import { Running } from "@/views/running";
import { Strength } from "@/views/strength";
import { Today } from "@/views/today";

/** The Dashboard. The router comes from outside: BrowserRouter in main.tsx, MemoryRouter in tests. */
export function App({
  api,
  queryClient,
}: {
  api: Api;
  queryClient: QueryClient;
}) {
  return (
    <ApiContext value={api}>
      <QueryClientProvider client={queryClient}>
        <UnitsProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Today />} />
              <Route path="running" element={<Running />} />
              <Route path="load" element={<Load />} />
              <Route path="strength" element={<Strength />} />
              <Route path="activities" element={<Activities />} />
              <Route path="activities/:id" element={<ActivityDetail />} />
              <Route path="*" element={<Today />} />
            </Route>
          </Routes>
        </UnitsProvider>
      </QueryClientProvider>
    </ApiContext>
  );
}
