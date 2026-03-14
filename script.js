/* ─────────────────────────────────────────────────────────────
   script.js  —  YT Downloader Frontend Logic
   Sends a POST to /download on the Python backend.
   Expected JSON payload:  { url, format, quality }
   Expected JSON response: { success, message, filename? }
───────────────────────────────────────────────────────────── */

const API_ENDPOINT = '/download';   // streams directly to the browser — no server-side save

/* ─── Element refs ── */
const urlInput      = document.getElementById('url-input');
const pasteBtn      = document.getElementById('paste-btn');
const downloadBtn   = document.getElementById('download-btn');
const btnContent    = document.getElementById('btn-content');
const btnLoader     = document.getElementById('btn-loader');
const statusArea    = document.getElementById('status-area');
const formatToggle  = document.getElementById('format-toggle');
const qualityGroup  = document.getElementById('quality-group');
const qualitySelect = document.getElementById('quality-select');

/* ─── Format toggle ── */
let selectedFormat = 'video';

formatToggle.addEventListener('click', e => {
  const btn = e.target.closest('.toggle-btn');
  if (!btn) return;

  document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  selectedFormat = btn.dataset.value;

  // Hide quality selector when audio-only is selected
  qualityGroup.style.display = selectedFormat === 'audio' ? 'none' : '';
});

/* ─── Paste button ── */
pasteBtn.addEventListener('click', async () => {
  try {
    if (!navigator.clipboard?.readText) return;
    const text = await navigator.clipboard.readText();
    urlInput.value = text.trim();
    urlInput.focus();
    urlInput.dispatchEvent(new Event('input'));
    flashBtn(pasteBtn);
  } catch (_) {
    // Clipboard access denied — user can paste manually
  }
});

function flashBtn(btn) {
  btn.style.transform = 'scale(0.88)';
  setTimeout(() => (btn.style.transform = ''), 180);
}

/* ─── URL live validation (very light) ── */
urlInput.addEventListener('input', () => {
  if (statusArea.dataset.type === 'error') hideStatus();
});

/* ─── Download button ── */
downloadBtn.addEventListener('click', handleDownload);
urlInput.addEventListener('keydown', e => e.key === 'Enter' && handleDownload());

async function handleDownload() {
  const url = urlInput.value.trim();

  if (!url) {
    showStatus('error', 'No URL provided', 'Please paste a YouTube video link above.');
    urlInput.focus();
    return;
  }

  if (!isValidYouTubeUrl(url)) {
    showStatus('error', 'Invalid URL', 'Only YouTube links are supported (youtube.com or youtu.be).');
    urlInput.focus();
    return;
  }

  setLoading(true);
  showStatus('info', 'Processing…', 'This may take a minute — fetching and encoding your video.', true);

  const payload = {
    url,
    format:  selectedFormat,
    quality: selectedFormat === 'video' ? qualitySelect.value : 'best',
  };

  try {
    const res = await fetch(API_ENDPOINT, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload),
    });

    if (res.ok) {
      // Response is a raw file stream — convert to a Blob and trigger download
      const blob = await res.blob();

      // Read the filename from the Content-Disposition header
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const nameMatch   = disposition.match(/filename="([^"]+)"/);
      const filename    = nameMatch ? nameMatch[1] : 'video.mp4';

      // Read the human-readable title from our custom header (URL-encoded on the server)
      const rawTitle = res.headers.get('X-Video-Title') ?? '';
      const title = rawTitle ? decodeURIComponent(rawTitle) : filename;

      // Create a temporary anchor, click it silently, then clean up
      const objectUrl = URL.createObjectURL(blob);
      const anchor    = document.createElement('a');
      anchor.href     = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      showStatus('success', 'Download complete!', `"${title}" is being saved by your browser.`);
    } else {
      // Error responses are JSON: { success: false, message: "..." }
      const data = await res.json().catch(() => ({ message: `Server error ${res.status}.` }));
      showStatus('error', 'Download failed', data.message ?? `Server returned status ${res.status}.`);
    }
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      showStatus('error', 'Cannot reach server', 'Make sure the Python backend is running on the expected port.');
    } else {
      showStatus('error', 'Unexpected error', err.message);
    }
  } finally {
    setLoading(false);
  }
}

/* ─── Helpers ── */
function isValidYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return (
      /^(www\.)?(youtube\.com|youtu\.be)$/.test(u.hostname) ||
      /youtu\.be/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

function setLoading(loading) {
  downloadBtn.disabled = loading;
  btnContent.hidden    = loading;
  btnLoader.hidden     = !loading;
}

function showStatus(type, title, sub, withProgress = false) {
  const icons = {
    success: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    error:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    info:    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
  };

  const progressHtml = withProgress
    ? `<div class="progress-wrap"><div class="progress-bar animate" id="progress-bar"></div></div>`
    : '';

  statusArea.className   = `status-area ${type}`;
  statusArea.dataset.type = type;
  statusArea.hidden      = false;
  statusArea.innerHTML   = `
    <div class="status-row">
      <span class="status-icon">${icons[type]}</span>
      <div class="status-body">
        <span class="status-title">${title}</span>
        <span class="status-sub">${sub}</span>
      </div>
    </div>
    ${progressHtml}
  `;
}

function hideStatus() {
  statusArea.hidden = true;
  statusArea.dataset.type = '';
}