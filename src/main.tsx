import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./ux-polish.css";
import "./hero-refinement.css";
import { startPwa } from "./lib/pwa";

startPwa();
createRoot(document.getElementById("root")!).render(<App />);
