(() => {
  // Voorkom dubbele uitvoering binnen het linker OpenQuatt-iframe zelf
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

  let drawerWidth = 440;
  const currentUrl = window.location.href;

  // Maak een schone split-screen container over het volledige scherm
  const splitRoot = document.createElement('div');
  splitRoot.id = 'oq-split-root';
  splitRoot.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:flex;overflow:hidden;z-index:999999;background:#030712';

  // Links: de echte openquatt.local pagina in een meeschalend iframe
  const oqFrame = document.createElement('iframe');
  oqFrame.name = 'oq-main-split-frame';
  oqFrame.src = currentUrl;
  oqFrame.style.cssText = 'flex:1;min-width:0;height:100%;border:0;background:#ffffff';

  // Midden: de versleepbare scheidingslijn
  let isResizing = false;
  const resizer = document.createElement('div');
  resizer.id = 'oq-drawer-resizer';
  resizer.title = 'Sleep om breedte aan te passen';
  resizer.style.cssText = 'width:6px;height:100%;cursor:ew-resize;background:#1f2937;flex-shrink:0;transition:background 0.15s;position:relative;z-index:1000001';
  resizer.onmouseenter = () => { resizer.style.background = '#f97316'; };
  resizer.onmouseleave = () => { if (!isResizing) resizer.style.background = '#1f2937'; };

  // Rechts: het OpenHeatPumps AI zijpaneel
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
  aiFrame.src = baseUrl + '/?embed=1';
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

  // Sleep-functionaliteit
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
      drawerWidth = newWidth;
      aside.style.width = drawerWidth + 'px';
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

  // Communicatie tussen OpenQuatt en AI zijpaneel
  window.addEventListener('message', async (e) => {
    if (e.data?.type === 'OQ_EMBED_READY') {
      try {
        const res = await fetch('/openquatt/debug-recording/download?last_minutes=15');
        if (res.ok) {
          const logData = await res.json();
          aiFrame.contentWindow.postMessage({ type: 'OQ_LOGDATA', logData }, baseUrl);
          return;
        }
      } catch (_) {}
      console.warn('Kon live logdata niet automatisch ophalen van openquatt.local.');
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
