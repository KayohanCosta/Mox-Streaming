import { describe, expect, it } from "vitest";
import { qualityEntries, preferredLevel } from "./player-quality";

describe("Video quality selector", () => {
  it("hides every resolution when none has been confirmed", () => {
    expect(qualityEntries([]).map(x=>[x.height,!!x.level])).toEqual([]);
  });
  it("adds actual 1440p and 480p and chooses the highest bitrate at the requested height", () => {
    const levels=[{index:0,height:1440,bitrate:9000},{index:1,height:1080,bitrate:4000},{index:2,height:1080,bitrate:5000},{index:3,height:480,bitrate:1000}];
    expect(qualityEntries(levels).map(x=>x.height)).toEqual([1440,1080,480]);
    expect(qualityEntries(levels).find(x=>x.height===1080)?.level?.index).toBe(2);
    expect(preferredLevel(levels)?.index).toBe(2);
  });
  it("falls back to lower resolution or the only higher one; reports native resolution",()=>{
    expect(preferredLevel([{index:0,height:720,bitrate:1000},{index:1,height:1444,bitrate:8000}])?.height).toBe(720);
    expect(preferredLevel([{index:0,height:1444,bitrate:8000}])?.height).toBe(1444);
    expect(qualityEntries([],720).find(x=>x.height===720)?.currentOnly).toBe(true);
  });
});
