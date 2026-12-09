(() => {
  if (window.self !== window.top && window.name === 'oq-main-split-frame') return;

  const existing = document.getElementById('oq-split-root');
  if (existing) {
    const drawer = document.getElementById('oq-ai-drawer');
    const resizer = document.getElementById('oq-drawer-resizer');
    const hidden = drawer.style.display === 'none';
    drawer.style.display = hidden ? 'block' : 'none';
    resizer.style.display = hidden ? 'block' : 'none';
    return;
  }

  const STORAGE_KEY = 'oq_sideframe_width_v1';
  const savedWidth = parseInt(localStorage.getItem(STORAGE_KEY), 10);
  let drawerWidth = (savedWidth >= 300 && savedWidth <= window.innerWidth - 250) ? savedWidth : 440;
  const currentUrl = window.location.href;

  const splitRoot = document.createElement('div');
  splitRoot.id = 'oq-split-root';
  splitRoot.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:flex;overflow:hidden;z-index:999999;background:#030712';

  const oqFrame = document.createElement('iframe');
  oqFrame.name = 'oq-main-split-frame';
  oqFrame.src = currentUrl;
  oqFrame.style.cssText = 'flex:1;min-width:0;height:100%;border:0;background:#ffffff';

  let isResizing = false;
  const resizer = document.createElement('div');
  resizer.id = 'oq-drawer-resizer';
  resizer.title = 'Sleep om breedte aan te passen';
  resizer.style.cssText = 'width:6px;height:100%;cursor:ew-resize;background:#1f2937;flex-shrink:0;transition:background 0.15s;position:relative;z-index:1000001';
  resizer.onmouseenter = () => { resizer.style.background = '#f97316'; };
  resizer.onmouseleave = () => { if (!isResizing) resizer.style.background = '#1f2937'; };

  const aside = document.createElement('aside');
  aside.id = 'oq-ai-drawer';
  aside.style.cssText = `width:${drawerWidth}px;max-width:100vw;height:100%;flex-shrink:0;background:#030712;position:relative`;

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.title = 'Sluit AI zijpaneel';
  closeBtn.style.cssText = 'position:absolute;top:6px;right:10px;z-index:1000002;background:#1f2937;color:#d1d5db;border:1px solid #374151;border-radius:4px;padding:2px 7px;font-size:12px;cursor:pointer';
  closeBtn.onclick = () => {
    aside.style.display = 'none';
    resizer.style.display = 'none';
  };

  const baseUrl = ['https://', 'openheatpumps', '.nl'].join('');
  const aiFrame = document.createElement('iframe');
  aiFrame.src = baseUrl + '/?embed=1&ext_v=0.2.6';
  aiFrame.style.cssText = 'width:100%;height:100%;border:0';

  aside.appendChild(closeBtn);
  aside.appendChild(aiFrame);
  splitRoot.appendChild(oqFrame);
  splitRoot.appendChild(resizer);
  splitRoot.appendChild(aside);

  document.documentElement.style.overflow = 'hidden';
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  document.body.appendChild(splitRoot);

  resizer.addEventListener('mousedown', (e) => {
    e.preventDefault();
    isResizing = true;
    resizer.style.background = '#f97316';
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
    oqFrame.style.pointerEvents = 'none';
    aiFrame.style.pointerEvents = 'none';
  });

  window.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    const newWidth = window.innerWidth - e.clientX;
    if (newWidth >= 300 && newWidth <= window.innerWidth - 250) {
      drawerWidth = Math.round(newWidth);
      aside.style.width = drawerWidth + 'px';
      localStorage.setItem(STORAGE_KEY, drawerWidth);
    }
  });

  window.addEventListener('mouseup', () => {
    if (!isResizing) return;
    isResizing = false;
    resizer.style.background = '#1f2937';
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    oqFrame.style.pointerEvents = 'auto';
    aiFrame.style.pointerEvents = 'auto';
  });

  window.addEventListener('message', async (e) => {
    const fetchAndSendLog = async (mins = 15) => {
      try {
        const url = mins > 0
          ? `/openquatt/debug-recording/download?last_minutes=${mins}`
          : '/openquatt/debug-recording/download';
        const res = await fetch(url);
        if (res.ok) {
          const logData = await res.json();
          aiFrame.contentWindow.postMessage({ type: 'OQ_LOGDATA', logData, requestedMinutes: mins }, baseUrl);
          return;
        }
      } catch (_) {}
      console.warn('Kon live logdata niet automatisch ophalen van openquatt.local.');
    };

    if (e.data?.type === 'OQ_EMBED_READY') {
      await fetchAndSendLog(15);
    } else if (e.data?.type === 'OQ_REQUEST_LOG') {
      await fetchAndSendLog(Number(e.data.minutes ?? 15));
    } else if (e.data?.type === 'OQ_NAVIGATE' && e.data.href) {
      try {
        const u = new URL(e.data.href);
        const win = oqFrame.contentWindow;
        if (win) {
          win.history.pushState({}, '', u.search);
          win.dispatchEvent(new PopStateEvent('popstate'));
        }
      } catch (_) {}
    }
  });
})();

