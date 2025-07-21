// Handler untuk step action: "waitFor" (wait for selector visible/hidden, atau timeout)
export async function waitForStep({ page, step }) {
  if (step.selector) {
    // Default: visible, bisa diubah via step.state ('attached', 'detached', 'visible', 'hidden')
    const state = step.state || 'visible';
    const timeout = step.timeout || 10000;
    await page.waitForSelector(step.selector, { state, timeout });
  } else if (step.timeout) {
    // Jika hanya timeout saja (delay)
    await page.waitForTimeout(step.timeout);
  } else {
    throw new Error('waitFor step requires selector or timeout');
  }
}
