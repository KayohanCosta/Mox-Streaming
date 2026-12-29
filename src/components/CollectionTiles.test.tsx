import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import CollectionTiles from "./CollectionTiles";

afterEach(cleanup);

it("reuses the existing category artwork and preserves all four destinations, including empty collections", async () => {
  const movie = { id: 1, title: "Filme real", backdrop_path: "/cinema.jpg", poster_path: null, overview: "", vote_average: 7, popularity: 1 };
  const { container } = render(<MemoryRouter><CollectionTiles sources={{ movies: [movie], series: [], anime: [], doramas: [] }} /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "Cinema" })).toHaveAttribute("href", "/category/movies");
  expect(screen.getByRole("link", { name: "Séries" })).toHaveAttribute("href", "/category/series");
  expect(screen.getByRole("link", { name: "Animes" })).toHaveAttribute("href", "/category/anime");
  expect(screen.getByRole("link", { name: "Doramas" })).toHaveAttribute("href", "/category/doramas");
  expect(container.querySelectorAll(".collection-art")).toHaveLength(1);
  await waitFor(() => expect(container.querySelector(".collection-art")).toHaveAttribute("src", "https://image.tmdb.org/t/p/w780/cinema.jpg"));
});
