import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { registerSW } from "virtual:pwa-register";
import { App } from "@/App";
import { createApi } from "@/lib/api";
import { createQueryClient } from "@/lib/query-client";
import "./index.css";

registerSW({ immediate: true });

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App api={createApi()} queryClient={createQueryClient()} />
    </BrowserRouter>
  </StrictMode>,
);
