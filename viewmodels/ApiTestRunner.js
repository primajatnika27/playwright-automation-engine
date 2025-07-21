import fs from 'fs';
import path from 'path';
import { requestStep } from './steps/requestStep.js';

export class ApiTestRunner {
  constructor(testCase) {
    this.testCase = testCase;
  }

  async run() {
    const testName = this.testCase.name || 'UnnamedApiTest';
    const artifactsDir = path.resolve('./api_artifacts');
    if (!fs.existsSync(artifactsDir)) fs.mkdirSync(artifactsDir, { recursive: true });
    let result = { testName, groups: [], success: true };
    const groups = Array.isArray(this.testCase.groups) ? this.testCase.groups : [];
    for (const group of groups) {
      let groupResult = { id: group.id, name: group.name, steps: [], success: true };
      let failed = false;
      const steps = Array.isArray(group.steps) ? group.steps : [];
      try {
        for (let j = 0; j < steps.length; j++) {
          const step = steps[j];
          let stepResult = { ...step, success: true, skipped: false };
          if (failed) {
            stepResult.success = false;
            stepResult.skipped = true;
            stepResult.error = 'Step skipped due to previous failure';
            groupResult.steps.push(stepResult);
            continue;
          }
          try {
            if (step.action !== 'request') throw new Error('Unknown action for API runner: ' + step.action);
            const apiResult = await requestStep({ step, testCase: this.testCase, group });
            stepResult.api = apiResult;
          } catch (stepErr) {
            stepResult.success = false;
            stepResult.error = stepErr.message;
            groupResult.success = false;
            failed = true;
          }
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
