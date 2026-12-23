import { useEffect, useState } from "react";
import { focusWithoutScroll } from "@/lib/tv-navigation";

export type DetailSection = { id: string; label: string };

export default function DetailSectionNav({ sections }: { sections: DetailSection[] }) {
  const [active, setActive] = useState(sections[0]?.id);
  const ids = sections.map(section => section.id).join(",");
  useEffect(() => {
    const keys = ids.split(",");
    const update = () => {
      const threshold = Math.max(150, window.innerHeight * .25);
      let current = keys[0];
      for (const key of keys) {
        const element = document.getElementById(`detail-${key}`);
        if (element && element.getBoundingClientRect().top <= threshold) current = key;
      }
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) current = keys[keys.length - 1];
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [ids]);

  return <nav className={`detail-tabs detail-section-nav ${sections.length >= 3 ? "is-tabbed" : "is-anchors"}`} aria-label="Informações do título">
    {sections.map(({ id, label }) => <a key={id} href={`#detail-${id}`} aria-current={active === id ? "location" : undefined}
      onClick={event => {
        event.preventDefault();
        const section = document.getElementById(`detail-${id}`);
        const heading = section?.querySelector<HTMLElement>("[data-section-heading]") || section;
        setActive(id);
        if (heading) focusWithoutScroll(heading);
        section?.scrollIntoView({ block: "start", behavior: "auto" });
      }}>{label}</a>)}
  </nav>;
}
