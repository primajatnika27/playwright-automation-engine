// Handler untuk step action: "press" (misal: tekan tombol keyboard di web)
export async function pressStep({ page, step }) {
  if (!step.key) throw new Error('Key is required for press step');
  if (step.selector) {
    await page.focus(step.selector);
  }
  await page.keyboard.press(step.key);
}
