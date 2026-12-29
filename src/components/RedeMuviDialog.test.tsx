import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import RedeMuviDialog from "./RedeMuviDialog";
import { isLocalOrigin } from "@/lib/redemuvi";
import type { MediaItem } from "@/lib/tmdb";

vi.mock("@/lib/redemuvi", async original => ({
  ...await original<typeof import("@/lib/redemuvi")>(), isLocalOrigin: vi.fn(() => false),
}));
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable:true, value:function(this:HTMLDialogElement){this.setAttribute("open", "");} });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable:true, value:function(this:HTMLDialogElement){this.removeAttribute("open");} });
  vi.mocked(isLocalOrigin).mockReturnValue(false);
});
afterEach(cleanup);

it("on a public origin opens the selected episode in the official iframe with interactive controls and blocked popup windows", () => {
  const item:MediaItem = {id:25,media_type:"tv",name:"Droids",poster_path:null,backdrop_path:null,overview:"",vote_average:0,popularity:0};
  const onClose=vi.fn();
  render(<RedeMuviDialog item={item} selection={{season:1,episode:2}} fullscreen onClose={onClose}/>);
  const frame=screen.getByTitle("RedeMuvi — Droids");
  expect(frame).toHaveAttribute("src","https://embed.redemuvi.lat/series/25/1/2?color=B784FA");
  expect(frame).toHaveAttribute("referrerpolicy","strict-origin-when-cross-origin");
  const sandbox=frame.getAttribute("sandbox")?.split(" ") ?? [];
  expect(sandbox).not.toContain("allow-popups");
  expect(sandbox).not.toContain("allow-popups-to-escape-sandbox");
  expect(sandbox).toEqual(expect.arrayContaining(["allow-scripts","allow-same-origin","allow-forms","allow-presentation"]));
  expect(frame).toHaveAttribute("allowfullscreen");
  expect(frame.getAttribute("allow")).toContain("autoplay");
  expect(screen.getByText("Player externo com anúncios")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Tentar outro servidor"}));
  expect(screen.getByTitle("RedeMuvi — Droids")).toHaveAttribute("src","https://embed.redemuviapi.lat/series/25/1/2?color=B784FA");
  fireEvent.click(screen.getByRole("button",{name:"Voltar"}));
  expect(onClose).toHaveBeenCalledOnce();
});
