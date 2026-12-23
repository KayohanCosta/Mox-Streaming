import { useRef, useState, type ImgHTMLAttributes } from "react";
import useNearViewport from "@/hooks/useNearViewport";

/** Image failure keeps the original aspect ratio and provides a neutral fallback. */
export default function CatalogImage({ src, loading = "lazy", decoding = "async", onError, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const ref = useRef<HTMLImageElement>(null);
  // Native lazy loading can fetch several screens in advance on a TV.
  const defer = loading === "lazy" && document.documentElement.classList.contains("tv-mode")
    && typeof IntersectionObserver === "function";
  const near = useNearViewport(ref, defer, 260, true);
  const url = failedSrc === src ? "/placeholder.svg" : src;
  return <img {...props} ref={ref} src={defer && !near ? undefined : url} loading={loading} decoding={decoding}
    onError={event => { if (failedSrc !== src) setFailedSrc(src); onError?.(event); }} />;
}
