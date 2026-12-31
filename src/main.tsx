import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/foundation.css";
import "./styles/shell.css";
import "./styles/journal.css";
import "./styles/cover.css";
import "./styles/guide.css";
import "./styles/training.css";
import "./styles/sheets.css";
import "./styles/record.css";
import "./styles/programs.css";
import "./styles/equipment.css";
import "./styles/motion.css";
import { PwaStatus } from "./components/PwaStatus";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PwaStatus />
    <App />
  </StrictMode>,
);
