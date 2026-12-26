// An owner-configured, same-origin material manifest is required for capture.
let nceCaptureManifest = null;
const nceCaptureReady = fetch('./nce/authorized-materials.json', {cache:'no-store'})
  .then(r=>r.ok?r.json():null).then(m=>{nceCaptureManifest=m;}).catch(()=>{});
function nceLessonId(bookKey,lessonKey) {
  return /^NCE[1-4]$/.test(bookKey) && /^\d{2,3}(?:-\d{2,3})?$/.test(lessonKey) ? bookKey+'/'+lessonKey : null;
}
function nceLocalMaterials(bookKey,lessonKey) {
  const id=nceLessonId(bookKey,lessonKey);
  const root=nceCaptureManifest;
  const m=root?.lessons?.[id] || (root?.bookKey===bookKey&&root?.lessonKey===lessonKey?root:null);
  if(!id || m?.authorized!==true || !m.assets || typeof m.title!=='string'||!m.title.trim())return null;
  const assets={};
  const directory=new URL('./nce/materials/',location.href);
  for(const key of ['audio','lrc','notes','pdf']){
    const path=m.assets[key];
    if(typeof path!=='string'||!/^\.\/materials\/[A-Za-z0-9_./-]+$/.test(path)||path.includes('..'))return null;
    const url=new URL(path,new URL('./nce/',location.href));
    if(url.origin!==location.origin||!url.href.startsWith(directory.href))return null;
    assets[key]=url.href;
  }
  return {bookKey,lessonKey,title:m.title,assets};
}
let ncePublicReadingEnabled=false;
function ncePublicReadingAllowed(bookKey,lessonKey) {
  return ncePublicReadingEnabled && nceCaptureManifest?.familyPublicReading===true &&
    bookKey==='NCE2' && lessonKey==='01';
}
function nceCaptureAllowed(bookKey,lessonKey) {
  return !!nceLocalMaterials(bookKey,lessonKey) || ncePublicReadingAllowed(bookKey,lessonKey);
}
async function startNcePublicReading(){
  await nceCaptureReady;
  if(nceCaptureManifest?.familyPublicReading!==true||localStorage.getItem('wordloop:nce:pilot')!=='1')return;
  ncePublicReadingEnabled=true;
  await openNce();
}

