import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { accountKey, pendingOperations, profileDataKey, queueCloud, setAccountOwner } from "./account-storage";
import { getProfiles, selectProfile, updateProfiles } from "./profiles";
import { seedEmptyAccount } from "./profile-cloud";
import { getWatchProgress, saveWatchProgress, removeWatchProgress } from "@/hooks/useWatchProgress";
describe("account profile persistence",()=>{
  beforeEach(()=>{localStorage.clear();sessionStorage.clear();setAccountOwner(null);});
  afterEach(()=>setAccountOwner(null));
  it("imports legacy profiles and history only into the first account",()=>{
    updateProfiles([{id:"default",name:"Viewer",color:2,avatar:"nfezopvdhlghejq",kids:true}]);
    selectProfile("default");
    saveWatchProgress({id:456,type:"tv",title:"Series",poster_path:null,progress:30,season:1,episode:2});
    setAccountOwner("alice");seedEmptyAccount("alice");
    expect(getProfiles()[0]).toMatchObject({name:"Viewer",kids:true,avatar:"nfezopvdhlghejq"});
    expect(pendingOperations("alice").map(v=>v.key)).toEqual(["default","resume:tv:456","episode:tv:456:1:2"]);
    selectProfile("default");expect(getWatchProgress(456,"tv",1,2)?.progress).toBe(30);
    setAccountOwner("bob");seedEmptyAccount("bob");expect(getProfiles()[0].name).not.toBe("Viewer");
    expect(getWatchProgress(456,"tv")).toBeUndefined();
    expect(pendingOperations("bob").map(v=>v.key)).toEqual(["default"]);
  });
  it("coalesces progress and removes all queued episode entries for a removed title",()=>{
    setAccountOwner("alice");seedEmptyAccount("alice");selectProfile("default");
    const base={id:456,type:"tv" as const,title:"Series",poster_path:null,progress:10,season:1,episode:2};
    saveWatchProgress(base);saveWatchProgress({...base,progress:55});
    expect(pendingOperations("alice").filter(v=>v.kind==="progress")).toHaveLength(2);
    expect(getWatchProgress(456,"tv",1,2)?.progress).toBe(55);
    removeWatchProgress(456,"tv");
    expect(pendingOperations("alice").filter(v=>v.kind==="progress")).toHaveLength(0);
    expect(pendingOperations("alice").some(v=>v.kind==="progress-title")).toBe(true);
  });
  it("isolates account storage and removes obsolete queued mutations for deleted profiles",()=>{
    setAccountOwner("alice");
    queueCloud({kind:"favorite",profile:"p1",key:"movie:1",value:{id:1}});
    queueCloud({kind:"profile",profile:"p1",key:"p1",value:null});
    expect(pendingOperations("alice")).toHaveLength(1);
    expect(pendingOperations("bob")).toEqual([]);
    expect(profileDataKey("watch_progress","default","alice")).not.toBe(accountKey("watch_progress","bob"));
  });
});
