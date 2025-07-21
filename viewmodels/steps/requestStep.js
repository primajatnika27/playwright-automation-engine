import fetch from 'node-fetch';
import jp from 'jsonpath';

/**
 * Handler untuk step action: "request" (API/Backend Test)
 * @param {Object} param0
 * @param {Object} param0.step - Step object dari test case
 * @param {Object} param0.testCase - TestCase object (ada baseUrl, dsb)
 * @param {Object} param0.group - (optional) group context
 */
export async function requestStep({ step, testCase, group }) {
  const url = (testCase.baseUrl || '') + step.endpoint;
  // Gabungkan headers dari settings.headers dan step.headers (step > settings)
  const globalHeaders = (testCase.settings && testCase.settings.headers) || {};
  const stepHeaders = step.headers || {};
  const headers = { ...globalHeaders, ...stepHeaders };
  const options = {
    method: step.method,
    headers,
    body: step.body ? JSON.stringify(step.body) : undefined,
  };
  // DEBUG: log headers yang akan dikirim
  console.log('[API TEST] Headers for request:', headers);
  let res, resBody;
  try {
    res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      resBody = await res.json();
    } else {
      resBody = await res.text();
    }
  } catch (err) {
    throw new Error(`Request failed: ${err.message}`);
  }
  // Cek assertions
  for (const assertion of step.assertions || []) {
    if (assertion.type === 'status') {
      if (res.status !== assertion.expected) throw new Error(`Status ${res.status} !== ${assertion.expected}`);
    }
    if (assertion.type === 'jsonContains') {
      if (typeof resBody !== 'object') throw new Error('Response is not JSON');
      const found = jp.query(resBody, assertion.jsonPath);
      if (!found.length) throw new Error(`jsonPath ${assertion.jsonPath} not found in response`);
    }
    // Tambah assertion lain di sini
  }
  // Return hasil untuk dicatat di stepResult
  return {
    responseStatus: res.status,
    responseBody: resBody,
    responseHeaders: Object.fromEntries(res.headers.entries()),
  };
}
