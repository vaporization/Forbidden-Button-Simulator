const $ = (id) => document.getElementById(id);

const els = {
  forbiddenBtn: $("forbiddenBtn"),
  resetBtn: $("resetBtn"),
  clearLogBtn: $("clearLogBtn"),
  safeMode: $("safeMode"),

  stabilityText: $("stabilityText"),
  stabilityBar: $("stabilityBar"),
  hintText: $("hintText"),

  pressCount: $("pressCount"),
  corruptionText: $("corruptionText"),
  statusText: $("statusText"),
  endingText: $("endingText"),

  logList: $("logList"),
  popLayer: $("popLayer"),
};

const STORAGE_KEY = "forbidden_button_v1";

const state = {
  presses: 0,
  corruption: 0,      // 0..100 (ish)
  ending: "NONE",
  safeMode: false,
  log: [],
};

function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }
function nowTime(){
  const d = new Date();
  return d.toLocaleString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function save(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    presses: state.presses,
    corruption: state.corruption,
    ending: state.ending,
    safeMode: state.safeMode,
    log: state.log.slice(-80),
  }));
}

function load(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return;
    const data = JSON.parse(raw);
    state.presses = data.presses ?? 0;
    state.corruption = data.corruption ?? 0;
    state.ending = data.ending ?? "NONE";
    state.safeMode = !!data.safeMode;
    state.log = Array.isArray(data.log) ? data.log : [];
  } catch(e){
    // ignore corrupt save
  }
}

function addLog(msg){
  const item = { t: nowTime(), msg };
  state.log.push(item);
  if(state.log.length > 120) state.log.shift();
  renderLog();
  save();
}

function renderLog(){
  els.logList.innerHTML = "";
  const list = state.log.slice().reverse();
  for(const item of list){
    const div = document.createElement("div");
    div.className = "logItem";
    div.innerHTML = `<div class="time">${item.t}</div><div class="msg">${escapeHtml(item.msg)}</div>`;
    els.logList.appendChild(div);
  }
}