// Reuse the existing PET record shapes, scheduling and save path.
function addNceContext(frame, input) {
  const reader = document.getElementById('nceReader');
  if (localStorage.getItem('wordloop:nce:pilot')!=='1' || !reader?.open || frame !== reader.querySelector('iframe').contentWindow) throw Error('请从 WordLoop 打开课程');
  const { kind, en, zh, pos, sentence, cue, bookKey, lessonKey } = input;
  if (!nceCaptureAllowed(bookKey,lessonKey)) throw Error('本课素材尚未确认授权');
  if (!/^[a-z]+(?:[-' ]+[a-z]+)*$/i.test(en) || !zh?.trim() || zh.length > 500 || !sentence?.trim() || sentence.length > (ncePublicReadingAllowed(bookKey,lessonKey)?160:1000) || !['word','phrase'].includes(kind)) throw Error('请确认释义和原句');
  const records = kind === 'word' ? state.words : state.structures;
  const field = kind === 'word' ? 'en' : 'title';
  let entry = records.find(r => normWord(r[field]) === normWord(en));
  const existing = !!entry;
  const now = Date.now();
  if (!entry) {
    const due = scheduleDays(1, now);
    const review = d => ({due:d,level:0,fastStreak:0,lastTs:0});
    const id = (kind === 'word' ? 'w' : 's') + now + '_' + Math.random().toString(36).slice(2,8);
    entry = kind === 'word' ? migrateWord({id,en,zh,pos:pos||'',note:'',family:'',createdAt:now,addedAtSource:'exact',addedDate:localDateKey(new Date(now)),introSeenDate:'',status:'active',history:[],mastery:{e2z:'unstable',z2e:'unstable'},review:{e2z:review(due),z2e:review(scheduleDays(2,now))}})
      : migrateStructure({id,title:en,zh,example:sentence,source:'NCE',mastery:'unstable',priority:'normal',history:[],review:review(now)},records.length,now);
  }
  const context = {source:'New Concept English',bookKey,lessonKey,cueId:String(cue),sentenceEn:sentence,resourceMode:ncePublicReadingAllowed(bookKey,lessonKey)?'public-upstream-reference':'local',recordedAt:new Date(now).toISOString()};
  const previous = entry.learningContexts;
  if (previous?.some(c=>c.source===context.source && c.bookKey===bookKey && c.lessonKey===lessonKey && c.sentenceEn===sentence)) return '已收录此语境';
  entry.learningContexts = [...(previous||[]),context];
  if (!existing) records.push(entry);
  try { save(); } catch(e) {
    if (existing) { if(previous) entry.learningContexts=previous; else delete entry.learningContexts; }
    else records.splice(records.indexOf(entry),1);
    throw e;
  }
  return existing ? '已关联原词条' : '已加入 WordLoop';
}


// Optional metadata is retained by the existing archive migration and sync protocol.
function nceLessonProgress(bookKey,lessonKey) {
  return state.meta?.nceLessons?.[nceLessonId(bookKey,lessonKey)] ||
    (bookKey==='NCE2'&&lessonKey==='01'?state.meta?.nceLesson1:null) || null;
}
function nceProgressEntries(){
  const entries={...(state.meta?.nceLessons||{})};
  if(!entries['NCE2/01']&&state.meta?.nceLesson1)entries['NCE2/01']=state.meta.nceLesson1;
  return entries;
}
function renderNceProgress() {
  const label=document.getElementById('nceLessonProgress');
  if(!label) return;
  const entries=Object.entries(nceProgressEntries());
  label.textContent=entries.length?entries.map(([id,p])=>id+' · '+(p.completedAt?'已标记完成':p.playedAt?'已试听，可以继续':'已打开')+' · '+Math.floor(p.position||0)+' 秒').join(' ｜ '):'新概念英语 · 尚未开始';
}
function recordNceProgress(frame, bookKey, lessonKey, action, position=0, duration=0) {
  const reader=document.getElementById('nceReader');
  if(localStorage.getItem('wordloop:nce:pilot')!=='1' || !reader?.open || frame!==reader.querySelector('iframe').contentWindow || !nceCaptureAllowed(bookKey,lessonKey)) return null;
  if(!['enter','playing','position','complete'].includes(action)) return null;
  const id=nceLessonId(bookKey,lessonKey);
  const previous=nceLessonProgress(bookKey,lessonKey);
  const next={...(previous||{}),enteredAt:previous?.enteredAt||new Date().toISOString()};
  if(ncePublicReadingAllowed(bookKey,lessonKey))next.resourceMode='public-upstream-reference';
  if(action==='playing'&&!next.playedAt) next.playedAt=new Date().toISOString();
  if(action==='complete'&&!next.completedAt) next.completedAt=new Date().toISOString();
  if(action==='position'||action==='complete'){
    if(Number.isFinite(position)&&Number.isFinite(duration)&&duration>0 && (position>0 || !previous?.position))
      next.position=Math.max(0,Math.min(duration,position));
  }
  if(JSON.stringify(next)===JSON.stringify(previous)) return previous;
  state.meta=state.meta||{};
  const old=state.meta.nceLessons;
  state.meta.nceLessons={...nceProgressEntries(),[id]:next};
  try{save(false)}catch(e){if(old)state.meta.nceLessons=old;else delete state.meta.nceLessons;throw e}
  renderNceProgress();
  return next;
}
nceCaptureReady.then(()=>{
  const entry=document.getElementById('ncePublicEntry');
  if(entry)entry.hidden=localStorage.getItem('wordloop:nce:pilot')!=='1'||nceCaptureManifest?.familyPublicReading!==true;
});
renderNceProgress();
const nceProgressRenderHomeBase=renderHome;
renderHome=function(){nceProgressRenderHomeBase();renderNceProgress()};
