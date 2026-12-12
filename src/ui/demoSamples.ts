export interface DemoSample {
  id: string;
  label: string;
  text: string;
}

export const DEMO_SAMPLES: DemoSample[] = [
  {
    id: 'sample-1',
    label: '1. Vague website request',
    text: 'Build a modern website quickly.',
  },
  {
    id: 'sample-2',
    label: '2. Marketplace comparison + ASAP',
    text: 'I need a simple online store like Amazon, ASAP.',
  },
  {
    id: 'sample-3',
    label: '3. Concrete bakery site',
    text: "Hi! We want a 3-page site for our bakery, launch by 15 January. I'll send the photos and text.",
  },
  {
    id: 'sample-4',
    label: '4. Multi-message chat',
    text: [
      'Client [10:01]: Hey, we need a landing page for our product launch',
      'Client [10:02]: Actually make it a full website with a blog',
      'Client [10:03]: Needs to look professional and modern',
      'Client [10:04]: Can we also add a contact form?',
      'Client [10:05]: Need it quickly, ideally responsive too',
    ].join('\n'),
  },
  {
    id: 'sample-5',
    label: '5. Mixed-language (Tanglish + English)',
    text: 'website venum, modern ah irukanum',
  },
  {
    id: 'sample-6',
    label: '6. Whitespace, emoji, and URLs',
    text: '  Hey!!   Check https://example.com/modern-design 🚀   We want a   website   with a dashboard 📊   ',
  },
  {
    id: 'sample-7',
    label: '7. No risk words',
    text: 'Add a contact form to the existing site',
  },
  {
    id: 'sample-8',
    label: '8. Very short input',
    text: 'website',
  },
];

export const DEMO_REPLY_SAMPLES: DemoSample[] = [
  {
    id: 'reply-deflected',
    label: 'Deflected: "ASAP, you decide."',
    text: 'ASAP, you decide.',
  },
  {
    id: 'reply-concrete',
    label: 'Concrete: dates, pages, content owner',
    text: "By 20 February. Pages: home, about, contact. I'll send the content.",
  },
  {
    id: 'reply-done',
    label: 'Complete: Definition of done',
    text: 'Done when all pages are published and approved by the owner.',
  },
  {
    id: 'reply-conflict',
    label: 'Conflict: "Actually 8 pages, not 3."',
    text: 'Actually 8 pages, not 3.',
  },
];
