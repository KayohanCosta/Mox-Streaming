import CatalogImage from "./CatalogImage";
import { activeProfileId, getProfiles } from "@/lib/profiles";
import { ProfileAvatar } from "./ProfileGate";
import TvTextInput from "./TvTextInput";
import NavigationDrawer, { type NavigationItem } from "./NavigationDrawer";
import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Search, Home, Film, Tv, Sparkles, Menu, X, Star, Bookmark, Clapperboard, Heart, BookOpen, Library } from "lucide-react";
import { isKidsProfile } from "@/lib/profiles";
import { useKidsCollections } from "@/hooks/useKidsCollections";
import { searchMulti, MediaItem, getTitle, getYear, getRating, posterUrl } from "@/lib/tmdb";

const allNavItems: NavigationItem[] = [
  { label: "Início", path: "/", icon: Home },
  { label: "Filmes", path: "/category/movies", icon: Film },
  { label: "Séries", path: "/category/series", icon: Clapperboard },
  { label: "Animes", path: "/category/anime", icon: Sparkles },
  { label: "Doramas", path: "/category/doramas", icon: Heart },
  { label: "Novelas", path: "/category/novelas", icon: BookOpen },
  { label: "TV", path: "/tv", icon: Tv },
  {label:"Acervo",path:"/acervo",icon:Library},
  { label: "Minha lista", path: "/my-list", icon: Bookmark },
];

