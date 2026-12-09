(() => {
  if (window.self !== window.top && window.name === 'oq-main-split-frame') return;

  const existing = document.getElementById('oq-split-root');
  if (existing) {
    const drawer = document.getElementById('oq-ai-drawer');
    const resizer = document.getElementById('oq-drawer-resizer');
    const reopen = document.getElementById('oq-reopen-btn');
    const hidden = drawer.style.display === 'none';
    drawer.style.display = hidden ? 'block' : 'none';
    resizer.style.display = hidden ? 'block' : 'none';
    if (reopen) reopen.style.display = hidden ? 'none' : 'inline-flex';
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

  const baseUrl = ['https://', 'openheatpumps', '.nl'].join('');
  const aiFrame = document.createElement('iframe');
  aiFrame.src = baseUrl + '/?embed=1&ext_v=0.3.0';
  aiFrame.style.cssText = 'width:100%;height:100%;border:0';

  aside.appendChild(aiFrame);
  splitRoot.appendChild(oqFrame);
  splitRoot.appendChild(resizer);
  splitRoot.appendChild(aside);

  const reopenBtn = document.createElement('button');
  reopenBtn.id = 'oq-reopen-btn';
  reopenBtn.type = 'button';
  reopenBtn.textContent = '✨ OpenQuatt AI';
  reopenBtn.title = 'Open het OpenQuatt AI-zijpaneel';
  reopenBtn.style.cssText = 'position:fixed;top:12px;right:16px;z-index:2147483647;display:none;align-items:center;gap:6px;background:#ea580c;color:#ffffff;border:1px solid #f97316;border-radius:9999px;padding:7px 14px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;box-shadow:0 8px 20px rgba(0,0,0,0.45);cursor:pointer';
  reopenBtn.onmouseenter = () => { reopenBtn.style.background = '#f97316'; };
  reopenBtn.onmouseleave = () => { reopenBtn.style.background = '#ea580c'; };

  const setDrawerOpen = (open) => {
    aside.style.display = open ? 'block' : 'none';
    resizer.style.display = open ? 'block' : 'none';
    reopenBtn.style.display = open ? 'none' : 'inline-flex';
  };

  reopenBtn.onclick = () => setDrawerOpen(true);

  document.documentElement.style.overflow = 'hidden';
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  document.body.appendChild(splitRoot);
  document.body.appendChild(reopenBtn);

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

  const fetchLog = async (mins = 15) => {
    try {
      const url = mins > 0 ? `/openquatt/debug-recording/download?last_minutes=${mins}` : '/openquatt/debug-recording/download';
      const res = await fetch(url);
      if (res.ok) {
        const logData = await res.json();
        aiFrame.contentWindow.postMessage({ type: 'OQ_LOGDATA', logData, requestedMinutes: mins }, baseUrl);
      }
    } catch (_) {}
  };

  window.addEventListener('message', async (e) => {
    if (e.data?.type === 'OQ_CLOSE_DRAWER') {
      setDrawerOpen(false);
    } else if (e.data?.type === 'OQ_EMBED_READY') {
      await fetchLog(15);
    } else if (e.data?.type === 'OQ_REQUEST_LOG') {
      await fetchLog(Number(e.data.minutes ?? 15));
    } else if (e.data?.type === 'OQ_NAVIGATE' && e.data.href) {
      try {
        const u = new URL(e.data.href);
        oqFrame.contentWindow?.history.pushState({}, '', u.search);
        oqFrame.contentWindow?.dispatchEvent(new PopStateEvent('popstate'));
      } catch (_) {}
    }
  });
})();

