(() => {
  'use strict';
  const send = (op, ...args) => window.webkit.messageHandlers.optimal.postMessage({op, args});
  const ask = (op, ...args) => JSON.parse(prompt('optimal-native', JSON.stringify({op, args})) || 'null');
  window.Plan = Object.freeze({command: (op, payload) => send('plan', op, payload)});
  window.Native = Object.freeze({
    begin: (...args) => ask('begin', ...args), append: chunk => ask('append', chunk),
    cancel: () => ask('cancel'), finish: () => ask('finish'),
    finishAssist: prompt => ask('finish', '', '', prompt),
    finishQuote: (address, subject, message) => ask('finish', address, subject, message),
    saveDraft: data => ask('saveDraft', data), loadDraft: () => ask('loadDraft'),
    reference: key => send('reference', key), copyRecipients: list => ask('copy', list),
    toast: text => send('toast', text), imagesReady: () => send('ready')
  });
  // WebKit does not implement Fetch for arbitrary app-defined URL schemes.
  const fetchResource = window.fetch.bind(window);
  window.fetch = (input, options) => {
    if (typeof input === 'string' && new URL(input, location.href).href === 'optimal://studio/ice.tif') {
      const encoded = ask('sample');
      if (!encoded) return Promise.reject(Error('Ice Plum is unavailable.'));
      return Promise.resolve(new Response(Uint8Array.from(atob(encoded), x => x.charCodeAt(0))));
    }
    return fetchResource(input, options);
  };
  window.NativeCapabilities = Object.freeze({
    describe: () => JSON.stringify({version: 1, platform: 'iOS', operations: ['page'], schemas: {page: ['featureId','title','html']}, services: [], providers: [], intents: [], permissions: [], sensors: []}),
    surfaceCatalog: () => JSON.stringify({dom: window.__yhwhSurface?.describe(false) || []}),
    request: (token, raw) => send('capability', token, raw),
    setSurfaceRules: raw => {
      const rules = JSON.parse(raw).flatMap(x => x.rules);
      if (rules.some(rule => rule.kind !== 'dom')) return false;
      window.__yhwhSurface?.set(rules);
      return true;
    },
    openSuiteUpdates: () => send('updates')
  });
  window.FolderStream = Object.freeze({pick: (id, glob) => send('folder', id, glob), open: (id, key) => send('openFile', id, key), cancel: id => send('cancelFolder', id)});
  window.DeviceTools = Object.freeze({request: (id, action, text, name) => send('tool', id, action, text, name)});
})();
