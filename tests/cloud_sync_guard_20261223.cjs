const assert=require('node:assert/strict');
const {stripTypeScriptTypes}=require('node:module');
const crypto=require('node:crypto').webcrypto;
const raw=require('node:fs').readFileSync(require('node:path').join(__dirname,'../supabase/functions/pet-sync/index.ts'),'utf8');
let handler;
let db, race=false, snapshots=[];
const hash=async x=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))).toString('hex');
const Deno={env:{get:()=>''},serve:f=>{handler=f}};
const client={from(table){let op='select',value,eqs={},count=false;const q={
select(cols,opts){if(opts?.head)count=true;return q},eq(k,v){eqs[k]=v;return q},gte(){return q},insert(v){op='insert';value=v;return q},update(v){op='update';value=v;return q},upsert(v){op='upsert';value=v;return q},maybeSingle(){return q},single(){return q},
then(resolve,reject){try{
let r={data:null,error:null};
if(table==='pet_profiles'){if(op==='select')r.data={id:'test'};}
if(table==='pet_snapshots'){if(op==='select'&&count)r.count=0;if(op==='insert')snapshots.push(structuredClone(value));}
if(table==='pet_current_state'){if(op==='select')r.data=structuredClone(db);else if(op==='update'){if(race){race=false;db={...db,payload_hash:'raced',payload:{...db.payload,words:[...db.payload.words,{id:'race'}]}}}if(eqs.payload_hash===db.payload_hash){db={...db,...structuredClone(value)};r.data={payload_hash:db.payload_hash}}}else if(op==='insert'){if(db)r.error=new Error('duplicate');else db=structuredClone(value)}else if(op==='upsert')db=structuredClone(value);}
resolve(r)
}catch(e){reject(e)}}};return q}};
const createClient=()=>client;
eval(stripTypeScriptTypes(raw.replace(/^import .*;\n/,''),{mode:'strip'}));
const key='test-credential-not-real-0123456789';
const call=async body=>{let r=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({recovery_key:key,...body})}));return [r.status,await r.json()]};
const reset=async()=>{const payload={words:[{id:'old'},{id:'new'}],tests:[{id:'history'}],structures:[{id:'phrase'}]};db={payload,payload_hash:await hash(payload),app_version:'test',schema_version:'1',updated_at:'2026-12-23T00:00:00Z'};snapshots=[]};
(async()=>{await reset();let p={...db.payload,words:[{id:'old'}]};let old=db.payload_hash;
assert.equal((await call({action:'push',payload:p}))[0],409);
assert.equal((await call({action:'push',expected_hash:'stale',payload:p}))[0],409);
let result=await call({action:'push',expected_hash:old,payload:p});
assert.equal(result[0],409);assert.equal(result[1].reason,'record_loss_prevented');assert.equal(db.payload.words.length,2);
assert.equal((await call({action:'push',expected_hash:old,payload:p,confirmed_deletions:{words:['other']}}))[0],409);
assert.equal((await call({action:'push',expected_hash:old,payload:p,confirmed_deletions:{words:['new']}}))[0],200);
assert.equal(db.payload.words.length,1);assert.equal(snapshots[0].payload.words.length,2);
await reset();let safe={...db.payload,words:[...db.payload.words,{id:'add'}]};
assert.equal((await call({action:'push',expected_hash:db.payload_hash,payload:safe}))[0],200);
assert.equal(db.payload.words.length,3);
await reset();race=true;assert.equal((await call({action:'push',expected_hash:db.payload_hash,payload:{...db.payload,words:[...db.payload.words,{id:'add'}]}}))[0],409);
assert.equal(db.payload.words.find(w=>w.id==='race').id,'race');
assert.equal((await call({action:'init',payload:{words:[]}}))[0],409);
console.log('PASS: missing/stale hash, silent drop, wrong deletion, explicit deletion+backup, valid append, concurrent update, existing init protection');
})().catch(e=>{console.error(e);process.exitCode=1});