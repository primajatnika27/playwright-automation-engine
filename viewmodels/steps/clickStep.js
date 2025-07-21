export async function clickStep({ page, step }) {
  await page.click(step.selector);
}
