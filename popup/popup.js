const VIDEO_KEY = "videoQueue";
const STATE_KEY = "playbackStates";
const STATS_KEY = "playbackStats";
const POOL_KEY = "qaPoolTabIds";
const SCAN_KEY = "qaScanRunning";
const $ = (id) => document.getElementById(id);
let queue = [], states = {}, stats = {}, poolIds = [], scanRunning = false;

function parseVideoUrl(raw) {
  try {
    const url = new URL(raw.trim());
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) id = url.searchParams.get("v") || "";
    if (!/^[\w-]{11}$/.test(id)) return null;
    return "https://m.youtube.com/watch?v=" + id;
  } catch { return null; }
}
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  return total >= 3600 ? Math.floor(total / 3600) + ":" + String(Math.floor(total % 3600 / 60)).padStart(2,"0") + ":" + String(total % 60).padStart(2,"0") : Math.floor(total / 60) + ":" + String(total % 60).padStart(2,"0");
}
function saveQueue() { return chrome.storage.local.set({ [VIDEO_KEY]: queue }); }
function renderQueue() {
  const list = $("video-list"); list.replaceChildren();
  $("queue-count").textContent = queue.length + " video" + (queue.length === 1 ? "" : "s");
  $("empty-state").hidden = queue.length > 0;
  $("open-next").disabled = $("open-all").disabled = queue.length === 0;
  queue.forEach((item, index) => {
    const li = document.createElement("li"); li.className = "video-item";
    const info = document.createElement("div"); info.className = "video-info";
    const title = document.createElement("strong"); title.textContent = item.title || item.id;
    const meta = document.createElement("small"); meta.textContent = "#" + (index + 1) + " · " + (Object.values(states).find(s => s.videoId === item.id)?.status || "QUEUED");
    info.append(title, meta);
    const actions = document.createElement("div"); actions.className = "video-actions";
    const makeButton = (label, titleText, action, cls="secondary") => { const b=document.createElement("button"); b.textContent=label; b.title=titleText; b.className=cls; b.addEventListener("click",action); return b; };
    actions.append(
      makeButton("↑","Move up",()=>moveItem(index,-1)),
      makeButton("↓","Move down",()=>moveItem(index,1)),
      makeButton("Open","Open this video",()=>openVideo(item.url)),
      makeButton("×","Remove from queue",()=>{queue=queue.filter(v=>v.id!==item.id);saveQueue().then(renderQueue);},"remove")
    );
    li.append(info,actions); list.append(li);
  });
}
async function moveItem(index, delta) {
  const target=index+delta; if(target<0 || target>=queue.length) return;
  [queue[index],queue[target]]=[queue[target],queue[index]];
  await saveQueue(); renderQueue();
}
function renderTabs() {
  const list=$("tab-list"); list.replaceChildren();
  const entries=Object.values(states).sort((a,b)=>b.observedAt-a.observedAt);
  $("tab-count").textContent=entries.length+" tabs";
  if(!entries.length){const li=document.createElement("li");li.className="empty";li.textContent="No monitored tabs yet.";list.append(li);return;}
  entries.forEach(s=>{
    const li=document.createElement("li");li.className="tab-item";
    const title=document.createElement("strong");title.textContent=s.title||s.videoId||"YouTube";
    const meta=document.createElement("small");meta.textContent=(s.status||"UNKNOWN")+" · "+formatTime(s.currentTime)+" / "+formatTime(s.duration)+(s.muted?" · MUTED":" · SOUND ON");
    li.append(title,meta);list.append(li);
  });
}
function renderPool() {
  const list=$("pool-list"); list.replaceChildren();
  $("pool-count").textContent=poolIds.length+" tabs";
  $("start-scan").disabled=poolIds.length===0 || scanRunning;
  $("pause-scan").disabled=!scanRunning;
  $("close-pool").disabled=poolIds.length===0;
  $("pool-status").textContent=scanRunning ? "QA scan running · checks pool tabs every 30 seconds without changing focus." : "QA scan is paused.";
  if(!poolIds.length){const li=document.createElement("li");li.className="empty";li.textContent="No pool tabs yet.";list.append(li);return;}
  poolIds.forEach((id,index)=>{
    const state=states[id];
    const li=document.createElement("li");li.className="tab-item";
    const title=document.createElement("strong");title.textContent="Pool tab "+(index+1)+" · "+(state?.title||state?.videoId||"Loading");
    const meta=document.createElement("small");meta.textContent=state ? state.status+" · "+(state.muted?"MUTED":"SOUND ON")+" · "+formatTime(state.currentTime)+" / "+formatTime(state.duration) : "Waiting for player diagnostics";
    li.append(title,meta);list.append(li);
  });
}
function renderLive() {
  const latest=Object.values(states).sort((a,b)=>b.observedAt-a.observedAt)[0];
  $("playing-time").textContent=Math.floor((stats.totalPlayingSeconds||0)/60)+"m";
  $("sessions").textContent=String(stats.sessionsStarted||0); $("errors").textContent=String(stats.errors||0);
  if(!latest) return;
  $("live-status").textContent=latest.status; $("live-title").textContent=latest.title||latest.videoId||"YouTube video";
  $("current-time").textContent=formatTime(latest.currentTime); $("duration").textContent=formatTime(latest.duration);
  $("progress").style.width=latest.duration>0?Math.min(100,latest.currentTime/latest.duration*100)+"%":"0%";
  $("live-detail").textContent=latest.errorCode?"Player error code: "+latest.errorCode+" · readyState: "+latest.readyState:"readyState: "+latest.readyState+" · networkState: "+latest.networkState;
}
async function openVideo(url) {
  await chrome.tabs.create({url,active:false});
  $("form-message").textContent="Opened a mobile-web tab. Playback remains manual.";
}
$("add-video").addEventListener("click",async()=>{
  const lines=$("video-url").value.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean);
  if(!lines.length){$("form-message").textContent="Paste at least one YouTube URL.";return;}
  let added=0, invalid=0, duplicate=0;
  for(const raw of lines){const url=parseVideoUrl(raw);if(!url){invalid++;continue;}const id=new URL(url).searchParams.get("v");if(queue.some(v=>v.id===id)){duplicate++;continue;}queue.push({id,url,addedAt:Date.now()});added++;}
  await saveQueue(); $("video-url").value=""; $("form-message").textContent="Added "+added+"; duplicate "+duplicate+"; invalid "+invalid+"."; renderQueue();
});
$("open-next").addEventListener("click",async()=>{
  if(!queue.length)return;
  const stored=await chrome.storage.local.get("nextQueueIndex");
  const index=(stored.nextQueueIndex||0)%queue.length;
  await chrome.storage.local.set({nextQueueIndex:(index+1)%queue.length});
  await openVideo(queue[index].url);
});
$("open-all").addEventListener("click",async()=>{
  if(!queue.length)return;
  for(const item of queue) await chrome.tabs.create({url:item.url,active:false});
  $("form-message").textContent="Opened "+queue.length+" tabs. Playback remains manual.";
});
$("mute-tabs").addEventListener("click",async()=>{
  const tabs=await chrome.tabs.query({url:["https://www.youtube.com/watch*","https://m.youtube.com/watch*"]});
  let changed=0;
  for(const tab of tabs){if(!tab.id)continue;try{await chrome.tabs.sendMessage(tab.id,{type:"SET_MUTED",muted:true});changed++;}catch{}}
  $("form-message").textContent="Muted "+changed+" monitored tab(s).";
});
$("create-pool").addEventListener("click",async()=>{
  if(!queue.length){$("pool-status").textContent="Add videos to the queue before creating a pool.";return;}
  const requested=Math.max(1,Math.min(10,Number.parseInt($("pool-size").value,10)||1));
  const size=Math.min(requested,queue.length);
  const oldIds=poolIds.slice();
  await chrome.storage.local.set({[SCAN_KEY]:false});
  await chrome.alarms.clear("qa-pool-scan");
  for(const id of oldIds){try{await chrome.tabs.remove(id);}catch{}}
  const created=[];
  for(let i=0;i<size;i++){
    const tab=await chrome.tabs.create({url:queue[i].url,active:false});
    if(tab.id)created.push(tab.id);
  }
  poolIds=created;scanRunning=false;
  await chrome.storage.local.set({[POOL_KEY]:poolIds,[SCAN_KEY]:false});
  $("pool-status").textContent="Created "+poolIds.length+" dedicated QA tab(s). They are muted by the content monitor.";
  renderPool();
});
$("start-scan").addEventListener("click",async()=>{
  if(!poolIds.length)return;
  scanRunning=true;
  await chrome.storage.local.set({[SCAN_KEY]:true});
  await chrome.alarms.create("qa-pool-scan",{periodInMinutes:0.5});
  chrome.runtime.sendMessage({type:"RUN_QA_POOL_SCAN"}).catch(()=>{});
  renderPool();
});
$("pause-scan").addEventListener("click",async()=>{
  scanRunning=false;
  await chrome.storage.local.set({[SCAN_KEY]:false});
  await chrome.alarms.clear("qa-pool-scan");
  renderPool();
});
$("close-pool").addEventListener("click",async()=>{
  scanRunning=false;
  await chrome.storage.local.set({[SCAN_KEY]:false});
  await chrome.alarms.clear("qa-pool-scan");
  for(const id of poolIds){try{await chrome.tabs.remove(id);}catch{}}
  poolIds=[];
  await chrome.storage.local.set({[POOL_KEY]:[]});
  renderPool();
});
async function refresh(){
  const stored=await chrome.storage.local.get([VIDEO_KEY,STATE_KEY,STATS_KEY,POOL_KEY,SCAN_KEY]);
  queue=stored[VIDEO_KEY]||[];states=stored[STATE_KEY]||{};stats=stored[STATS_KEY]||{};
  poolIds=stored[POOL_KEY]||[];scanRunning=Boolean(stored[SCAN_KEY]);
  const tabs=await chrome.tabs.query({url:["https://www.youtube.com/watch*","https://m.youtube.com/watch*"]});
  for(const tab of tabs)if(tab.id)chrome.tabs.sendMessage(tab.id,{type:"PING"}).catch(()=>{});
  renderQueue();renderTabs();renderLive();renderPool();
}
chrome.storage.onChanged.addListener(()=>refresh());
refresh();