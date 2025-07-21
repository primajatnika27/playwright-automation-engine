export async function fillStep({ page, step }) {
  await page.fill(step.selector, step.value);
}
