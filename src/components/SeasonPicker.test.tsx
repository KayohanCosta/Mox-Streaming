import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import SeasonPicker from "./SeasonPicker";

afterEach(cleanup);

it("keeps 38 seasons compact, selects a season and restores focus", async () => {
  const onChange = vi.fn();
  const seasons = Array.from({ length: 38 }, (_, i) => ({ id: i + 1, season_number: i + 1, name: `Temporada ${i + 1}`, episode_count: 13, poster_path: null }));
  function Example() {
    const [selected, setSelected] = useState(1);
    return <SeasonPicker seasons={seasons} selected={selected} onChange={value => { setSelected(value); onChange(value); }} />;
  }
  render(<Example />);
  const trigger = screen.getByRole("combobox", { name: "Selecionar temporada: Temporada 1" });
  expect(screen.queryByRole("option", { name: "Temporada 38" })).not.toBeInTheDocument();
  fireEvent.keyDown(trigger, { key: "Enter" });
  expect(await screen.findByRole("listbox")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Temporada 1" })).toHaveAttribute("data-state", "checked");
  fireEvent.keyDown(screen.getByRole("option", { name: "Temporada 38" }), { key: "Enter" });
  expect(onChange).toHaveBeenCalledWith(38);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(trigger).toHaveAccessibleName("Selecionar temporada: Temporada 38");
  await waitFor(() => expect(trigger).toHaveFocus());
  fireEvent.keyDown(trigger, { key: "Enter" });
  await waitFor(() => expect(screen.getByRole("option", { name: "Temporada 38" })).toHaveFocus());
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
});
