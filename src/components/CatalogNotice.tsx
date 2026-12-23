import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

export default function CatalogNotice({ children, onRetry, className = "" }: { children: ReactNode; onRetry: () => void; className?: string }) {
  return <div role="alert" className={`catalog-notice ${className}`}>
    <span>{children}</span>
    <button type="button" onClick={onRetry}><RefreshCw size={16} aria-hidden="true" /> Tentar novamente</button>
  </div>;
}
