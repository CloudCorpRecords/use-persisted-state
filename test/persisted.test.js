import test from "node:test";
import assert from "node:assert/strict";
import { createPersistedStore, decodeEnvelope, encodeEnvelope } from "../src/index.js";
function fakeStorage(seed={}){ const m=new Map(Object.entries(seed));
 return { map:m, getItem:(k)=>m.has(k)?m.get(k):null, setItem:(k,v)=>m.set(k,String(v)), removeItem:(k)=>m.delete(k) }; }
function fakeTarget(){ const fns=new Set();
 return { fns, addEventListener:(t,fn)=>fns.add(fn), removeEventListener:(t,fn)=>fns.delete(fn),
          fire:(e)=>[...fns].forEach(fn=>fn(e)) }; }

test("missing key yields initial (value or factory), writes nothing until set",()=>{
 const s=fakeStorage();
 const a=createPersistedStore({key:"k",initial:()=>({n:1}),storage:s,eventTarget:null});
 assert.deepEqual(a.get(),{n:1}); assert.equal(a.getState().status,"missing"); assert.equal(s.map.size,0);
});
test("set persists a versioned envelope and a fresh store reads it back",()=>{
 const s=fakeStorage();
 createPersistedStore({key:"k",initial:0,version:2,storage:s,eventTarget:null,now:()=>123}).set(41);
 assert.deepEqual(JSON.parse(s.map.get("k")),{__reneturciosPersisted:1,version:2,savedAt:123,value:41});
 const b=createPersistedStore({key:"k",initial:0,version:2,storage:s,eventTarget:null});
 assert.equal(b.get(),41); assert.equal(b.getState().status,"ok");
});
test("updater function form sees the previous value",()=>{
 const a=createPersistedStore({key:"k",initial:10,storage:fakeStorage(),eventTarget:null});
 assert.equal(a.set(n=>n+5),15);
});
test("older version migrates with (value, from, to) and is written back once",()=>{
 const s=fakeStorage({k:encodeEnvelope({name:"Rene"},1,1)});
 let calls=0;
 const opts={key:"k",initial:null,version:3,storage:s,eventTarget:null,
   migrate:(v,from,to)=>{calls++; assert.equal(from,1); assert.equal(to,3); return {displayName:v.name,tags:[]};}};
 const a=createPersistedStore(opts);
 assert.deepEqual(a.get(),{displayName:"Rene",tags:[]}); assert.equal(a.getState().status,"migrated");
 assert.equal(JSON.parse(s.map.get("k")).version,3);
 createPersistedStore(opts); assert.equal(calls,1); // not re-migrated on next load
});
test("legacy bare JSON is version 0 and migrates; a lookalike object is not an envelope",()=>{
 const s=fakeStorage({k:JSON.stringify({version:9,value:"user data"})});
 const a=createPersistedStore({key:"k",initial:null,version:1,storage:s,eventTarget:null,
   migrate:(v,from)=>({from,wrapped:v})});
 assert.deepEqual(a.get(),{from:0,wrapped:{version:9,value:"user data"}});
});
test("older version without migrate: initial, status unmigrated, data left untouched",()=>{
 const raw=encodeEnvelope("old",1,1); const s=fakeStorage({k:raw});
 const a=createPersistedStore({key:"k",initial:"init",version:2,storage:s,eventTarget:null});
 assert.equal(a.get(),"init"); assert.equal(a.getState().status,"unmigrated"); assert.equal(s.map.get("k"),raw);
});
test("corrupt JSON and malformed envelopes never throw and are not clobbered on load",()=>{
 for(const raw of ["{oops", JSON.stringify({__reneturciosPersisted:1,version:"x",value:1}),
                   JSON.stringify({__reneturciosPersisted:1,version:1})]){
  const s=fakeStorage({k:raw});
  const a=createPersistedStore({key:"k",initial:"init",storage:s,eventTarget:null});
  assert.equal(a.getState().status,"corrupt"); assert.equal(a.get(),"init"); assert.equal(s.map.get("k"),raw);
 }
});
test("a throwing migrate is reported, not fatal",()=>{
 const s=fakeStorage({k:encodeEnvelope(1,1,1)});
 const a=createPersistedStore({key:"k",initial:"init",version:2,storage:s,eventTarget:null,
   migrate:()=>{throw new Error("bad shape");}});
 assert.equal(a.getState().status,"migration-error");
 assert.match(String(a.getState().lastError),/bad shape/); assert.equal(a.get(),"init");
});
test("data from a newer app version is refused, and set needs force",()=>{
 const raw=encodeEnvelope("from the future",5,1); const s=fakeStorage({k:raw});
 const a=createPersistedStore({key:"k",initial:"init",version:2,storage:s,eventTarget:null,migrate:v=>v});
 assert.equal(a.getState().status,"future"); assert.equal(a.get(),"init");
 assert.throws(()=>a.set("clobber"),/newer version/); assert.equal(s.map.get("k"),raw);
 a.set("mine now",{force:true}); assert.equal(JSON.parse(s.map.get("k")).version,2);
});
test("cross-tab storage event updates value and notifies; other keys ignored",()=>{
 const t=fakeTarget();
 const a=createPersistedStore({key:"k",initial:0,storage:fakeStorage(),eventTarget:t});
 let n=0; a.subscribe(()=>n++);
 t.fire({key:"other",newValue:encodeEnvelope(9,1,1)}); assert.equal(a.get(),0); assert.equal(n,0);
 t.fire({key:"k",newValue:encodeEnvelope(7,1,1)}); assert.equal(a.get(),7); assert.equal(n,1);
});
test("cross-tab removal and clear() reset to initial",()=>{
 const a=createPersistedStore({key:"k",initial:"init",storage:fakeStorage(),eventTarget:null});
 a.set("x"); assert.equal(a.handleStorageEvent({key:"k",newValue:null}),true); assert.equal(a.get(),"init");
 a.set("y"); a.handleStorageEvent({key:null,newValue:null}); assert.equal(a.get(),"init");
});
test("cross-tab garbage is ignored, the good in-memory value survives",()=>{
 const a=createPersistedStore({key:"k",initial:0,storage:fakeStorage(),eventTarget:null});
 a.set(42);
 assert.equal(a.handleStorageEvent({key:"k",newValue:"{broken"}),false); assert.equal(a.get(),42);
});
test("quota failure on set keeps the in-memory value and records lastError",()=>{
 const s=fakeStorage(); s.setItem=()=>{throw new Error("QuotaExceededError");};
 const a=createPersistedStore({key:"k",initial:0,storage:s,eventTarget:null});
 a.set(3); assert.equal(a.get(),3); assert.match(String(a.getState().lastError),/Quota/);
});
test("storage that throws on read (privacy mode) still constructs",()=>{
 const s={getItem:()=>{throw new Error("denied");},setItem:()=>{},removeItem:()=>{}};
 const a=createPersistedStore({key:"k",initial:"init",storage:s,eventTarget:null});
 assert.equal(a.get(),"init"); assert.match(String(a.getState().lastError),/denied/);
});
test("no storage at all: memory-only, server snapshot is always the initial value",()=>{
 const s=fakeStorage({k:encodeEnvelope("stored",1,1)});
 const withStorage=createPersistedStore({key:"k",initial:"init",storage:s,eventTarget:null});
 assert.equal(withStorage.get(),"stored");
 assert.equal(withStorage.getServerSnapshot().value,"init"); // hydration matches server HTML
 const a=createPersistedStore({key:"k",initial:1,storage:null,eventTarget:null});
 assert.equal(a.getState().status,"memory-only"); a.set(2); assert.equal(a.get(),2);
 assert.equal(a.getState().status,"memory-only");
});
test("reset removes the key and restores initial",()=>{
 const s=fakeStorage(); const a=createPersistedStore({key:"k",initial:"init",storage:s,eventTarget:null});
 a.set("x"); a.reset(); assert.equal(a.get(),"init"); assert.equal(s.map.has("k"),false);
 assert.equal(a.getState().status,"missing");
});
test("snapshot identity is stable between changes; destroy detaches the listener",()=>{
 const t=fakeTarget();
 const a=createPersistedStore({key:"k",initial:0,storage:fakeStorage(),eventTarget:t});
 assert.equal(a.getSnapshot(),a.getSnapshot());
 const before=a.getSnapshot(); a.set(1); assert.notEqual(a.getSnapshot(),before);
 a.destroy(); assert.equal(t.fns.size,0);
});
test("decodeEnvelope is usable standalone; invalid options are rejected",()=>{
 assert.equal(decodeEnvelope(null,{initial:5}).status,"missing");
 assert.equal(decodeEnvelope(encodeEnvelope(5,2,9),{version:2}).value,5);
 assert.throws(()=>createPersistedStore({key:"",initial:1}),TypeError);
 assert.throws(()=>createPersistedStore({key:"k",initial:1,version:0}),TypeError);
});
