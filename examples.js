'use strict';

// Each preset points directly to its sample answer and source.
const examples = (() => {
  const policies = {
    returns: {
      source: 'Returns guide · § 2.1',
      excerpt: 'Open-box returns require the receipt, all accessories and the original packaging. Requests must arrive within 30 days of delivery.',
      answer: 'Yes, you can return an opened item within 30 days of delivery. Bring the receipt, accessories and original packaging.'
    },
    shipping: {
      source: 'Dispatch handbook · § 4.3',
      excerpt: 'The shift lead must approve each expedited shipment. Above $100 in extra freight charges, the operations manager must also sign off.',
      answer: 'Ask the shift lead first. If rush shipping adds more than $100, you also need approval from the operations manager.'
    },
    warranty: {
      source: 'Product support guide · § 1.2',
      excerpt: 'Manufacturing defects are covered for one year from purchase. Proof of purchase is required. Accidental damage is excluded.',
      answer: 'The warranty covers manufacturing defects for one year from purchase. Keep the receipt. Accidental damage is excluded.'
    }
  };
  function plan(units) {
    if (!Number.isInteger(units) || units < 1 || units > 20) throw new RangeError('Invalid order');
    const short = Math.max(0,units - 14);
    const austin = Math.min(units,8);
    return {short, austin, dallas: Math.min(units-austin,6), amount:units*80};
  }
  function tasks(role,location) {
    const access = {sales:'CRM',design:'design workspace',finance:'billing system'}[role];
    return ['HR · Prepare the welcome packet',
      location === 'remote' ? 'IT · Ship a laptop to Riley' : 'IT · Set up a desk and laptop',
      'Manager · Schedule a first-day check-in',
      'IT · Request ' + access + ' access'];
  }
  const sales = {
    online:[12400,15300,19200],retail:[18200,17700,15100],wholesale:[9400,12200,13400]
  };
  function report(channel) {
    const values = channel === 'all' ? [0,1,2].map(i =>
      Object.values(sales).reduce((n,series) => n+series[i],0)) : sales[channel];
    const change = values[2]-values[0];
    return { values, change, percent:Math.round(Math.abs(change)*1000/values[0])/10,
      total:values.reduce((a,b) => a+b,0) };
  }
  return {policies,plan,tasks,report};
})();
if (typeof module !== 'undefined') module.exports = examples;
