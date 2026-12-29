import { useParams } from 'react-router-dom';
import Navbar from '@/components/Navbar';
import SiteFooter from '@/components/SiteFooter';
import StreamingCategoryPage from './StreamingCategoryPage';
import StreamingPlatformPage from './StreamingPlatformPage';
import { streamingPlatform } from '@/lib/streaming-platforms';

export default function CategoryPage() {
  const { category } = useParams<{category:string}>();
  const platform = streamingPlatform(category);
  if (platform) return <StreamingPlatformPage key={platform.slug} platform={platform}/>;
  if(category==='movies'||category==='series')return <StreamingCategoryPage key={category} type={category==='movies'?'movie':'tv'}/>;
  if(category==='anime'||category==='doramas'||category==='novelas')return <StreamingCategoryPage key={category} type="tv" collection={category}/>;
  return <div className="min-h-screen bg-background"><Navbar/><main className="browse-page"><div className="library-empty"><h1>Categoria não encontrada</h1></div></main><SiteFooter/></div>;
}
