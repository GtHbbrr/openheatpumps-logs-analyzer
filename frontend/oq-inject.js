(() => {
  const applyLayoutWidth = (widthPx) => {
    const contentWidth = widthPx > 0 ? `calc(100vw - ${widthPx}px)` : '';
    document.documentElement.style.width = contentWidth;
    document.documentElement.style.overflowX = widthPx > 0 ? 'hidden' : '';
    document.body.style.width = contentWidth;
    document.body.style.maxWidth = contentWidth;
    document.body.style.marginRight = widthPx > 0 ? `${widthPx}px` : '0';
  };

  const existing = document.getElementById('oq-ai-drawer');
  if (existing) {
    const hidden = existing.style.display === 'none';
    existing.style.display = hidden ? 'block' : 'none';
    const currentW = parseInt(existing.style.width, 10) || 440;
    applyLayoutWidth(hidden ? currentW : 0);
    return;
  }

  let drawerWidth = 440;
  document.documentElement.style.transition = 'width 0.2s ease';
  document.body.style.transition = 'width 0.2s ease, margin-right 0.2s ease';
  applyLayoutWidth(drawerWidth);

  const aside = document.createElement('aside');
  aside.id = 'oq-ai-drawer';
  aside.style.cssText = `position:fixed;top:0;right:0;width:${drawerWidth}px;max-width:100vw;height:100vh;z-index:99999;border-left:1px solid #1f2937;background:#030712;box-shadow:-8px 0 24px rgba(0,0,0,.45)`;

  let isResizing = false;
  const resizer = document.createElement('div');
  resizer.title = 'Sleep om breedte aan te passen';
  resizer.style.cssText = 'position:absolute;top:0;left:-3px;width:6px;height:100%;cursor:ew-resize;z-index:100001;background:transparent;transition:background 0.15s';
  resizer.onmouseenter = () => { resizer.style.background = '#f97316'; };
  resizer.onmouseleave = () => { if (!isResizing) resizer.style.background = 'transparent'; };

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.title = 'Sluit AI zijpaneel';
  closeBtn.style.cssText = 'position:absolute;top:6px;right:10px;z-index:100000;background:#1f2937;color:#d1d5db;border:1px solid #374151;border-radius:4px;padding:2px 7px;font-size:12px;cursor:pointer';
  closeBtn.onclick = () => {
    aside.style.display = 'none';
    applyLayoutWidth(0);
  };

  const baseUrl = ['https://', 'openheatpumps', '.nl'].join('');
  const iframe = document.createElement('iframe');
  iframe.src = baseUrl + '/?embed=1';
  iframe.style.cssText = 'width:100%;height:100%;border:0';

  aside.appendChild(resizer);
  aside.appendChild(closeBtn);
  aside.appendChild(iframe);
  document.body.appendChild(aside);

  resizer.addEventListener('mousedown', (e) => {
    e.preventDefault();
    isResizing = true;
    resizer.style.background = '#f97316';
    document.body.style.cursor = 'ew-resize';
    document.documentElement.style.transition = 'none';
    document.body.style.transition = 'none';
    document.body.style.userSelect = 'none';
    iframe.style.pointerEvents = 'none';
  });

  window.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    const newWidth = window.innerWidth - e.clientX;
    if (newWidth >= 300 && newWidth <= window.innerWidth - 250) {
      drawerWidth = newWidth;
      aside.style.width = drawerWidth + 'px';
      applyLayoutWidth(drawerWidth);
    }
  });

  window.addEventListener('mouseup', () => {
    if (!isResizing) return;
    isResizing = false;
    resizer.style.background = 'transparent';
    document.body.style.cursor = '';
    document.documentElement.style.transition = 'width 0.2s ease';
    document.body.style.transition = 'width 0.2s ease, margin-right 0.2s ease';
    document.body.style.userSelect = '';
    iframe.style.pointerEvents = 'auto';
  });

  window.addEventListener('message', async (e) => {
    if (e.data?.type === 'OQ_EMBED_READY') {
      try {
        const res = await fetch('/openquatt/debug-recording/download?last_minutes=15');
        if (res.ok) {
          const logData = await res.json();
          iframe.contentWindow.postMessage({ type: 'OQ_LOGDATA', logData }, baseUrl);
          return;
        }
      } catch (_) {}
      console.warn('Kon live logdata niet automatisch ophalen van openquatt.local.');
    } else if (e.data?.type === 'OQ_NAVIGATE' && e.data.href) {
      const u = new URL(e.data.href);
      history.pushState({}, '', u.search);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  });
})();
