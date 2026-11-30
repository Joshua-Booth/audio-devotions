import { createRoot } from "react-dom/client";

import { App } from "./app";
import { initializeTheme } from "./theme";

import "./global.css";

initializeTheme();

createRoot(document.getElementById("root")!).render(<App />);
