browser.runtime.onMessage.addListener(async (msg) => {
  if (msg?.type === "GET_ACTIVE_TAB_ID") {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab?.id;
  }
});

