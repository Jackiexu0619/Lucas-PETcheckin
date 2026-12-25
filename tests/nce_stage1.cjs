const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try{
 const p=await browser.newPage({viewport:{width:1440,height:940},serviceWorkers:'block'});
 p.setDefaultTimeout(35000);
 await p.route('**/*',r=>/supabase|fonts.google/.test(r.request().url())?r.abort():r.continue());
 p.on('pageerror',e=>console.error(e.message));
 p.on('requestfailed',r=>{if(!/fonts|supabase/.test(r.url()))console.log(r.failure(),r.url())});
 p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())});
 await p.goto('http://127.0.0.1:8792/');
 await p.locator('[onclick="openNce()"]').click();
 const f=p.frameLocator('#nceReader iframe'), l=s=>f.locator(s);
 await l('.lyric-line').first().waitFor();
 console.log('cues',await l('.lyric-line').count(),await l('#unitSelect option').count());
 const ev=fn=>l('#audioPlayer').evaluate(fn);
 const cues=await l('.lyric-line').evaluateAll(rows=>rows.map(r=>+r.dataset.time));
 assert.equal(cues.length,18);
 assert.equal(cues[0],9.77);
 assert.equal(cues.at(-1),69);
 assert.equal(await l('#unitSelect option').count(),96);
 await l('#playPauseBtn:enabled').waitFor();
 console.log('duration',await ev(a=>a.duration));
 if(process.argv.includes('--full')){

 await l('#playModeBtn').click();
 await l('#speedBtn').click();
 await l('#speedBtn').click();
 await l('#speedBtn').click();
 await l('#playPauseBtn').click();
 await l('#audioPlayer').evaluate(a=>new Promise(resolve=>a.addEventListener('ended',()=>resolve(true),{once:true})),null,{timeout:65000});
 console.log('full playback',await ev(a=>[a.ended,a.currentTime,a.duration]));

 assert.ok(await ev(a=>a.ended));
 return;
 }
 for(let i=0;i<cues.length;i++){
   await l('.lyric-play-btn').nth(i).click();
   assert.ok(Math.abs(await ev(a=>a.currentTime)-cues[i])<0.5);
 }
 console.log('18 seeks PASS');
 await l('.lyric-play-btn').nth(2).click();
 await l('.lyric-line.active[data-index="2"]').waitFor();
 await l('#audioPlayer').evaluate(a=>new Promise(resolve=>a.addEventListener('pause',()=>resolve(true),{once:true})),null,{timeout:12000});
 assert.ok(Math.abs(await ev(a=>a.currentTime)-cues[3])<0.15);
 console.log('single PASS');
 for(const speed of [1.25,1.5,2,0.5,0.75,1]){
   await l('#speedBtn').click();
   assert.equal(await ev(a=>a.playbackRate),speed);
 }
 for(const label of ['英','模','中']){
   await l('#toggleTranslationBtn').click();
   assert.equal(await l('#toggleTranslationBtn').innerText(),label);
 }
 await l('#themeToggle').click();
 await l('body.dark-theme').waitFor();
 await l('[data-tab=notes]').click();
 await l('.vocab-item').first().waitFor();
 for(const [key,count] of Object.entries({vocab:15,phrase:10,grammar:3,pattern:4}))
   assert.equal(await l('.'+key+'-item').count(),count);
 console.log('notes speed translation theme PASS');
 await l('.vocab-word .word').first().click();
 await l('#wordPopup .pron-btn').first().waitFor();
 console.log('lookup', (await l('.popup-meaning').innerText()).slice(0,100));
 await l('#wordPopupClose').click();
 await l('[data-tab=pdf]').click();
 await l('canvas').nth(9).waitFor({timeout:90000});
 await l('#pageInput').fill('11');
 await l('#pageInput').press('Enter');
 await l('canvas').nth(10).waitFor();
 console.log('PDF PASS');
 await p.setViewportSize({width:768,height:1024});
 await l('#resources').click();
 await l('[data-tab=notes]').click();
 await l('.grammar-item').first().waitFor();
 await l('#backToText').click();
 await l('#playPauseBtn').waitFor();
 console.log('768 PASS');
 await p.setViewportSize({width:1440,height:940});
 for(const [book,size] of [[3,60],[4,48],[1,72],[2,96]]){
   await l('#bookSelect').selectOption('NCE'+book);
   await l('#unitSelect').evaluate((el,n)=>new Promise(resolve=>{
     const timer=setInterval(()=>{if(el.options.length===n){clearInterval(timer);resolve(true)}},100);
   }),size,{timeout:18000});
   await l('.lyric-line').first().waitFor();
   assert.equal(await l('#qaBtn').isVisible(),book===1);
   console.log('book',book,size);
   if(book===1){
     await l('#qaBtn').click();
     assert.match(await ev(a=>a.src),/NCE1002/);
     await l('#dialogBtn').click();
   }
 }
 await l('#returnHome').click();
 assert.equal(await p.locator('#nceReader').isVisible(),false);
 console.log('home PASS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
