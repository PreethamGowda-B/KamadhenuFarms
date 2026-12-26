import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import ConsentChoice from '../src/components/ConsentChoice';

it('shows advertising allowed while analytics is still undecided', ()=>{
  const onChoose = () => {};
  const advertising = renderToStaticMarkup(createElement(ConsentChoice,{kind:'advertising',value:'allow',onChoose}));
  const analytics = renderToStaticMarkup(createElement(ConsentChoice,{kind:'analytics',value:'unset',onChoose}));
  expect(advertising).toContain('Advertising: Allowed');
  expect(advertising).toContain('aria-pressed="true"');
  expect(advertising).toContain('bg-[#68491c] text-white');
  expect(analytics).toContain('Analytics: Not selected');
  expect(analytics).not.toContain('aria-pressed="true"');
});
it('gives visible confirmation of declining advertising', ()=>{
  const html=renderToStaticMarkup(createElement(ConsentChoice,{kind:'advertising',value:'deny',onChoose:()=>{}}));
  expect(html).toContain('Advertising: Declined');
  expect(html).toMatch(/aria-pressed="true"[^>]*>✓ Decline advertising/);
});
