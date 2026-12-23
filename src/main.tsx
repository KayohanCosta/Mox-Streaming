import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./ux-polish.css";
import { startPwa } from "./lib/pwa";
import { startIntro } from "./lib/start-intro";
import "./opening.css";
import { isTVMode } from "./lib/tv-navigation";

const root = document.getElementById("root")!;
const tv = isTVMode();
document.documentElement.classList.toggle("tv-mode", tv);
// The TV uses system fonts. Don't block the first paint on the font CDN.
if (!tv) {
  const fonts = document.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap";
  document.head.appendChild(fonts);
}
startIntro(root);
startPwa();
createRoot(root).render(<App />);
