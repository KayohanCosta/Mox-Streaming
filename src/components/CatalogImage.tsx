import { useRef, useState, type ImgHTMLAttributes } from "react";
import useNearViewport from "@/hooks/useNearViewport";

type Props = ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean };

/** Defer both axes of a shelf, not just vertical browser-native lazy loading. */
export default function CatalogImage({ src, srcSet, sizes, priority = false, loading = "lazy", decoding = "async", onError, ...props }: Props) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const ref = useRef<HTMLImageElement>(null);
  const defer = loading === "lazy" && !priority;
  const near = useNearViewport(ref, defer, 200, true);
  const requested = !defer || near;
  const failed = failedSrc !== undefined && failedSrc === src;
  const url = failed ? "/placeholder.svg" : src;
  return <img {...props} ref={ref}
    sizes={sizes}
    srcSet={requested && !failed ? srcSet : undefined}
    src={requested ? url : undefined}
    loading={requested ? "eager" : "lazy"} decoding={decoding}
    {...(priority ? { fetchpriority: "high" } : {})}
    onError={event => { if (!failed && src) setFailedSrc(src); onError?.(event); }} />;
}
