/**
 * The Chrome extension shipped from the Download Extension page.
 *
 * It is generated in the browser and zipped on the fly, so the app does not need
 * to host a binary. The content script adds a floating "Import to SafeDropship"
 * button on AliExpress, 1688, Alibaba, CJ Dropshipping and DSers product pages
 * and opens the workspace importer with the current product URL pre-filled.
 */

const HOST_MATCHES = [
  'https://*.aliexpress.com/*',
  'https://*.aliexpress.us/*',
  'https://*.1688.com/*',
  'https://*.alibaba.com/*',
  'https://*.cjdropshipping.com/*',
  'https://*.dsers.com/*',
]

const manifest = {
  manifest_version: 3,
  name: 'SafeDropship — 1-Click Import',
  version: '1.0.0',
  description: 'Import products from AliExpress, 1688, Alibaba, CJ Dropshipping and DSers straight into your SafeDropship workspace.',
  permissions: ['storage', 'activeTab'],
  host_permissions: HOST_MATCHES,
  action: {
    default_popup: 'popup.html',
    default_title: 'SafeDropship Import',
  },
  content_scripts: [
    {
      matches: HOST_MATCHES,
      js: ['content.js'],
      run_at: 'document_idle',
    },
  ],
}

const contentScript = `/* SafeDropship 1-Click Import — injected on supplier product pages. */
(function () {
  if (window.__safeDropshipInjected) return;
  window.__safeDropshipInjected = true;

  var BUTTON_ID = 'safedropship-import-button';
  var COMPANY = ['aliexpress', '1688', 'alibaba', 'cjdropshipping', 'dsers'];

  function onProductPage() {
    var path = location.pathname.toLowerCase();
    if (!COMPANY.some(function (name) { return location.hostname.indexOf(name) !== -1; })) return false;
    return /(item|product|detail|offer|goods)/.test(path) || /\\d{6,}/.test(path);
  }

  function buildButton() {
    var button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.textContent = 'Import to SafeDropship';
    button.style.cssText = [
      'position:fixed', 'right:20px', 'bottom:20px', 'z-index:2147483647',
      'padding:12px 18px', 'border:0', 'border-radius:10px', 'cursor:pointer',
      'font:600 13px/1.2 -apple-system,Segoe UI,Roboto,sans-serif',
      'color:#fff', 'background:linear-gradient(135deg,#800020 0%,#1E3A8A 100%)',
      'box-shadow:0 10px 30px rgba(0,0,0,0.35)'
    ].join(';');
    button.addEventListener('click', function () {
      button.disabled = true;
      button.textContent = 'Opening SafeDropship…';
      chrome.storage.sync.get({ appUrl: 'https://safedropship.vercel.app' }, function (settings) {
        var base = String(settings.appUrl || '').replace(/\\/+$/, '');
        if (!/^https?:\\/\\//.test(base)) base = 'https://safedropship.vercel.app';
        var target = base + '/dashboard?v=import-list&importUrl=' + encodeURIComponent(location.href);
        window.open(target, '_blank', 'noopener');
        button.disabled = false;
        button.textContent = 'Import to SafeDropship';
      });
    });
    document.body.appendChild(button);
  }

  function start() {
    if (!onProductPage()) return;
    if (document.getElementById(BUTTON_ID)) return;
    buildButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }

  /* These storefronts are single-page apps, so re-check after navigation. */
  var lastHref = location.href;
  setInterval(function () {
    if (location.href === lastHref) return;
    lastHref = location.href;
    var stale = document.getElementById(BUTTON_ID);
    if (stale) stale.remove();
    start();
  }, 1500);
})();
`

const popupHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>SafeDropship Import</title>
    <style>
      :root { color-scheme: dark; }
      body {
        margin: 0; width: 320px; padding: 16px; background: #0b132b; color: #e2e8f0;
        font: 13px/1.5 -apple-system, Segoe UI, Roboto, sans-serif;
      }
      h1 { margin: 0 0 4px; font-size: 15px; }
      p { margin: 0 0 12px; color: #94a3b8; font-size: 12px; }
      label { display: block; margin: 12px 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: #94a3b8; }
      input { width: 100%; box-sizing: border-box; padding: 9px 10px; border-radius: 8px; border: 1px solid #334155; background: #111c33; color: #e2e8f0; }
      button {
        width: 100%; margin-top: 12px; padding: 11px; border: 0; border-radius: 9px; cursor: pointer;
        font-weight: 700; color: #fff; background: linear-gradient(135deg, #800020 0%, #1e3a8a 100%);
      }
      button.secondary { background: transparent; border: 1px solid #334155; color: #cbd5e1; font-weight: 600; }
      #status { margin-top: 10px; min-height: 16px; font-size: 11px; color: #34d399; }
      a { color: #f8b4b4; }
    </style>
  </head>
  <body>
    <h1>SafeDropship Import</h1>
    <p>Open a product on AliExpress, 1688, Alibaba, CJ Dropshipping or DSers, then import it in one click.</p>
    <label for="appUrl">Workspace URL</label>
    <input id="appUrl" type="url" placeholder="https://safedropship.vercel.app" />
    <button id="importTab">Import this product</button>
    <button id="save" class="secondary">Save workspace URL</button>
    <div id="status"></div>
    <script src="popup.js"></script>
  </body>
</html>
`

const popupScript = `/* SafeDropship popup: saves the workspace URL and imports the active tab. */
(function () {
  var input = document.getElementById('appUrl');
  var status = document.getElementById('status');

  chrome.storage.sync.get({ appUrl: 'https://safedropship.vercel.app' }, function (settings) {
    input.value = settings.appUrl || 'https://safedropship.vercel.app';
  });

  function baseUrl() {
    var value = String(input.value || '').trim().replace(/\\/+$/, '');
    if (!/^https?:\\/\\//.test(value)) value = 'https://safedropship.vercel.app';
    return value;
  }

  document.getElementById('save').addEventListener('click', function () {
    chrome.storage.sync.set({ appUrl: baseUrl() }, function () {
      status.textContent = 'Saved.';
      setTimeout(function () { status.textContent = ''; }, 2000);
    });
  });

  document.getElementById('importTab').addEventListener('click', function () {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      var tab = tabs && tabs[0];
      if (!tab || !tab.url) { status.textContent = 'No active page found.'; return; }
      chrome.storage.sync.set({ appUrl: baseUrl() });
              var target = baseUrl() + '/dashboard?v=import-list&importUrl=' + encodeURIComponent(tab.url);
      window.open(target, '_blank', 'noopener');
      status.textContent = 'Opened in SafeDropship.';
    });
  });
})();
`

const readme = `SafeDropship — 1-Click Import (Chrome extension)
================================================

WHAT IT DOES
  Adds a floating "Import to SafeDropship" button to product pages on
  AliExpress, 1688, Alibaba, CJ Dropshipping and DSers. Clicking it opens your
  SafeDropship workspace with that product link already in the Import by URL
  tool, which reads the title, images, price and variants and saves the product
  to your account.

INSTALL (Chrome, Edge, Brave — any Chromium browser)
  1. Unzip this archive into a folder you will keep (the browser loads the
     folder, so do not delete it afterwards).
  2. Open chrome://extensions
  3. Turn on "Developer mode" (top-right toggle).
  4. Click "Load unpacked" and select the unzipped folder.
  5. Open the extension's popup once and set your Workspace URL
     (for example https://safedropship.vercel.app), then Save.
  6. Sign in to SafeDropship in the same browser so the workspace stays signed
     in, then open any supplier product page.

NOTES
  * The extension only reads the current tab's URL. It does not read page
    content, cookies or account data.
  * The import itself happens on the SafeDropship server through
    /api/import-url, so no supplier API key is required for this flow.
  * If a storefront blocks automated reads, open the product again from the
    workspace's Import by URL tool and paste the link there.
`

export const EXTENSION_FILES: { name: string; content: string }[] = [
  { name: 'manifest.json', content: `${JSON.stringify(manifest, null, 2)}\n` },
  { name: 'content.js', content: contentScript },
  { name: 'popup.html', content: popupHtml },
  { name: 'popup.js', content: popupScript },
  { name: 'README.txt', content: readme },
]

export const INSTALL_STEPS: { title: string; detail: string }[] = [
  { title: 'Download and unzip', detail: 'Extract the archive into a permanent folder — Chrome loads the folder itself, so keep it.' },
  { title: 'Open chrome://extensions', detail: 'Paste chrome://extensions in the address bar (works in Edge and Brave too).' },
  { title: 'Enable Developer mode', detail: 'Flip the toggle in the top-right corner of the extensions page.' },
  { title: 'Load unpacked', detail: 'Click “Load unpacked” and pick the unzipped safedropship-extension folder.' },
  { title: 'Set your workspace URL', detail: 'Open the extension popup, enter your SafeDropship URL and press Save.' },
  { title: 'Import in one click', detail: 'Open any AliExpress, 1688, Alibaba, CJ or DSers product and press the floating button.' },
]

export const EXTENSION_FILE_NAMES = EXTENSION_FILES.map(file => file.name)
