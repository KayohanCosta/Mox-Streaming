import BrandLogo from './BrandLogo';
import { activeProfileId, getProfiles, isKidsProfile } from "@/lib/profiles";
import { ProfileAvatar } from "./ProfileGate";
import NavigationDrawer, { type NavigationItem } from "./NavigationDrawer";
import { useRef, useCallback } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Search, Menu, Bookmark } from "lucide-react";
import { useKidsCollections } from "@/hooks/useKidsCollections";
import { genresFor } from "@/lib/catalog-browser";
import { STREAMING_PLATFORMS, platformPath, platformLogo } from "@/lib/streaming-platforms";
import './StreamingPlatformNav.css';

const allNavItems: NavigationItem[] = [
  { label: "Início", path: "/" },
  { label: "Filmes", path: "/category/movies" },
  { label: "Séries", path: "/category/series" },
  { label: "Animes", path: "/category/anime" },
  { label: "Doramas", path: "/category/doramas" },
  { label: "Novelas", path: "/category/novelas" },
  { label: "TV", path: "/tv" },
  { label: "Acervo", path: "/acervo" },
  { label: "Minha lista", path: "/my-list" },
];
const genreOrder = ["drama","action","comedy","scifi","fantasy","crime","horror","adventure","animation","documentary","family","romance","mystery","kids"];

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerOpen = location.state?.moxNavDrawer === true;
  const currentUrl = location.pathname + location.search;
  const genre = new URLSearchParams(location.search).get("genre");
  const activePath = location.pathname.startsWith("/details/movie/") ? "/category/movies"
    : location.pathname.startsWith("/details/tv/") ? "/category/series"
    : location.pathname === "/search" && genre ? "/search?genre=" + encodeURIComponent(genre) : location.pathname;
  const closeDrawer = useCallback(() => navigate(-1), [navigate]);
  const openDrawer = () => navigate({ pathname: location.pathname, search: location.search, hash: location.hash },
    { state: { ...location.state, moxNavDrawer: true } });
  const profile = getProfiles().find(p => p.id === activeProfileId());
  const kidsCollections = useKidsCollections();
  const kids = isKidsProfile();
  const kidsPaths = ["/", "/category/movies", "/category/series", ...(kidsCollections.anime ? ["/category/anime"] : []),
    ...(kidsCollections.doramas ? ["/category/doramas"] : []), "/my-list"];
  const navItems = kids ? allNavItems.filter(item => kidsPaths.includes(item.path)) : allNavItems;
  const genres = genresFor("all");
  const genreItems: NavigationItem[] = genreOrder.flatMap(key => {
    const item = genres.find(g => g.key === key);
    return item ? [{label:item.label,path:"/search?genre="+item.key}] : [];
  });
  const platformItems: NavigationItem[] = kids ? [] : STREAMING_PLATFORMS.map(platform => ({
    label: platform.label, path: platformPath(platform), logo: platformLogo(platform),
  }));
  const currentSection = [...navItems, ...platformItems].find(item => item.path === activePath)?.label;
  return <>
    <header className="mox-navbar mox-compact-navbar fixed top-0 left-0 right-0 z-50 is-solid">
      <div className="nav-inner mox-header-inner">
        <div className="mox-header-start">
          <button ref={menuButton} type="button" onClick={openDrawer} aria-label="Abrir menu" aria-expanded={drawerOpen}
            aria-controls="mox-navigation-drawer" aria-haspopup="dialog" className="nav-icon mox-header-menu"><Menu size={25} aria-hidden="true"/></button>
          <Link to="/" aria-label="MOX, início" className="mox-header-brand"><span className="brand-wordmark" aria-hidden="true"><BrandLogo decorative /></span></Link>
          {currentSection && currentSection !== "Início" && <span className="mox-header-section">{currentSection}</span>}
        </div>
        <nav className="mox-header-actions" aria-label="Atalhos de navegação">
          <button type="button" onClick={() => { if(location.pathname==="/search")document.querySelector<HTMLElement>(".search-page-field input")?.focus();else navigate("/search"); }} aria-label="Abrir busca" aria-current={location.pathname === "/search" ? "page" : undefined}
            className={`nav-icon${location.pathname === "/search" ? " is-active" : ""}`}><Search size={24} aria-hidden="true"/></button>
          <Link to="/my-list" className={`nav-icon${location.pathname === "/my-list" ? " is-active" : ""}`} aria-label="Minha lista" aria-current={location.pathname === "/my-list" ? "page" : undefined}><Bookmark size={23} aria-hidden="true"/></Link>
          {profile && <Link to="/profiles" className="nav-profile" aria-label={`Trocar perfil: ${profile.name}`}><ProfileAvatar profile={profile} small/></Link>}
        </nav>
      </div>
    </header>
    <NavigationDrawer open={drawerOpen} onClose={closeDrawer} items={navItems} platformItems={platformItems} genreItems={genreItems}
      pathname={currentUrl} activePath={activePath} trigger={menuButton}/>
  </>;
}
