(() => {
  if (window.__ytPlaybackMonitorInstalled) return;
  window.__ytPlaybackMonitorInstalled = true;
  let lastSignature = "";
  function readStatus(video) {
    if (video.error) return "ERROR";
    if (video.ended) return "ENDED";
    if (video.paused) return "PAUSED";
    if (video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA || video.waiting) return "BUFFERING";
    return "PLAYING";
  }
  function report() {
    const video=document.querySelector("video.html5-main-video")||document.querySelector("video");
    if(!video)return;
    const payload={videoId:new URL(location.href).searchParams.get("v")||"",title:document.title.replace(/\s*-\s*YouTube$/,""),url:location.href,status:readStatus(video),muted:video.muted,currentTime:Number.isFinite(video.currentTime)?video.currentTime:0,duration:Number.isFinite(video.duration)?video.duration:0,readyState:video.readyState,networkState:video.networkState,errorCode:video.error?.code||null};
    const signature=JSON.stringify(payload);if(signature===lastSignature)return;lastSignature=signature;
    chrome.runtime.sendMessage({type:"PLAYBACK_UPDATE",payload}).catch(()=>{});
  }
  function attach(){
    const video=document.querySelector("video.html5-main-video")||document.querySelector("video");
    if(!video||video.__ytMonitorAttached)return;
    video.__ytMonitorAttached=true;
    // Default to muted for tabs managed by this QA extension; never call play().
    video.muted=true;
    ["playing","pause","waiting","stalled","ended","error","timeupdate","loadedmetadata","volumechange"].forEach(name=>video.addEventListener(name,report));
    report();
  }
  chrome.runtime.onMessage.addListener(message=>{
    if(message?.type==="PING")report();
    if(message?.type==="SET_MUTED"){
      const video=document.querySelector("video.html5-main-video")||document.querySelector("video");
      if(video){video.muted=Boolean(message.muted);report();}
    }
  });
  new MutationObserver(attach).observe(document.documentElement,{childList:true,subtree:true});
  attach();window.setInterval(()=>{attach();report();},2000);
})();