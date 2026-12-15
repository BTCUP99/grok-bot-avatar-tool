// Local developer connection used by the requested runtime avatar loader.
// Match the main window by a structural marker without reading user content.
import {execFileSync} from 'node:child_process';

export class CDP {
  constructor(url) {
    const u = new URL(url);
    if (u.protocol !== 'ws:' || u.hostname !== '127.0.0.1' || u.port !== '19223' || !/^\/devtools\/page\/[\w-]+$/.test(u.pathname)) throw Error('Unexpected debugger endpoint');
    this.ws = new WebSocket(url); this.id = 0; this.pending = new Map(); this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => { this.ws.addEventListener('open', resolve, {once:true}); this.ws.addEventListener('error', reject, {once:true}); });
    this.ws.addEventListener('message', event => {
      const m = JSON.parse(event.data);
      if (m.id) {const p=this.pending.get(m.id);if(p){clearTimeout(p.timer);this.pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}}
      else for(const cb of this.listeners.get(m.method)??[]) Promise.resolve(cb(m.params)).catch(e=>console.error('event:',e.message));
    });
    this.ws.addEventListener('close',()=>{for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('CDP closed'));}this.pending.clear();});
  }
  on(name, cb) {const a=this.listeners.get(name)??[];a.push(cb);this.listeners.set(name,a);}
  async call(method, params={}) {
    await this.ready; const id=++this.id;
    return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.pending.delete(id);reject(Error(`${method} timeout`));},10000);this.pending.set(id,{resolve,reject,timer});this.ws.send(JSON.stringify({id,method,params}));});
  }
  close(){this.ws.close();}
}
export const rendererURL='file:///Applications/Grok%20Bot.app/Contents/Resources/app.asar/dist/renderer/index.html';
// A quick input window can use the same renderer URL as the main window.
async function hasMainShell(page){
  const client=new CDP(page.webSocketDebuggerUrl);
  try{
    const {root}=await client.call('DOM.getDocument',{depth:0});
    const {nodeId}=await client.call('DOM.querySelector',{nodeId:root.nodeId,selector:'.sand-shell'});
    return nodeId>0;
  }finally{client.close()}
}
export async function selectRenderer(pages,requireShell,probe=hasMainShell){
  const matches=pages.filter(t=>t.type==='page'&&decodeURI(t.url)===decodeURI(rendererURL));
  // Older single-window releases do not require the new layout.
  if(!requireShell&&matches.length===1)return matches[0];
  const flags=await Promise.all(matches.map(probe));
  const main=matches.filter((_,i)=>flags[i]);
  if(main.length!==1)throw Error(`Expected exactly one official Grok Bot main window, found ${main.length}`);
  return main[0];
}
function verifyListener(){
  // Refuse a listener that belongs to another executable or is reachable remotely.
  const listeners=execFileSync('/usr/sbin/lsof',['-nP','-iTCP:19223','-sTCP:LISTEN','-Fpn'],{encoding:'utf8'}).trim().split('\n');
  const pids=[...new Set(listeners.filter(l=>l.startsWith('p')).map(l=>l.slice(1)))];
  const addresses=listeners.filter(l=>l.startsWith('n')).map(l=>l.slice(1));
  if(pids.length!==1||addresses.some(a=>a!=='127.0.0.1:19223'))throw Error('Unexpected CDP listener ownership or binding');
  const command=execFileSync('/bin/ps',['-p',pids[0],'-o','command='],{encoding:'utf8'}).trim();
  if(!command.startsWith('/Applications/Grok Bot.app/Contents/MacOS/Grok Bot ')||!command.includes('--remote-debugging-port=19223'))throw Error('Listener is not the expected official Grok Bot');
}
export async function target({requireShell=true}={}){
  verifyListener();
  const r=await fetch('http://127.0.0.1:19223/json/list',{signal:AbortSignal.timeout(2000),redirect:'error'});
  if(!r.ok)throw Error(`CDP HTTP ${r.status}`);
  return selectRenderer(await r.json(),requireShell);
}
