export async function assertStep({ page, step }) {
  if (step.assertionType === 'urlContains') {
    const url = page.url();
    if (!url.includes(step.expected)) throw new Error(`URL does not contain '${step.expected}'`);
  } else if (step.assertionType === 'textContains') {
    const text = await page.textContent(step.selector);
    if (!text || !text.includes(step.expected)) throw new Error(`Text does not contain '${step.expected}'`);
  } else {
    throw new Error('Unknown assertionType');
  }
}
