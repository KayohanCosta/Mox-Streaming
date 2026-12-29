import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import TitleInfoDialog from "./TitleInfoDialog";
import DetailSectionNav from "./DetailSectionNav";
import type { MediaDetails } from "@/lib/tmdb";

afterEach(cleanup);

it("opens the details and cast only on demand, then restores focus", async () => {
  const details: MediaDetails = {
    id: 7, title: "Filme de teste", original_title: "Test film", overview: "Sinopse de teste.",
    poster_path: null, backdrop_path: null, vote_average: 8, popularity: 1, genres: [],
    credits: { cast: [{ id: 1, name: "Pessoa de teste", character: "Personagem (voice)", profile_path: null }], crew: [] },
  };
  render(<DetailSectionNav sections={[{id:"facts",label:"Detalhes",action:<TitleInfoDialog details={details} certification="12" synopsis={{ text: details.overview, language: "pt-BR" }} />},{id:"similar",label:"Relacionados"}]}/>);
  const trigger = screen.getByRole("button", { name: "Detalhes" });
  expect(within(screen.getByRole("navigation")).getByRole("button", { name: "Detalhes" })).toBe(trigger);
  expect(screen.queryByText("Pessoa de teste")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", {name:"Onde assistir"})).not.toBeInTheDocument();
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "Filme de teste" });
  expect(within(dialog).getByText("Pessoa de teste")).toBeInTheDocument();
  expect(within(dialog).getByRole("heading", {name:"Onde assistir"})).toBeInTheDocument();
  expect(within(dialog).getByRole("link", {name:/JustWatch/})).toBeInTheDocument();
  expect(within(dialog).getByText("Personagem (voz)")).toBeInTheDocument();
  expect(within(dialog).getByText("12 anos")).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Fechar detalhes" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await waitFor(() => expect(trigger).toHaveFocus());
});
