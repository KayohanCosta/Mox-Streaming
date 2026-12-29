import { useEffect, useState } from "react";
import { getClient } from "./account";
import { accountKey, accountOwner, acknowledgeCloud, CLOUD_CHANGE, pendingOperations, profileDataKey, queueCloud, setAccountOwner, type PendingOperation } from "./account-storage";
import { getProfiles, PROFILE_EVENT, type Profile } from "./profiles";

const PROFILES = "mox.profiles.v1";
const CLAIM = "mox.legacy-claimed.v1";
const FAVORITES = "mox.saved.v1";
const RESUME = "watch_progress";
const EPISODES = "watch_episode_progress";
type ProfileRow = {id:string;client_id:string;name:string;color:number;avatar:string|null;kids:boolean;pin:Profile["pin"]|null};
type ItemRow = {profile_id:string;media_key:string;metadata:Record<string,unknown>};
const fields = "id,client_id,name,color,avatar,kids,pin";
const client = () => { const c = getClient(); if (!c) throw Error("Supabase unavailable"); return c; };
function checked<T>(result:{data:T;error:{message:string}|null}):T {
  if(result.error) throw Error(result.error.message); return result.data;
}
const current = (user:string) => accountOwner()===user;
function readList(key:string):Record<string,unknown>[] {
  try { const data=JSON.parse(localStorage.getItem(key)||"[]"); return Array.isArray(data)?data.filter(v=>v&&Number.isSafeInteger(v.id)&&v.id>0&&["movie","tv"].includes(v.type)):[]; }
  catch { return []; }
}
function put(key:string,value:unknown) { const raw=JSON.stringify(value); if(localStorage.getItem(key)!==raw) localStorage.setItem(key,raw); }
const itemKey = (v:Record<string,unknown>) => `${v.type}:${v.id}`;
async function remoteProfiles(user:string):Promise<ProfileRow[]> {
  return checked(await client().from("mox_profiles").select(fields).eq("owner_id",user).order("created_at")) as ProfileRow[];
}
function asProfile(r:ProfileRow):Profile {
  return {id:r.client_id,name:r.name,color:r.color,...(r.avatar?{avatar:r.avatar}:{}),...(r.kids?{kids:true}:{}),...(r.pin?{pin:r.pin}:{})};
}
async function send(user:string,op:PendingOperation) {
  if(!current(user)) throw Error("Account changed");
  const c=client();
  if(op.kind==="profile"){
    if(op.value===null) checked(await c.from("mox_profiles").delete().eq("owner_id",user).eq("client_id",op.profile));
    else checked(await c.from("mox_profiles").upsert({owner_id:user,client_id:op.profile,name:op.value.name,color:op.value.color,avatar:op.value.avatar??null,kids:op.value.kids===true,pin:op.value.pin??null},{onConflict:"owner_id,client_id"}));
    return;
  }
  const profile=checked(await c.from("mox_profiles").select("id").eq("owner_id",user).eq("client_id",op.profile).maybeSingle()) as {id:string}|null;
  if(!profile) {
    // A remote deletion must not recreate a profile or endlessly retry its obsolete history.
    if(op.value===null || !(await remoteProfiles(user)).some(p=>p.client_id===op.profile)) return;
    throw Error("Profile not ready");
  }
  if(op.kind==="progress-title"){
    checked(await c.from("mox_profile_progress").delete().eq("owner_id",user).eq("profile_id",profile.id).or(`media_key.eq.resume:${op.key},media_key.like.episode:${op.key}:*`));
    return;
  }
  const table=op.kind==="favorite"?"mox_profile_favorites":"mox_profile_progress";
  if(op.value===null) checked(await c.from(table).delete().eq("owner_id",user).eq("profile_id",profile.id).eq("media_key",op.key));
  else checked(await c.from(table).upsert({owner_id:user,profile_id:profile.id,media_key:op.key,metadata:op.value,...(op.kind==="progress"?{updated_at:new Date().toISOString()}:{})},{onConflict:"profile_id,media_key"}));
}

