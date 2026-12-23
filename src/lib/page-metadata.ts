export const SITE_ORIGIN = 'https://mox-streaming.vercel.app';
const DESCRIPTION = 'Explore filmes, séries, animes, doramas e novelas na MOX.';
const IMAGE = `${SITE_ORIGIN}/mox-share.png`;

export function setPageMetadata(title: string, path: string, description = DESCRIPTION, image = IMAGE) {
  const name = title === 'Início' ? 'MOX - Seu universo de histórias' : `${title} | MOX`;
  const cleanDescription = (description || DESCRIPTION).replace(/\s+/g, ' ').trim().slice(0, 220);
  const url = `${SITE_ORIGIN}${path.startsWith('/') ? path.split(/[?#]/)[0] : '/'}`;
  document.title = name;
  const meta = (key: string, value: string, property = false) => {
    const attr = property ? 'property' : 'name';
    let element = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
    if (!element) { element = document.createElement('meta'); element.setAttribute(attr, key); document.head.appendChild(element); }
    element.content = value;
  };
  meta('description', cleanDescription);
  meta('og:title', name, true); meta('og:description', cleanDescription, true); meta('og:image', image, true); meta('og:url', url, true);
  if (image === IMAGE) { meta('og:image:width', '1200', true); meta('og:image:height', '630', true); }
  else { document.head.querySelector('meta[property="og:image:width"]')?.remove(); document.head.querySelector('meta[property="og:image:height"]')?.remove(); }
  meta('twitter:title', name); meta('twitter:description', cleanDescription); meta('twitter:image', image);
  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
  canonical.href = url;
}
