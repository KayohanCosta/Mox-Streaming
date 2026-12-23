import { useRef, useState } from "react";
import CatalogImage from "./CatalogImage";
import { ChevronLeft, ChevronRight, UserRound } from "lucide-react";
import { posterUrl, type CastMember, type MediaDetails } from "@/lib/tmdb";
import { pageHomeShelf, revealHomeShelfCard } from "@/lib/home-shelf";

type Credit = { name: string; profile_path: string | null };

function Portrait({ person }: { person: Credit }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="credit-portrait" aria-hidden="true">
      {person.profile_path && !failed ? (
        <CatalogImage src={posterUrl(person.profile_path, "w185")} alt="" loading="lazy" width={185} height={278}
          decoding="async" onError={() => setFailed(true)} />
      ) : <UserRound size={38} strokeWidth={1.4}/>}
    </span>
  );
}

type Props = { directors: MediaDetails["credits"]["crew"]; cast: CastMember[] };

export default function TitleCredits({ directors, cast }: Props) {
  const track = useRef<HTMLUListElement>(null);
  const people = [
    ...directors.map((person, index) => ({ key: `director-${index}`, person, role: "Direção" })),
    ...cast.map((actor, index) => ({ key: `cast-${actor.id}-${index}`, person: actor, role: actor.character?.replace(/\(voice\)/gi, "(voz)") })),
  ];
  if (!people.length) return null;
  return (
    <section id="detail-credits" className="title-credits detail-panel" aria-labelledby="credits-heading">
      <header className="detail-panel-heading">
        <h2 id="credits-heading" tabIndex={-1} data-section-heading>Elenco e equipe</h2>
        <div className="row-arrows"><button type="button" aria-label="Elenco anterior" onClick={() => pageHomeShelf(track.current, -1)}><ChevronLeft size={18}/></button>
          <button type="button" aria-label="Próximos integrantes do elenco" onClick={() => pageHomeShelf(track.current, 1)}><ChevronRight size={18}/></button></div>
      </header>
      <ul ref={track} className="credit-track scrollbar-hide" data-home-shelf onFocusCapture={event => revealHomeShelfCard(event.target)}>
        {people.map(({ key, person, role }) => <li key={key} className="credit-person" tabIndex={0}>
          <Portrait person={person}/><strong title={person.name}>{person.name}</strong>
          {role && <span className="credit-character" title={role}>{role}</span>}
        </li>)}
      </ul>
    </section>
  );
}
