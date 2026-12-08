const VIDEO_KEY = "videoQueue";
const STATE_KEY = "playbackStates";
const STATS_KEY = "playbackStats";
const $ = (id) => document.getElementById(id);
let queue = [], states = {}, stats = {}, mutedByTool = false;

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
    const meta=document.createElement("small");meta.textContent=(s.status||"UNKNOWN")+" · "+formatTime(s.currentTime)+" / "+formatTime(s.duration);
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
  $("form-message").textContent="Opened a mobile-web tab. Press Play manually to start the QA check.";
}
$("add-video").addEventListener("click",async()=>{
  const lines=$("video-url").value.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean);
  if(!lines.length){$("form-message").textContent="Paste at least one YouTube URL.";return;}
  let added=0, invalid=0, duplicate=0;
  for(const raw of lines){const url=parseVideoUrl(raw);if(!url){invalid++;continue;}const id=new URL(url).searchParams.get("v");if(queue.some(v=>v.id===id)){duplicate++;continue;}queue.push({id,url,addedAt:Date.now()});added++;}
  await saveQueue(); $("video-url").value=""; $("form-message").textContent=`Added ${added}; duplicate ${duplicate}; invalid ${invalid}.`; renderQueue();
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
  mutedByTool=true; $("form-message").textContent="Muted "+changed+" monitored tab(s).";
});
async function refresh(){
  const stored=await chrome.storage.local.get([VIDEO_KEY,STATE_KEY,STATS_KEY]);
  queue=stored[VIDEO_KEY]||[];states=stored[STATE_KEY]||{};stats=stored[STATS_KEY]||{};
  const tabs=await chrome.tabs.query({url:["https://www.youtube.com/watch*","https://m.youtube.com/watch*"]});
  for(const tab of tabs)if(tab.id)chrome.tabs.sendMessage(tab.id,{type:"PING"}).catch(()=>{});
  renderQueue();renderTabs();renderLive();
}
chrome.storage.onChanged.addListener(()=>refresh()); refresh();