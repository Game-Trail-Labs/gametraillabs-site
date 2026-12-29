'use strict';

// Local demo only. Train a small logistic classifier once on synthetic phrases.
// Each example labels the dollar amount that follows the words, not the SKU.
const pricing = (() => {
  const catalog = new Map([
    ['WM-42', ['TV wall mount', 6000]],
    ['CB-10', ['HDMI cable', 1800]],
    ['SB-20', ['Soundbar bracket', 8000]],
    ['PL-08', ['Wall plate', 1000]]
  ]);
  const samples = [
    'WM-42 is now $64, up from $60.\nCB-10 was $18, now $16.50.\nSB-20 moves from $80 to $104.\nHX-99 is $32 each.',
    'PL-08 drops to $9.50.\nSB-20 is still $80.\nWM-42 was $60, now $65.\nCB-10 is $14 or $17 depending on stock.',
    'WM-42 is now $55, previously $60.\nPL-08 was $10, now $12.\nCB-10 stays at $18.\nSB-20 price pending.'
  ];
  const training = [
    ['now', 'is now', 'new', 'new price', 'now costs', 'price is', 'is', 'at', 'to',
     'price', 'cost', 'costs', 'is still', 'adjusted to', 'down to', 'up to', 'drops to',
     'goes to', 'will be', 'now at', 'current', 'current price', 'updated price', 'each'],
    ['was', 'old', 'old price', 'had been', 'previously', 'previous', 'previous price',
     'formerly', 'from', 'down from', 'up from', 'moves from', 'used to be', 'prior',
     'prior price', 'instead of', 'originally', 'last price', 'original price', 'was at',
     'shipping', 'discount', 'save', 'fee', 'by', 'or']
  ];
  const features = phrase => {
    const words = phrase.toLowerCase().match(/[a-z]+/g) || [];
    return ['bias', 'last=' + words.at(-1), ...words.slice(-3).map(w => 'word=' + w)];
  };
  const weights = new Map();
  const predict = keys => 1 / (1 + Math.exp(-keys.reduce((v,k) => v + (weights.get(k) || 0), 0)));
  const examples = training.flatMap((group,i) => group.map(text => [features(text), 1-i]));
  for (let epoch = 0; epoch < 70; epoch++) {
    for (const [keys,target] of examples) {
      const delta = 0.18 * (target - predict(keys));
      for (const key of keys) weights.set(key, (weights.get(key) || 0) + delta);
    }
  }

  function price(text) {
    const amounts = [...text.matchAll(/\$\s*(\d{1,5})(?:\.(\d{1,2}))?(?![\w]|[.,]\d)/g)];
    if (!amounts.length || amounts.length > 2 || amounts.length !== text.split('$').length-1 ||
        /\b(?:or|pending|maybe|not|ignore|if|pack|box|case|bulk|dozen|tax|discount|fee|shipping|cancel|hold|no change|off|unless|per set)\b|[-−]\s*\$|\?|(\d)\s*[-–/]\s*\$/.test(text)) return null;
    const cents = amounts.map(m => Number(m[1])*100 + Number((m[2] || '').padEnd(2,'0')));
    if (cents.some(n => n <= 0)) return null;
    const scores = amounts.map((m,i) => {
      const start = i ? amounts[0].index + amounts[0][0].length : 0;
      const phrase = text.slice(start,m.index);
      // A standalone SKU / dollar amount pair is already structured.
      if (amounts.length === 1 && !/[a-z]/.test(phrase)) return 1;
      return predict(features(phrase));
    });
    const hit = scores.findIndex(score => score > 0.75);
    if (hit < 0 || scores.some((score,i) => i !== hit && score > 0.25)) return null;
    return {next:cents[hit], previous:cents[1-hit]};
  }

  function analyze(email) {
    const lines = email.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const codes = lines.map(s => s.toUpperCase().match(/\b[A-Z]{2}-\d{2}\b/g) || []);
    return lines.map((line,i) => {
      const [sku] = codes[i];
      const [name, old] = catalog.get(sku) || ['Unknown item', null];
      const row = {sku:sku || 'Line ' + (i+1),name,old,next:null,eligible:false};
      const hold = reason => ({...row,reason});
      if (codes[i].length !== 1) return hold('Use one product code');
      if (codes.some((list,j) => j !== i && list.includes(sku))) return hold('Duplicate code');
      const result = price(line.toLowerCase().replace(sku.toLowerCase(), ''));
      if (!result) return hold('Check wording or price');
      row.next = result.next;
      if (!old) return hold('Unknown code');
      if (result.previous !== undefined && result.previous !== old) return hold('Old price mismatch');
      if (old === row.next) return hold('Unchanged');
      const diff = row.next - old;
      const flagged = Math.abs(diff)*10 >= old;
      const percent = (Math.abs(diff)*100/old).toLocaleString('en-US',{maximumFractionDigits:2});
      return {...row,eligible:true,flagged,reason:(diff > 0 ? '+' : '−') + percent + '%'};
    });
  }
  return {samples,analyze};
})();
if (typeof module !== 'undefined') module.exports = pricing;
