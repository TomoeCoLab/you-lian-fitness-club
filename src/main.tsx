import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./training-improvements.css";
import "./navigation.css";
import "./training-session.css";
import "./programs.css";
import "./equipment.css";
import { PwaStatus } from "./components/PwaStatus";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <PwaStatus />
  </StrictMode>,
);
