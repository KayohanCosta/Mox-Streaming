import { useState, type ImgHTMLAttributes } from "react";

/** Image failure keeps the original aspect ratio and provides a neutral fallback. */
export default function CatalogImage({ src, loading = "lazy", decoding = "async", onError, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [failedSrc, setFailedSrc] = useState<string>();
  return <img {...props} src={failedSrc === src ? "/placeholder.svg" : src} loading={loading} decoding={decoding}
    onError={event => { if (failedSrc !== src) setFailedSrc(src); onError?.(event); }} />;
}