export default function Navbar() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading,setSearchLoading]=useState(false);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<MediaItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const menuButton = useRef<HTMLButtonElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const drawerOpen = location.state?.moxNavDrawer === true;
  const activePath = location.pathname.startsWith("/details/movie/") ? "/category/movies"
    : location.pathname.startsWith("/details/tv/") ? "/category/series" : location.pathname;
  const closeSearch = useCallback(() => {
    setSearchOpen(false); setQuery(""); setSuggestions([]); setShowSuggestions(false);
  }, []);
  const closeDrawer = useCallback(() => navigate(-1), [navigate]);
  const openDrawer = () => {
    closeSearch();
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash },
      { state: { ...location.state, moxNavDrawer: true } });
  };

  useEffect(() => { closeSearch(); }, [location.pathname, closeSearch]);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const containerRef = useRef<HTMLDivElement>(null);

  // Close the inline search when leaving its controls.
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if ((e.target as Element)?.closest?.(".tv-keyboard-dialog")) return;
      const path = e.composedPath ? e.composedPath() : [];
      if (containerRef.current && !path.includes(containerRef.current) && !path.includes(searchButton.current!) && !containerRef.current.contains(e.target as Node) && !searchButton.current?.contains(e.target as Node)) {
        closeSearch();
      }
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [closeSearch]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closeSearch(); searchButton.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [searchOpen, closeSearch]);

  // Debounced search
  useEffect(() => {
    let active=true;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    debounceRef.current = setTimeout(() => {
      searchMulti(query)
        .then((data) => {
          if(!active)return;
          const filtered = data.results
            .filter((r) => r.poster_path && (r.media_type === "movie" || r.media_type === "tv"))
            .slice(0, 6);
          setSuggestions(filtered);
          setShowSuggestions(filtered.length > 0);
        })
        .catch(()=>{if(active)setSuggestions([]);})
        .finally(()=>{if(active)setSearchLoading(false);});
    }, 220);
    return () => { active=false;if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
      setSearchOpen(false);
      setQuery("");
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleSuggestionClick = (item: MediaItem) => {
    navigate(`/details/${item.media_type}/${item.id}`);
    setSearchOpen(false);
    setQuery("");
    setSuggestions([]);
    setShowSuggestions(false);
  };

  const profile = getProfiles().find(p => p.id === activeProfileId());
  const kidsCollections = useKidsCollections();
  const kidsPaths = ["/", "/category/movies", "/category/series", ...(kidsCollections.anime ? ["/category/anime"] : []), ...(kidsCollections.doramas ? ["/category/doramas"] : []), "/my-list"];
  const navItems = isKidsProfile() ? allNavItems.filter(item => kidsPaths.includes(item.path)) : allNavItems;
  return (
    <>
      <header className={`mox-navbar fixed top-0 left-0 right-0 z-50 is-solid${searchOpen ? " is-searching" : ""}`}>
        <div className="nav-inner mox-header-inner">
          <Link to="/" aria-label="MOX, início" className="mox-header-brand">
            <span className="brand-wordmark" aria-hidden="true">mox<span>•</span></span>
          </Link>
          <nav className="mox-header-links" aria-label="Navegação principal">
            {navItems.map(item => <Link key={item.path} to={item.path}
              className={`nav-item${activePath === item.path ? " nav-active" : ""}`}
              aria-current={location.pathname === item.path ? "page" : activePath === item.path ? "location" : undefined}>
              {item.label}
            </Link>)}
          </nav>
          <div className="mox-header-actions">
            {searchOpen && (
              <div ref={containerRef} id="mox-header-search" className="mox-header-search">
                <form onSubmit={handleSearch} role="search" className="premium-search-field">
                  <button aria-label="Buscar" type="submit" className="search-submit"><Search size={19} aria-hidden="true" /></button>
                  <TvTextInput nativeKeyboard autoFocus value={query} onValueChange={setQuery}
                    onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                    aria-label="Buscar títulos" aria-busy={searchLoading} placeholder="Buscar títulos"
                    className="flex-1 min-w-0 bg-transparent text-foreground focus:outline-none placeholder:text-foreground/55" />
                </form>
                {(showSuggestions || searchLoading || query.trim().length >= 2) && (
                  <div className="search-results-panel">
                    <div className="search-results-heading"><span>{searchLoading ? "Buscando títulos…" : "Resultados"}</span></div>
                    {!searchLoading && !suggestions.length && <p className="search-empty">Nenhum título encontrado. Tente outro nome.</p>}
                    {suggestions.map(item => (
                      <button key={`${item.media_type}-${item.id}`} type="button" onClick={() => handleSuggestionClick(item)}
                        className="flex items-center gap-3 w-full px-3 py-2.5 hover:bg-secondary/80 transition-colors text-left">
                        <CatalogImage width={92} height={138} src={posterUrl(item.poster_path, "w92")} alt="" className="w-10 h-14 rounded object-cover flex-shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">{getTitle(item)}</p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>{item.media_type === "movie" ? "Filme" : "Série"}</span><span>{getYear(item)}</span>
                            <span className="flex items-center gap-0.5 text-rating"><Star className="w-3 h-3 fill-current" />{getRating(item)}%</span>
                          </div>
                        </div>
                      </button>
                    ))}
                    <button type="button" onClick={handleSearch}
                      className="w-full px-3 py-3 text-sm text-primary hover:bg-secondary/80 transition-colors text-center border-t border-border">
                      Ver todos os resultados para "{query}"
                    </button>
                  </div>
                )}
              </div>
            )}
            <button ref={searchButton} type="button" onClick={() => { if (searchOpen) { closeSearch(); searchButton.current?.focus(); } else setSearchOpen(true); }}
              data-tv-back={searchOpen ? "" : undefined} aria-label={searchOpen ? "Fechar busca" : "Abrir busca"} aria-expanded={searchOpen} aria-controls="mox-header-search"
              className={`nav-icon${location.pathname === "/search" || searchOpen ? " is-active" : ""}`}>
              {searchOpen ? <X size={23} /> : <Search size={22} />}
            </button>
            {profile && <Link to="/profiles" className="nav-profile" aria-label={`Trocar perfil: ${profile.name}`}><ProfileAvatar profile={profile} small /></Link>}
            <button ref={menuButton} type="button" onClick={openDrawer} aria-label="Abrir menu" aria-expanded={drawerOpen}
              aria-controls="mox-navigation-drawer" aria-haspopup="dialog" className="nav-icon mox-header-menu"><Menu size={24} /></button>
          </div>
        </div>
      </header>
      <NavigationDrawer open={drawerOpen} onClose={closeDrawer} items={navItems} pathname={location.pathname} activePath={activePath} trigger={menuButton} />
    </>
  );
}
