const fs = require('fs');
const path = require('path');

// Common utility exports to check
const utilExports = {
  '../utils/format.js': ['escapeHtml', 'formatRupiah', 'formatTanggal', 'formatWaktuRelatif', 'formatQty', 'formatAngka', 'parseNumber', 'formatPersen', 'potongTeks', 'formatHpIndonesia', 'formatSkuLabel'],
  '../utils/ui.js': ['ICONS', 'showToast', 'showConfirm', 'showModal', 'closeModal', 'showLoading', 'closeLoading', 'showPrompt'],
  '../utils/dom.js': ['$', '$$', 'on', 'renderSkeleton', 'renderEmpty', 'renderError'],
  '../utils/barcode.js': ['generateBarcodeSvg', 'validateBarcode'],
  '../api.js': ['apiCall', 'checkHealth'],
  '../state.js': ['store']
};

const allUtilNames = Object.values(utilExports).flat();

let hasErr = false;

function checkDuplicateFunctions(fullPath, content) {
  const fnMap = new Map();
  content.split('\n').forEach((line, idx) => {
    const m = line.match(/^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/);
    if (m) {
      const name = m[1];
      if (!fnMap.has(name)) fnMap.set(name, []);
      fnMap.get(name).push(idx + 1);
    }
  });
  for (const [name, locs] of fnMap.entries()) {
    if (locs.length > 1) {
      console.error(`❌ Duplicate function in ${fullPath}: "${name}" declared ${locs.length}x at lines ${locs.join(', ')}`);
      hasErr = true;
    }
  }
}

function checkFile(fullPath) {
  const content = fs.readFileSync(fullPath, 'utf8');
  checkDuplicateFunctions(fullPath, content);

  // Find all identifiers imported
  const imported = new Set();
  const importRegex = /import\s+(?:\{([^}]+)\}|\*\s+as\s+(\w+)|(\w+))\s+from/g;
  let m;
  while ((m = importRegex.exec(content)) !== null) {
    if (m[1]) {
      m[1].split(',').forEach(s => {
        const name = s.trim().split(/\s+as\s+/)[0];
        if (name) imported.add(name);
      });
    }
    if (m[2]) imported.add(m[2]);
    if (m[3]) imported.add(m[3]);
  }

  // Check if any util function is called/used without being imported or declared locally
  allUtilNames.forEach(fn => {
    const usageRegex = new RegExp('(?<![.\\w$])\\b' + fn + '\\s*(?:\\(|[),.;}\\s])', 'g');
    if (usageRegex.test(content)) {
      // Is it declared locally?
      const localDecl = new RegExp('(?:function|const|let|var|class)\\s+' + fn + '\\b');
      if (!imported.has(fn) && !localDecl.test(content)) {
        console.error(`❌ Undefined identifier in ${fullPath}: "${fn}" is used but NOT imported or declared!`);
        hasErr = true;
      }
    }
  });
}

function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) {
      if (!p.includes('utils')) walk(p);
    } else if (p.endsWith('.js') && !p.includes('config.example.js')) {
      checkFile(p);
    }
  }
}

walk('frontend/js/modules');
for (const pubFile of ['frontend/js/promo.js', 'frontend/js/katalog-publik.js', 'frontend/js/app.js']) {
  if (fs.existsSync(pubFile)) checkFile(pubFile);
}
if (hasErr) process.exit(1);
console.log('Done scanning frontend/js/modules + public entrypoints (0 issues)!');

