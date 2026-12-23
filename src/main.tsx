import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./ux-polish.css";
import { startPwa } from "./lib/pwa";
import { startIntro } from "./lib/start-intro";
import "./opening.css";

const root = document.getElementById("root")!;
startIntro(root);
startPwa();
createRoot(root).render(<App />);
