import BrandLogo from './BrandLogo';
import { Link } from "react-router-dom";
import PwaControls from "./PwaControls";

const explore = [
  {to:"/category/movies", label:"Filmes"}, {to:"/category/series", label:"Séries"},
  {to:"/category/anime", label:"Animes"}, {to:"/category/doramas", label:"Doramas"},
  {to:"/category/novelas", label:"Novelas"}, {to:"/tv", label:"TV"},
  {to:"/acervo", label:"Acervo"}, {to:"/my-list", label:"Minha lista"},
];
const institutional = [
  {to:"/termos", label:"Termos de uso"}, {to:"/privacidade", label:"Política de privacidade"}, {to:"/contato", label:"Contato"},
];

export default function SiteFooter() {
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-brand">
        <Link to="/" className="brand-wordmark" aria-label="MOX, início"><BrandLogo decorative /></Link>
        <p>Histórias que ficam com você.</p>
        <PwaControls />
      </div>
      <nav className="footer-column" aria-label="Explorar MOX">
        <h2>Explore</h2>
        <div className="footer-links footer-explore-links">{explore.map(link => <Link key={link.to} to={link.to}>{link.label}</Link>)}</div>
      </nav>
      <nav className="footer-column" aria-label="Informações institucionais">
        <h2>Informações</h2>
        <div className="footer-links footer-institutional-links">{institutional.map(link => <Link key={link.to} to={link.to}>{link.label}</Link>)}</div>
      </nav>
    </div>
    <section className="footer-credits" aria-label="Créditos">
      <h2>Créditos</h2><a href="https://www.themoviedb.org/" aria-label="The Movie Database"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="84" height="24" loading="lazy" decoding="async" /></a>
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <p>Disponibilidade: <a className="footer-provider-credit" href="https://www.justwatch.com/br">JustWatch</a></p>
    </section>
  </footer>;
}
