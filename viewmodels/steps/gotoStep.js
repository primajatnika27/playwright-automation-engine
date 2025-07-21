export async function gotoStep({ page, step, testCase }) {
  let url = step.url || '';
  // Jika url relatif (tidak diawali http/https), baseUrl wajib
  if (!/^https?:\/\//.test(url)) {
    if (!testCase.baseUrl) {
      throw new Error('baseUrl is required for relative URL in goto step');
    }
    url = testCase.baseUrl.replace(/\/$/, '') + (url.startsWith('/') ? url : '/' + url);
  }
  await page.goto(url);
}

