const REPO = 'jimmy8646/linkedcare-control-sheet';
const FILES = ['sheet/rows.js', 'sheet/overlay.js'];

async function fetchText(url) {
  const response = await fetch(url, {
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
}

async function fetchLatest(cached) {
  // raw 的分支網址有幾分鐘快取，而且兩個檔案可能拿到不同版本，所以先查 commit 再用它的固定網址抓
  // 不用 api.github.com 查：沒登入時同一個 IP 每小時只能查 60 次
  const refs = await fetchText(`https://github.com/${REPO}/info/refs?service=git-upload-pack`);
  const [, sha] = refs.match(/([0-9a-f]{40}) refs\/heads\/main$/m);
  if (cached?.sha === sha) return cached;
  const sources = await Promise.all(
    FILES.map((file) => fetchText(`https://raw.githubusercontent.com/${REPO}/${sha}/${file}`)),
  );
  return { sha, sources };
}

async function resolveBundle() {
  const { bundle: cached } = await chrome.storage.local.get('bundle');
  try {
    const latest = await fetchLatest(cached);
    if (latest !== cached) await chrome.storage.local.set({ bundle: latest });
    return latest;
  } catch (error) {
    if (!cached) throw error;
    console.warn('[控場表] 抓不到最新版，改用上次的版本', error);
    return cached;
  }
}

function showProblem(tabId, title) {
  chrome.action.setBadgeText({ tabId, text: '!' });
  chrome.action.setTitle({ tabId, title });
}

async function run({ tab, documentId }) {
  if (!chrome.userScripts) {
    showProblem(tab.id, '控場表：請到套件的詳細資料打開「允許使用者指令碼」，再重新整理頁面');
    return;
  }
  try {
    const { sources } = await resolveBundle();
    await chrome.userScripts.execute({
      target: { tabId: tab.id, documentIds: [documentId] },
      world: 'MAIN',
      js: sources.map((code) => ({ code })),
    });
    chrome.action.setBadgeText({ tabId: tab.id, text: '' });
    chrome.action.setTitle({ tabId: tab.id, title: chrome.runtime.getManifest().name });
  } catch (error) {
    console.error('[控場表]', error);
    showProblem(tab.id, `控場表載入失敗：${error.message}`);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  run(sender).then(() => sendResponse());
  return true;
});
