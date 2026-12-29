import {beforeEach, describe, expect, it} from 'vitest';
import {activeProfileId, getProfiles, profileStorageKey, removeProfile, selectProfile, updateProfiles} from './profiles';
import {getWatchProgress, saveWatchProgress} from '@/hooks/useWatchProgress';

beforeEach(()=>{localStorage.clear();sessionStorage.clear();});
describe('viewer profiles',()=>{
 it('keeps the existing viewer history on the default profile and isolates new viewers',()=>{
  saveWatchProgress({id:41,type:'movie',title:'Um filme',poster_path:null,progress:10,currentTime:60,duration:600});
  selectProfile('default');expect(getWatchProgress(41,'movie')?.currentTime).toBe(60);
  updateProfiles([...getProfiles(),{id:'second',name:'Costa',color:1}]);selectProfile('second');
  expect(getWatchProgress(41,'movie')).toBeUndefined();
  saveWatchProgress({id:41,type:'movie',title:'Um filme',poster_path:null,progress:30,currentTime:180,duration:600});
  expect(getWatchProgress(41,'movie')?.currentTime).toBe(180);
  selectProfile('default');expect(getWatchProgress(41,'movie')?.currentTime).toBe(60);
 });
 it('deletes only the selected profile data and refuses deleting the last profile',()=>{
  updateProfiles([...getProfiles(),{id:'second',name:'Costa',color:1}]);selectProfile('second');
  const key=profileStorageKey('mox.saved.v1');localStorage.setItem(key,'[1]');
  removeProfile('second');expect(localStorage.getItem(key)).toBeNull();expect(activeProfileId()).toBeNull();
  expect(getProfiles()).toHaveLength(1);expect(()=>removeProfile('default')).toThrow();
 });
 it('limits profiles to five and rejects selecting an unknown profile',()=>{
  expect(()=>updateProfiles(Array.from({length:6},(_,i)=>({id:String(i),name:'Pessoa',color:0})))).toThrow();
  expect(()=>selectProfile('missing')).toThrow();
 });
});
describe('profile PIN',()=>{
 it('hashes the PIN, verifies it and rejects anything but 4 digits',async()=>{
  const {createPin,verifyPin,isValidPin}=await import('./profiles');
  expect(isValidPin('1234')).toBe(true);['123','12345','12a4',''].forEach(v=>expect(isValidPin(v)).toBe(false));
  const pin=await createPin('4821');const profile={id:'p',name:'Costa',color:0,pin};
  expect(JSON.stringify(pin)).not.toContain('4821');
  expect(await verifyPin(profile,'4821')).toBe(true);expect(await verifyPin(profile,'4822')).toBe(false);
  await expect(createPin('12')).rejects.toThrow();
  updateProfiles([...getProfiles(),profile]);expect(getProfiles()[1].pin).toEqual(pin);
 });
});
describe('kids profile',()=>{
 it('flags kids profiles, limits their routes and keeps the flag only when true',async()=>{
  const {isKidsProfile,kidsPathAllowed}=await import('./profiles');
  updateProfiles([...getProfiles(),{id:'kid',name:'Bia',color:2,kids:true},{id:'adult',name:'Pai',color:1,kids:false as unknown as true}]);
  expect(getProfiles().find(p=>p.id==='kid')?.kids).toBe(true);expect('kids' in getProfiles().find(p=>p.id==='adult')!).toBe(false);
  selectProfile('kid');expect(isKidsProfile()).toBe(true);
  expect(['/','/search','/details/movie/12','/my-list','/demo/teste-mp4','/profiles','/category/movies','/category/series','/category/anime','/category/doramas'].every(kidsPathAllowed)).toBe(true);
  expect(['/tv','/demo/teste-de-video','/acervo','/category/novelas','/catalog','/source/x'].some(kidsPathAllowed)).toBe(false);
  selectProfile('default');expect(isKidsProfile()).toBe(false);
 });
});
