import { describe,expect,it } from "vitest";
import { parseSubtitle,subtitleMediaId,subtitleLanguage } from "./subtitles";
describe("subtitles",()=>{
 it("supports SRT and WebVTT including hours and multiline text",()=>{
   expect(parseSubtitle("1\n00:00:04,200 --> 00:00:06,000\n<b>Olá</b>\nmundo\n\n2\n00:00:08.500 --> 00:00:09.000\nTexto")).toEqual([{start:4.2,end:6,text:"Olá\nmundo"},{start:8.5,end:9,text:"Texto"}]);
   expect(parseSubtitle("WEBVTT\n\n00:01.000 --> 00:02.000 align:center\nOi")).toEqual([{start:1,end:2,text:"Oi"}]);
 });
 it("uses actual IMDb episode identifiers and distinguishes Portuguese variants",()=>{
   expect(subtitleMediaId("tt1234567",2,3)).toBe("tt1234567:2:3");
   expect(subtitleMediaId("tmdb:4")).toBeUndefined();
   expect(subtitleLanguage("pob")).toBe("Português (Brasil)");
   expect(subtitleLanguage("por")).toBe("Português (Portugal)");
 });
});
