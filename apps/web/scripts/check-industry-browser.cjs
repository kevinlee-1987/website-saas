// Local, read-only browser acceptance. Uses a separate temporary Chrome profile.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const base = process.env.SHOWCASE_TEST_BASE || 'http://localhost:3211';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'industry-browser-'));
const child = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
let socket;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i=0; i<100 && !fs.existsSync(portFile); i++) await pause(100);
  assert.ok(fs.existsSync(portFile), 'Chrome debugging endpoint did not start');
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  socket = new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {socket.onopen=resolve;socket.onerror=reject;});
  const pending = new Map(); let id = 0;
  socket.onmessage = event => { const m=JSON.parse(event.data); if(pending.has(m.id)) { const {resolve,reject,timer}=pending.get(m.id);clearTimeout(timer);pending.delete(m.id);m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result); } };
  const send = (method, params={}) => new Promise((resolve,reject)=>{const seq=++id;const timer=setTimeout(()=>{pending.delete(seq);reject(new Error(`Timeout: ${method}`));},15000);pending.set(seq,{resolve,reject,timer});socket.send(JSON.stringify({id:seq,method,params}));});
  const evaluate = async expression => {const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  await send('Page.enable');
  for (const industry of ['bags','machinery','electronics']) {
    await send('Emulation.setDeviceMetricsOverride',{width:1200,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:`${base}/showcase/${industry}/preview?style=signature`});
    for(let i=0;i<100;i++){if(await evaluate(`location.pathname === '/showcase/${industry}/preview' && document.readyState === 'complete' && !!document.querySelector('main h1')`))break;await pause(100);}
    await evaluate('document.fonts.ready.then(()=>true)');
    await evaluate('Promise.all([...document.images].filter(i=>i.loading!=="lazy").map(i=>i.decode().catch(()=>null)))');
    // Allow initial, finite entrance transitions to complete before capture.
    await pause(1200);
    const desktop=await evaluate(`({heading:document.querySelector('main h1')?.textContent,overflow:document.documentElement.scrollWidth>innerWidth,badImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)})`);
    assert.ok(desktop.heading);assert.equal(desktop.overflow,false);assert.deepEqual(desktop.badImages,[]);
    const shot=await send('Page.captureScreenshot',{format:'webp',quality:80,captureBeyondViewport:false});
    fs.writeFileSync(path.resolve(__dirname,`../public/showcase/screens/${industry}.webp`),Buffer.from(shot.data,'base64'));
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    const mobile=await evaluate(`({width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,menu:!!document.querySelector('summary')})`);
    assert.equal(mobile.width,390);assert.equal(mobile.overflow,false);assert.ok(mobile.menu);
    console.log(JSON.stringify({industry,desktop,mobile,screenshot:'updated'}));
  }
  await send('Browser.close');
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{socket?.close();child.kill();});
