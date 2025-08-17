import fs from 'fs';
import { requestStep } from './steps/requestStep.js';

export class ApiTestRunner {
  constructor(testCase) {
    this.testCase = testCase;
  }

  async run() {
    const testName = this.testCase.name || 'UnnamedApiTest';
    const artifactsDir = 'api_artifacts';
    if (!fs.existsSync(artifactsDir)) fs.mkdirSync(artifactsDir, { recursive: true });
    let result = { testName, baseUrl: this.testCase.baseUrl, settings: this.testCase.settings, groups: [], success: true };
    const groups = Array.isArray(this.testCase.groups) ? this.testCase.groups : [];
    for (const group of groups) {
      let groupResult = { id: group.id, name: group.name, steps: [], success: true };
      let failed = false;
      const steps = Array.isArray(group.steps) ? group.steps : [];
      try {
        let stepVars = {};
        for (let j = 0; j < steps.length; j++) {
  console.log(`\n[API TEST] Menjalankan Step #${j+1}:`, steps[j]);
  console.log('[API TEST] stepVars sebelum step ini:', JSON.stringify(stepVars));
          let step = steps[j];
          let stepResult = { ...step, success: true, skipped: false };
          if (failed) {
            stepResult.success = false;
            stepResult.skipped = true;
            stepResult.error = 'Step skipped due to previous failure';
            groupResult.steps.push(stepResult);
            continue;
          }
          step = JSON.parse(JSON.stringify(step), (key, value) => {
            if (typeof value === 'string') {
              return value.replace(/{{(.*?)}}/g, (_, varName) => stepVars[varName] !== undefined ? stepVars[varName] : `{{${varName}}}`);
            }
            return value;
          });
          try {
            if (step.action !== 'request') throw new Error('Unknown action for API runner: ' + step.action);
            const startTime = Date.now();
            const apiResult = await requestStep({ step, testCase: this.testCase, group });
            const endTime = Date.now();
            stepResult.responseTime = endTime - startTime;
            stepResult.api = {
  ...apiResult,
  baseUrl: this.testCase.baseUrl,
  settings: this.testCase.settings
};
            console.log('[API TEST] Hasil response:', apiResult);
            if (step.saveResponse && apiResult && apiResult.responseBody) {
              console.log('[API TEST] Melakukan saveResponse:', step.saveResponse);
              const jp = await import('jsonpath');
              for (const [varName, jsonPath] of Object.entries(step.saveResponse)) {
                try {
                  const found = jp.default.query(apiResult.responseBody, jsonPath);
                  if (found.length) {
                    stepVars[varName] = found[0];
                    console.log(`[API TEST] saveResponse: ${varName} =`, found[0]);
                  }
                } catch (e) {
                  // Ignore extraction error, optionally log
                }
              }
            }
          } catch (stepErr) {
            console.error('[API TEST] ERROR pada step:', stepErr);
            stepResult.success = false;
            stepResult.error = stepErr.message;
            groupResult.success = false;
            failed = true;
          }
          stepResult.savedVars = { ...stepVars };
          groupResult.steps.push(stepResult);
        }
      } catch (err) {
        groupResult.success = false;
        groupResult.error = err.message;
      }
      // Generate API PDF report
      const { generateApiPdfReport } = await import('./report/generateApiPdfReport.js');
      groupResult.report = await generateApiPdfReport(groupResult, `${testName}_group${group.id}`, artifactsDir);
      // Generate code file (opsional, jika ingin)
      result.groups.push(groupResult);
      if (!groupResult.success) result.success = false;
    }
    return result;
  }
}
