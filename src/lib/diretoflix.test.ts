import { describe,expect,it } from "vitest";
import { selectAddonSources, selectAddonStream, readBlockedSources } from "./diretoflix";
const url="https://example.test/video.m3u8";
describe("DiretoFlix quality and audio policy",()=>{
 it("prioritizes Full HD, then lower resolutions, then sources with unreported resolution",()=>{
   const sources=selectAddonSources([{url:"https://example.test/unknown",name:"VIP Player · Dublado (HLS) PT-BR"},{url:"https://example.test/460.mp4",name:"460p Dublado PT-BR"},{url,name:"1080p Dublado PT-BR"},{url:"https://example.test/en.mp4",quality:"1080p",audioLanguage:"en"},{url:"https://example.test/720.mp4",name:"720p Dublado PT-BR"},{url:"https://example.test/480.mp4",name:"480p Dublado PT-BR"},{url:"https://example.test/foreign.mp4",quality:"1080p",language:"pt-PT"},{url:"https://example.test/headers.m3u8",name:"1080p Dublado PT-BR",behaviorHints:{proxyHeaders:{request:{Referer:"x"}}}},{externalUrl:url,name:"1080p Dublado PT-BR"}]);
   expect(sources.filter(s=>s.language==="pt").map(s=>s.quality)).toEqual([1080,720,480,460,null]);
   expect(selectAddonStream(sources,"pt")).toMatchObject({url,format:"hls",fallbacks:[{quality:720},{quality:480},{quality:460},{quality:null}]});
   expect(selectAddonStream(sources,"en")).toMatchObject({url:"https://example.test/en.mp4",fallbacks:[]});
   expect(()=>selectAddonStream([],"en")).toThrow("compat");
 });
 it("accepts HLS without a file extension and does not mislabel an unknown resolution",()=>{
   expect(selectAddonSources([{url:"https://example.test/stream/123",name:"VIP Player Dublado HLS PT-BR"}])).toEqual([expect.objectContaining({quality:null,format:"hls",language:"pt"})]);
 });
 it("only infers English from a subtitled version when original language is English",()=>{
   expect(selectAddonSources([{url,name:"Legendado HLS"}],"en")).toHaveLength(1);
   expect(selectAddonSources([{url,name:"Legendado HLS"}],"tr")).toHaveLength(0);
 });
});

it("accepts 1444p and 1440p sources without replacing the default Full HD preference",()=>{const items=selectAddonSources([{url:"https://example.test/1444.mp4",name:"1444p Dublado PT-BR"},{url:"https://example.test/1080.mp4",name:"1080p Dublado PT-BR"},{url:"https://example.test/1440.mp4",name:"1440p Dublado PT-BR"}]);expect(items.map(x=>x.quality)).toEqual([1080,1444,1440]);});

it("keeps every reported restricted source as a non-playable description, never its URL",()=>{const blocked=readBlockedSources([{name:"WatchPlay",reason:"headers_required",url:"https://example.test/private.m3u8"},{name:"MegaEmbed 720p",reason:"headers_required"},{name:"MegaEmbed HLS",reason:"headers_required"},{name:"Invalid",reason:"unknown"}]);expect(blocked).toEqual([{name:"WatchPlay",reason:"headers_required"},{name:"MegaEmbed 720p",reason:"headers_required"},{name:"MegaEmbed HLS",reason:"headers_required"}]);});
