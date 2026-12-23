import { useEffect, useRef, useState } from "react";

export default function DetailSynopsis({ text, language = "pt-BR" }: { text: string; language?: string }) {
  const summary = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    if (expanded) return;
    const measure = () => {
      const element = summary.current;
      if (element) setTruncated(element.scrollHeight > element.clientHeight + 1);
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    if (summary.current) observer?.observe(summary.current);
    return () => { window.removeEventListener("resize", measure); observer?.disconnect(); };
  }, [text, expanded]);

  return <div className="detail-synopsis">
    {!language.startsWith("pt") && <span className="synopsis-language">{language.startsWith("en") ? "Sinopse em inglês" : "Sinopse em outro idioma"}</span>}
    <p lang={language === "und" ? undefined : language} ref={summary} id="detail-hero-synopsis" className={`detail-hero-summary ${expanded ? "is-expanded" : ""}`}>{text}</p>
    {(truncated || expanded) && <button type="button" className="detail-synopsis-toggle" aria-controls="detail-hero-synopsis"
      aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? "Ler menos" : "Ler sinopse completa"}</button>}
  </div>;
}
