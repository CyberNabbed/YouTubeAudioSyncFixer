const offsetSlider = document.getElementById("offsetSlider");
const offsetVal = document.getElementById("offsetVal");
const minusBtn = document.getElementById("minusBtn");
const plusBtn = document.getElementById("plusBtn");
const resetBtn = document.getElementById("resetBtn");
const autoApplyChk = document.getElementById("autoApplyChk");

let currentOffset = 0;

async function sendToActiveTab(message) {
  const tabId = await browser.runtime.sendMessage({ type: "GET_ACTIVE_TAB_ID" });
  if (!tabId) return;
  try {
    await browser.tabs.sendMessage(tabId, message);
  } catch (err) {
    // Ignore if not on YouTube
  }
}

function updateDisplay(v) {
  offsetVal.textContent = v.toFixed(1);
  offsetSlider.value = v;
}

async function loadState() {
  const { yt_av_sync_state = {} } = await browser.storage.local.get("yt_av_sync_state");
  currentOffset = yt_av_sync_state.offset || 0;
  updateDisplay(currentOffset);
  autoApplyChk.checked = !!yt_av_sync_state.autoApply;
}

async function saveState() {
  await browser.storage.local.set({
    yt_av_sync_state: {
      offset: currentOffset,
      autoApply: autoApplyChk.checked
    }
  });
}

function applyOffset() {
  sendToActiveTab({ type: "SET_OFFSET", offset: currentOffset });
}

minusBtn.onclick = () => {
  currentOffset = Math.max(-5, currentOffset - 0.1);
  updateDisplay(currentOffset);
  applyOffset();
  saveState();
};
plusBtn.onclick = () => {
  currentOffset = Math.min(5, currentOffset + 0.1);
  updateDisplay(currentOffset);
  applyOffset();
  saveState();
};
offsetSlider.oninput = (e) => {
  currentOffset = parseFloat(e.target.value);
  updateDisplay(currentOffset);
  applyOffset();
};
offsetSlider.onchange = saveState;

resetBtn.onclick = () => {
  currentOffset = 0;
  updateDisplay(currentOffset);
  applyOffset();
  saveState();
};

autoApplyChk.onchange = saveState;

loadState().then(() => {
  // Apply immediately when popup opens
  applyOffset();
});