/** First cloud login: import legacy data only into an empty account, never into a different account. */
export function seedEmptyAccount(user:string) {
  if(!current(user)) return;
  const previousClaim=localStorage.getItem(CLAIM);
  const hasScoped=localStorage.getItem(accountKey(PROFILES,user))!==null;
  const useLegacy=!hasScoped && (!previousClaim || previousClaim===user);
  const profiles=useLegacy?getProfiles(null):getProfiles(user);
  put(accountKey(PROFILES,user),profiles);
  if(useLegacy) localStorage.setItem(CLAIM,user);
  for(const p of profiles) {
    queueCloud({kind:"profile",profile:p.id,key:p.id,value:{...p}});
    for(const base of [FAVORITES,RESUME,EPISODES]){
      const items=readList(profileDataKey(base,p.id,useLegacy?null:user));
      put(profileDataKey(base,p.id,user),items);
      for(const v of items){
        if(base===EPISODES && (!Number.isSafeInteger(v.season)||!Number.isSafeInteger(v.episode))) continue;
        const key=base===FAVORITES?itemKey(v):base===RESUME?`resume:${itemKey(v)}`:`episode:${itemKey(v)}:${v.season}:${v.episode}`;
        queueCloud({kind:base===FAVORITES?"favorite":"progress",profile:p.id,key,value:v});
      }
    }
  }
}
async function flush(user:string){
  // Acknowledge each operation only after the server confirms it.
  const priority=(op:PendingOperation)=>op.kind==="profile"?(op.value===null?0:1):2;
  for(const op of pendingOperations(user).sort((a,b)=>priority(a)-priority(b))){
    if(!current(user)) return;
    // Coalescing may have replaced an operation while an earlier request was in flight.
    if(!pendingOperations(user).some(p=>p.token===op.token)) continue;
    await send(user,op);
    acknowledgeCloud(user,op.token);
  }
}
async function allItems(user:string, table:"mox_profile_favorites"|"mox_profile_progress", date:"created_at"|"updated_at"){
  const result:ItemRow[]=[];
  for(let offset=0; current(user); offset+=500){
    const rows=checked(await client().from(table).select("profile_id,media_key,metadata").eq("owner_id",user).order(date,{ascending:false}).order("profile_id").order("media_key").range(offset,offset+499)) as ItemRow[];
    result.push(...rows);if(rows.length<500)break;
  }
  return result;
}
async function refresh(user:string){
  let profiles=await remoteProfiles(user);
  if(!current(user))return;
  if(!profiles.length && !pendingOperations(user).length) seedEmptyAccount(user);
  await flush(user);
  if(!current(user)||pendingOperations(user).length)return;
  profiles=await remoteProfiles(user);
  const [f,p]=await Promise.all([allItems(user,"mox_profile_favorites","created_at"),allItems(user,"mox_profile_progress","updated_at")]);
  if(!current(user)||pendingOperations(user).length)return;
  const list=profiles.map(asProfile);
  if(!list.length)throw Error("No cloud profiles");
  for(const row of profiles){
    const fav=f.filter(v=>v.profile_id===row.id).map(v=>v.metadata).sort((a,b)=>Number(b.savedAt||0)-Number(a.savedAt||0));
    const items=p.filter(v=>v.profile_id===row.id);
    for(const [base,values] of [[FAVORITES,fav],[RESUME,items.filter(v=>v.media_key.startsWith("resume:")).map(v=>v.metadata)],[EPISODES,items.filter(v=>v.media_key.startsWith("episode:")).map(v=>v.metadata)]] as const)
      put(profileDataKey(base,row.client_id,user),values);
  }
  put(accountKey(PROFILES,user),list);
  const active=sessionStorage.getItem(accountKey("mox.active-profile.v1",user));
  if(active&&!list.some(v=>v.id===active))sessionStorage.removeItem(accountKey("mox.active-profile.v1",user));
  window.dispatchEvent(new Event(PROFILE_EVENT));
}
export function useProfileCloud(user:string|null,enabled:boolean){
  const [state,setState]=useState<{user:string|null;ready:boolean;error:boolean}>({user:null,ready:false,error:false});
  useEffect(()=>{
    setAccountOwner(enabled?user:null);
    window.dispatchEvent(new Event(PROFILE_EVENT));
    if(!enabled||!user){setState({user:null,ready:true,error:false});return;}
    let alive=true,running=false,again=false,timer:ReturnType<typeof setTimeout>|undefined;
    const cached=()=>localStorage.getItem(accountKey(PROFILES,user))!==null;
    setState({user,ready:false,error:false});
    const run=async()=>{
      if(!alive||!current(user))return;
      if(running){again=true;return;}
      running=true;
      try{await refresh(user);if(alive)setState({user,ready:true,error:false});}
      catch{if(alive)setState({user,ready:cached(),error:true});}
      finally{running=false;if(alive&&again){again=false;schedule();}}
    };
    const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>void run(),800);};
    const visible=()=>{if(document.visibilityState==="visible")void run();};
    const storage=(event:StorageEvent)=>{if(event.key===accountKey("mox.cloud-outbox.v1",user))schedule();};
    window.addEventListener(CLOUD_CHANGE,schedule);window.addEventListener("online",schedule);
    window.addEventListener("storage",storage);document.addEventListener("visibilitychange",visible);
    const interval=setInterval(visible,30000);
    void run();
    return()=>{alive=false;clearTimeout(timer);clearInterval(interval);window.removeEventListener(CLOUD_CHANGE,schedule);window.removeEventListener("online",schedule);window.removeEventListener("storage",storage);document.removeEventListener("visibilitychange",visible);};
  },[enabled,user]);
  return {ready:!enabled||!user||(state.user===user&&state.ready),error:state.user===user&&state.error};
}
