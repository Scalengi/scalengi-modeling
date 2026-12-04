import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@scalengi/modeling-react/style.css";
import "./style.css";
import { StudioApp } from "./studio-app";

// Test bench only: the host owns the theme attribute and its variables.
if (new URLSearchParams(location.search).get("theme") === "dark")
  document.documentElement.dataset.theme = "dark";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StudioApp />
  </StrictMode>,
);
