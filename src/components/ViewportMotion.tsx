import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const sections = ".premium-home .catalog-section,.premium-home .collection-tiles,.premium-home .category-discovery,.title-detail-page .detail-content > section,.browse-page .library-heading,.browse-page .catalog-library-header,.catalog-results,.acervo-shelf";

/** Reveal content once when it enters the viewport. Content is never hidden while waiting. */
export default function ViewportMotion() {
  const { pathname } = useLocation();
  useEffect(() => {
    const root = document.getElementById("root");
    if (!root || typeof IntersectionObserver !== "function" || typeof MutationObserver !== "function" || document.documentElement.classList.contains("tv-mode") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new WeakSet<Element>();
    const viewport = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("mox-motion-reveal");
        viewport.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -35px 0px", threshold: 0 });
    const observe = (node: Element) => {
      const register = (element: Element) => {
        if (seen.has(element) || element.classList.contains("mox-motion-reveal")) return;
        seen.add(element);
        viewport.observe(element);
      };
      if (node.matches(sections)) register(node);
      node.querySelectorAll(sections).forEach(register);
    };
    observe(root);
    // Lazy routes and newly available shelves can mount after the initial render.
    const changes = new MutationObserver(records => {
      for (const record of records) for (const node of Array.from(record.addedNodes)) if (node instanceof Element) observe(node);
    });
    changes.observe(root, { childList: true, subtree: true });
    return () => { changes.disconnect(); viewport.disconnect(); };
  }, [pathname]);
  return null;
}
