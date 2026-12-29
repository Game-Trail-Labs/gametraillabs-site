'use strict';

// A small, in-browser nearest-neighbor classifier. Only the service label is
// inferred. Contact details come from the supplied text, never from training.
const leads = (() => {
  const samples = [
    {
      label:'TV mounting',
      text:'Hi, I’m Maya Chen. Can you give me a quote to mount a 65-inch TV above our fireplace? Friday afternoon works best. You can text me at (210) 555-0142.',
      hint:'Try removing “Friday afternoon” to see the reply ask about timing.'
    },
    {
      label:'Cleaning',
      text:'This is Jordan Lee. We’re moving out of a three-bedroom house next week. How much would a deep clean cost? Email jordan@example.com.',
      hint:'Try deleting the email address to see what stops the reply.'
    },
    {
      label:'Lawn care',
      text:'My name is Sam Ortiz. Do you offer weekly lawn mowing and edging? I’d like to start on Monday morning.',
      hint:'Try adding “Call me at 512-555-0136” to complete the lead.'
    },
    {
      label:'Team training',
      text:'Hi, I’m Alex Lee. Can you run a software training session for our new hires next week? Email alex@example.com.',
      hint:'Change “next week” to “Tuesday morning” and check the draft.'
    },
    {
      label:'Event catering',
      text:'This is Casey Park. Could you cater our conference on Friday? My email is casey@example.com.',
      hint:'Try adding a phone number to see how conflicting contact options are handled.'
    }
  ];

  // Synthetic, labeled messages. Term weights downweight shared words.
  const categories = [
    ['Team training', 'software training|staff workshop|team training|employee workshop|onboarding session|training session',
      'How many people will attend, and which topics should the session cover?'],
    ['Event catering', 'cater our conference|event catering|office lunch|catering|cater an event',
      'How many guests are you expecting, and are there any dietary restrictions?'],
    ['TV mounting', 'mount a tv on the wall|television installation|hang my television above the fireplace|tv wall bracket mounting|install a flat screen tv|mounting a television',
      'Could you send a photo of the wall and let us know if you already have a mount?'],
    ['Cleaning', 'clean my house|deep cleaning|housekeeping services|move out cleaning|home cleaner|clean an apartment|maid service',
      'How many bathrooms are there, and roughly how many square feet should we include?'],
    ['Lawn care', 'mow my lawn|yard work|lawn mowing|mowing and edging|grass cutting|landscaping and yard maintenance|cut the grass',
      'How large is the yard, and is there a gate we’ll need to get through?'],
    ['Plumbing', 'fix a leaky faucet|sink leak|plumbing repair|dripping tap|clogged drain|toilet leaking|plumber for a leaking pipe|broken pipe|burst pipe',
      'Could you describe where the problem is and send a photo if you have one?']
  ];
  const tokens = text => new Set((text.toLowerCase().match(/[a-z]+/g) || [])
    .filter(w => !/^(a|my|the|on|and|an|for|is|in|to|above|out|of|me|i|we|this|can|you|at|do|our|it|with|work|service|services|repair|maintenance|install|installation|fix|already)$/.test(w)));
  const documents = categories.flatMap(([service,phrases,question]) =>
    phrases.split('|').map(p => ({service,question,words:tokens(p)})));
  const weights = new Map();
  for (const words of documents.map(d => d.words)) {
    for (const w of words) weights.set(w,(weights.get(w)||0)+1);
  }
  for (const [word,n] of weights) weights.set(word,Math.log(1+documents.length/n)**2);

  function classify(text) {
    const words = tokens(text);
    const scores = new Map();
    for (const doc of documents) {
      let overlap = 0, total = 0;
      for (const w of doc.words) {
        total += weights.get(w);
        if (words.has(w)) overlap += weights.get(w);
      }
      const score = overlap/total;
      if (score > (scores.get(doc.service)?.score || 0)) scores.set(doc.service,{...doc,score});
    }
    const [first,second] = [...scores.values()].sort((a,b) => b.score-a.score);
    if (!first || first.score < 0.45 || second?.score >= 0.45 ||
        /\b(?:not|cancel|don't|don’t|no longer|instead of|do not)\b/i.test(text)) return null;
    return first;
  }

  const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi;
  const phone = /(?<!\d)(?:\+?1[. -]?)?(?:\(\d{3}\)|\d{3})[. -]?\d{3}[. -]?\d{4}(?!\d)/g;
  const timing = /\b(?:(?:this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend)|today|tomorrow|next week|this week)(?: (?:morning|afternoon|evening|night|at \d{1,2}(?::\d{2})? ?(?:am|pm)))?\b/gi;
  const nameStart = /\b(?:my name is|i am|i['’]m|this is)\s+/i;
  function getName(text) {
    const intro = nameStart.exec(text);
    if (!intro) return '';
    const rest = text.slice(intro.index + intro[0].length);
    const name = rest.match(/^\p{Lu}[\p{L}’'-]+(?:[ \t]+\p{Lu}[\p{L}’'-]+){0,2}/u)?.[0] || '';
    return /^(?:Looking|Interested|Available|Moving|Trying|Calling|Free|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|TV)\b/i.test(name) ? '' : name;
  }

  function analyze(source) {
    const text = source.trim();
    const contacts = [...new Set([...(text.match(email)||[]),...(text.match(phone)||[])])];
    const body = text.replace(email,' ').replace(phone,' ');
    const name = getName(body);
    const service = classify(body.replace(name,''));
    const times = body.match(timing) || [];
    const when = times.length === 1 && !/\b(?:not|except|unavailable|can't|can’t|after|before|until|avoid)\b/i.test(body)
      ? times[0] : '';
    const needsReview = !service || /\b(?:do not contact|stop|unsubscribe|don't contact|don’t contact)\b/i.test(body);
    const contact = contacts.join(' · ');
    const greeting = name ? 'Hi ' + name.split(' ')[0] + ',' : 'Hi,';
    const hasMount = /\b(?:have|own|bought|purchased) (?:my own |a |the )?(?:wall )?(?:mount|bracket)\b/i.test(body);
    const question = service?.service === 'TV mounting' && hasMount ?
      'Could you send a photo of the wall and the model of your mount?' : service?.question;
    const schedule = when ? 'We’ll check availability for ' + when + '.' : 'What day and time work best for you?';
    const draft = text && !needsReview ? [greeting, 'thanks for reaching out!',schedule,question].join(' ') : '';
    const status = !text ? 'Enter a sample inquiry to start.' :
      needsReview ? 'Review the request manually before drafting a reply.' :
      !contact ? 'Add an email or phone number to the inquiry to continue.' :
      contacts.length > 1 ? 'Choose one contact method in the inquiry to continue.' :
      'Review the draft before approval. Nothing will be sent.';
    return {name,contact,when,service:service?.service || '',draft,status,
      canApprove:Boolean(draft && contacts.length===1)};
  }

  return {samples,analyze};
})();
if (typeof module !== 'undefined') module.exports = leads;
