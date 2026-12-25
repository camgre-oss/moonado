// Every language must have exactly the same keys and a name + headline for every type.
globalThis.document = { documentElement: {} };
const { L } = await import('../js/i18n.js'); const { TYPE_IDS } = await import('../js/data.js');
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' && !Array.isArray(v) ? keys(v, p + k + '.') : [p + k]).sort().join('\n');
let bad = 0; for (const l in L) { if (keys(L[l]) !== keys(L.en)) { bad++; const a = new Set(keys(L.en).split('\n')), b = new Set(keys(L[l]).split('\n')); console.log(l, 'missing', [...a].filter(x => !b.has(x)), 'extra', [...b].filter(x => !a.has(x))); } for (const t of TYPE_IDS) if (!L[l].t[t]?.includes('|')) { bad++; console.log(l, 'type', t); } }
console.log(bad ? 'FAIL' : 'i18n ok'); process.exit(bad ? 1 : 0);