function escapeHtml(s){
  return String(s)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function setStatus(){
  const c = state.corruption;

  let status = "NORMAL";
  if(c >= 15) status = "SUS";
  if(c >= 30) status = "UNSTABLE";
  if(c >= 50) status = "GLITCHING";
  if(c >= 70) status = "CORRUPTED";
  if(c >= 90) status = "DOOMED";

  els.statusText.textContent = status;

  // Stability is inverse of corruption (not exact, but feels right)
  const stability = clamp(100 - Math.floor(c), 0, 100);
  els.stabilityText.textContent = stability.toString();
  els.stabilityBar.style.transform = `scaleX(${stability / 100})`;

  // Hint text
  const hints = [
    { at: 0,  text: "Everything is fine 🙂" },
    { at: 10, text: "Okay. That was… unnecessary." },
    { at: 25, text: "Stop doing that." },
    { at: 40, text: "Reality is buffering." },
    { at: 55, text: "You are tearing something open." },
    { at: 70, text: "It’s looking back." },
    { at: 85, text: "You should not be here." },
    { at: 95, text: "This is the end. Probably." },
  ];
  let hint = hints[0].text;
  for(const h of hints) if(c >= h.at) hint = h.text;
  els.hintText.textContent = hint;

  els.corruptionText.textContent = Math.floor(c).toString();
  els.pressCount.textContent = state.presses.toString();
  els.endingText.textContent = state.ending;
}

function randomChoice(arr){ return arr[Math.floor(Math.random() * arr.length)]; }

function glitchShake(){
  if(state.safeMode) return;
  document.body.classList.add("glitchShake");
  setTimeout(()=> document.body.classList.remove("glitchShake"), 320);
}

function ensureScanlines(){
  let el = document.querySelector(".scanlines");
  if(!el){
    el = document.createElement("div");
    el.className = "scanlines";
    document.body.appendChild(el);
  }
  return el;
}

function setScanlines(on){
  const el = ensureScanlines();
  el.style.opacity = on ? "0.20" : "0.0";
}

function warpButton(){
  if(state.safeMode) return;
  const b = els.forbiddenBtn;
  const scale = 1 + Math.min(0.18, state.corruption / 800);
  const rot = (Math.random() * 2 - 1) * Math.min(6, state.corruption / 12);
  b.style.transform = `scale(${scale}) rotate(${rot}deg)`;
  setTimeout(()=> { b.style.transform = ""; }, 450);
}

function spawnPopup({ title, body, okText="OK", cancelText=null, onOk=null }){
  const pop = document.createElement("div");
  pop.className = "popup";

  // random position
  const pad = 20;
  const x = pad + Math.random() * (window.innerWidth - pad*2 - 360);
  const y = pad + Math.random() * (window.innerHeight - pad*2 - 220);
  pop.style.left = `${clamp(x, 10, window.innerWidth - 370)}px`;
  pop.style.top  = `${clamp(y, 10, window.innerHeight - 240)}px`;

  pop.innerHTML = `
    <div class="row">
      <div class="h">${escapeHtml(title)}</div>
      <button class="x" aria-label="Close">X</button>
    </div>
    <div class="b">${escapeHtml(body)}</div>
    <div class="actions">
      ${cancelText ? `<button class="btn subtle cancel">${escapeHtml(cancelText)}</button>` : ""}
      <button class="btn ok">${escapeHtml(okText)}</button>
    </div>
  `;

  const close = () => pop.remove();
  pop.querySelector(".x").addEventListener("click", close);
  const okBtn = pop.querySelector(".ok");
  okBtn.addEventListener("click", () => {
    close();
    if(onOk) onOk();
  });

  const cancelBtn = pop.querySelector(".cancel");
  if(cancelBtn){
    cancelBtn.addEventListener("click", close);
  }

  els.popLayer.appendChild(pop);

  // auto-close sometimes at high corruption
  if(state.corruption > 65 && !state.safeMode){
    setTimeout(()=> { if(pop.isConnected) pop.remove(); }, 2200);
  }
}

function consequenceEvent(){
  const c = state.corruption;

  // Some events turn on scanlines at higher corruption
  if(c >= 35 && !state.safeMode){
    setScanlines(true);
    setTimeout(()=> setScanlines(false), 500 + Math.random()*800);
  }

  const events = [];

  events.push(() => {
    glitchShake();
    addLog("Reality flinched.");
  });

  events.push(() => {
    warpButton();
    addLog("The button... shifted.");
  });

  events.push(() => {
    spawnPopup({
      title: "SYSTEM WARNING",
      body: "A forbidden action was detected. This incident will be reported to the vibes authority.",
      okText: "Understood",
    });
    addLog("You received an official warning from the vibes authority.");
  });

  events.push(() => {
    const texts = [
      "You feel observed through the screen.",
      "The UI coughs politely.",
      "A distant dial-up scream echoes.",
      "Your mouse cursor briefly becomes self-aware.",
      "Something tried to render, but regretted it.",
    ];
    spawnPopup({
      title: "UNSEALED NOTICE",
      body: randomChoice(texts),
      okText: "Pretend I didn't see that",
    });
    addLog("An unsealed notice appeared.");
  });

  events.push(() => {
    // Fake "terms of service"
    spawnPopup({
      title: "Updated Terms of Existence",
      body: "By continuing, you agree to become a minor side character in someone else's plot.",
      okText: "I Accept",
      cancelText: "I Refuse",
      onOk: () => addLog("You accepted the Terms of Existence. Bold."),
    });
    addLog("Terms of Existence attempted to update.");
  });

  if(c >= 45){
    events.push(() => {
      const options = [
        "A folder named 'forbidden' created itself in your imagination.",
        "Your timeline hiccuped.",
        "The screen tastes like aluminum for a second.",
        "You hear a notification that doesn't exist.",
      ];
      spawnPopup({
        title: "CORRUPTION EVENT",
        body: randomChoice(options),
        okText: "Continue",
      });
      addLog("Corruption event triggered.");
    });
  }

  if(c >= 70){
    events.push(() => {
      spawnPopup({
        title: "DO NOT LOOK AWAY",
        body: "You pressed it again. It noticed.",
        okText: "I AM SORRY",
      });
      addLog("It noticed.");
    });
  }

  // choose one (sometimes two at high corruption)
  randomChoice(events)();
  if(c > 60 && Math.random() < 0.35 && !state.safeMode){
    setTimeout(() => randomChoice(events)(), 180);
  }
}

function maybeEnding(){
  // Simple v1 endings (we'll expand later)
  if(state.ending !== "NONE") return;

  const c = state.corruption;

  if(c >= 100){
    state.ending = "MELTDOWN";
    addLog("ENDING UNLOCKED: MELTDOWN.");
    spawnPopup({
      title: "ENDING: MELTDOWN",
      body: "Reality Stability hit 0%. You won? You lost? The button is smiling.",
      okText: "Restart the timeline",
      onOk: () => resetGame(),
    });
  } else if(state.presses >= 33 && c >= 60){
    state.ending = "THE LOOK BACK";
    addLog("ENDING UNLOCKED: THE LOOK BACK.");
    spawnPopup({
      title: "ENDING: THE LOOK BACK",
      body: "You feel it stare back through the UI. The button was never the trap. You were.",
      okText: "Close my eyes",
    });
  }
}

function press(){
  if(state.ending !== "NONE"){
    addLog("You tried pressing after the ending. The button pretends not to know you.");
    glitchShake();
    return;
  }

  state.presses += 1;

  // corruption gain ramps with presses
  let gain = 2.2 + (state.presses * 0.08);
  if(state.safeMode) gain *= 0.45;
  gain *= (0.85 + Math.random() * 0.45);

  state.corruption = clamp(state.corruption + gain, 0, 120);

  addLog(randomChoice([
    "You pressed it. Again.",
    "The forbidden mechanism acknowledges your audacity.",
    "A tiny tear opens somewhere in the UI.",
    "The button drinks your restraint like juice.",
    "You feel a mild tax audit aura.",
  ]));

  // effects
  if(!state.safeMode){
    if(state.corruption >= 20 && Math.random() < 0.35) glitchShake();
    if(state.corruption >= 30 && Math.random() < 0.45) warpButton();
  }

  // consequence event chance ramps
  const eventChance = clamp(0.25 + state.corruption / 140, 0.25, 0.92);
  if(Math.random() < eventChance){
    consequenceEvent();
  }

  maybeEnding();
  setStatus();
  save();
}

function resetGame(){
  state.presses = 0;
  state.corruption = 0;
  state.ending = "NONE";
  state.log = [];
  save();
  renderLog();
  setStatus();
  spawnPopup({
    title: "RESET COMPLETE",
    body: "The timeline has been wiped clean. The button pretends it forgives you.",
    okText: "Nice",
  });
}

function init(){
  load();
  els.safeMode.checked = state.safeMode;

  els.forbiddenBtn.addEventListener("click", press);

  els.resetBtn.addEventListener("click", () => {
    spawnPopup({
      title: "CONFIRM RESET",
      body: "This will wipe corruption, presses, and the log.",
      okText: "Wipe it",
      cancelText: "Nevermind",
      onOk: () => resetGame(),
    });
  });

  els.clearLogBtn.addEventListener("click", () => {
    state.log = [];
    save();
    renderLog();
    addLog("Log cleared. Suspicious.");
  });

  els.safeMode.addEventListener("change", (e) => {
    state.safeMode = !!e.target.checked;
    save();
    addLog(state.safeMode ? "Safe Mode enabled. Cowardice detected." : "Safe Mode disabled. Courage (or stupidity) restored.");
    setStatus();
  });

  // initial log if new
  if(state.log.length === 0){
    addLog("The button waits patiently.");
    addLog("A sign nearby says: DO NOT PRESS.");
  }

  setStatus();
  renderLog();
}

init();