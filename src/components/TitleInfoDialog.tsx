import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { getTitle, type MediaDetails } from "@/lib/tmdb";
import TitleCredits from "./TitleCredits";
import WhereToWatch from "./WhereToWatch";
import TitleFacts, { titleFacts } from "./TitleFacts";
import "./TitleInfoDialog.css";

type Props = {
  details: MediaDetails;
  certification: string | null;
  inCinema?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  synopsis?: { text: string; language: string } | null;
};

/** Complementary metadata is mounted only while the dialog is open. */
export default function TitleInfoDialog({ details, certification, synopsis, inCinema = false, open, onOpenChange, onCloseAutoFocus }: Props) {
  const directors = (details.credits?.crew ?? []).filter(person => person.job === "Director");
  const cast = details.credits?.cast ?? [];
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Trigger asChild>
      <button type="button" className="title-info-trigger">Detalhes</button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="title-info-overlay" />
      <Dialog.Content className="title-detail-page title-info-dialog" aria-modal="true" aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
        <header className="title-info-heading">
          <div><span className="title-info-kicker">Detalhes do título</span><Dialog.Title>{getTitle(details)}</Dialog.Title></div>
          <Dialog.Close className="title-info-close" aria-label="Fechar detalhes" data-dialog-close data-tv-initial-focus><X size={23} aria-hidden="true"/></Dialog.Close>
        </header>
        <div className="title-info-body">
          <WhereToWatch details={details} inCinema={inCinema} />
          {synopsis?.text && <section className="title-info-synopsis" aria-labelledby="info-synopsis-heading">
            <h2 id="info-synopsis-heading">Sinopse</h2><p lang={synopsis.language === "und" ? undefined : synopsis.language}>{synopsis.text}</p>
          </section>}
          {directors.length || cast.length ? <TitleCredits directors={directors} cast={cast}/> : <section className="title-info-synopsis"><h2>Elenco e equipe</h2><p>Informações de elenco ainda não disponíveis.</p></section>}
          <TitleFacts facts={titleFacts(details, certification)} />
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
