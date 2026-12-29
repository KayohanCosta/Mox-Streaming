import Navbar from './Navbar';
import { SkeletonBlock, SkeletonCopy } from "./CatalogSkeleton";
export default function PageSkeleton() {
  return <div className="min-h-screen bg-background title-detail-loading" aria-busy="true">
    <Navbar /><main className="details-loading-shell"><SkeletonBlock className="loading-poster" /><SkeletonCopy /></main>
    <span role="status" className="sr-only">Carregando informações do título</span>
  </div>;
}
