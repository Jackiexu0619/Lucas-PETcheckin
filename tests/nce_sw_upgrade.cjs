const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const assert = require('node:assert/strict');

const base = 'ed6d238d904ea6d910e68f1d47fbc9c657f4ab91';
const old = new Map(['index.html','service-worker.js','manifest.webmanifest'].map(file =>
  [file, execFileSync('git',['show',base+':'+file],{maxBuffer:5000000})]));
let upgrade = false;
let release;
const hold = new Promise(resolve => { release = resolve; });
const server = createServer(async (req,res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  if (!path.startsWith('/pet/')) return res.writeHead(404).end();
  const file = path.slice(5) || 'index.html';
  if (!old.has(file) && !/^nce\/[\w./-]+$/.test(file)) return res.writeHead(404).end();
  const candidate = upgrade;
  if (candidate && file === 'service-worker.js') await hold;
  const type = {html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'}[file.split('.').pop()];
  try {
    const body = candidate ? readFileSync(file) : old.get(file);
    if (!body) return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':type || 'application/octet-stream','Cache-Control':'no-store'}).end(body);
  } catch { res.writeHead(404).end(); }
});

(async()=>{
  const browser = await chromium.launch({args:['--host-resolver-rules=MAP *.supabase.co ~NOTFOUND']});
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url = 'http://127.0.0.1:'+server.address().port+'/pet/';
    const context = await browser.newContext();
    await context.route(/supabase|fonts.google/,r=>r.abort());
    const first = await context.newPage();
    await first.goto(url);
    await first.waitForFunction(()=>navigator.serviceWorker.controller);
    const watch = p=>p.evaluate(()=>{
      window.originalWorker = navigator.serviceWorker.controller;
      if(!window.originalWorker?.scriptURL.endsWith('sync-r15')) throw Error('No baseline controller');
    });
    await watch(first);
    assert.equal(await first.locator('#nceReader').count(),0);
    upgrade=true;
    const next = await context.newPage();
    await next.goto(url,{waitUntil:'domcontentloaded'});
    await watch(next);
    const homeCached = p=>p.evaluate(async()=>{
      const html=await (await caches.match('./index.html')).text();
      return html.includes('function openNce()') && !html.includes('id="lyricsDisplay"');
    });
    await next.waitForFunction(async()=> (await (await caches.match('./index.html')).text()).includes('function openNce()'));
    await next.locator('[onclick="openNce()"]').click();
    // Keep the old controller active while a learner tries opening the reader.
    await next.locator('#nceEntry:disabled').waitFor();
    assert.equal(await next.locator('#nceReader iframe').getAttribute('src'),null);
    const clean = await homeCached(next);
    console.log('old worker window, home intact:',clean);
    release();

    for (const p of [first,next])
      await p.waitForFunction(()=>navigator.serviceWorker.controller && navigator.serviceWorker.controller!==window.originalWorker && navigator.serviceWorker.controller.scriptURL.endsWith("nce-r16"));
    console.log('controller changed in both tabs');
    const reader=next.frameLocator('#nceReader iframe');
    await reader.locator('.lyric-line').first().waitFor();
    const audio=reader.locator('#audioPlayer');
    assert.match(await audio.evaluate(a=>a.src), /NCE2\/01\./);
    await reader.locator('#nextUnitBtn').click();
    await reader.locator('#audioPlayer[src*="NCE2/02."]').waitFor({state:'attached'});
    await reader.locator('.lyric-line').first().waitFor();
    assert.ok(await homeCached(next));
    await reader.locator('#bookSelect').selectOption('NCE1');
    await reader.locator('.lyric-line').nth(10).waitFor();
    await reader.locator('#audioPlayer').evaluate(a=>{if(!a.src.includes('/NCE1/'))throw Error(a.src)});
    await reader.locator('#returnHome').click();
    assert.ok(await homeCached(first));
    await context.setOffline(true);
    await first.reload({waitUntil:'domcontentloaded'});
    const reopened=await context.newPage();
    await reopened.goto(url,{waitUntil:'domcontentloaded'});
    for(const p of [first,reopened]){
      await p.locator('#home').waitFor();
      assert.equal(await p.locator('#nceReader').count(),1);
      assert.ok(await homeCached(p));
    }
    console.log('offline old tab reload and new tab PASS');
    assert.ok(clean,'Old worker cached NCE as home');
  } finally {
    release();
    server.close();
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
