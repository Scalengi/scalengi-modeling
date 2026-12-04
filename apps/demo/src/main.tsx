import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@scalengi/modeling-react/style.css";
import "./style.css";
import { Demo } from "./demo";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
