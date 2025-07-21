import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import { gotoStep } from './steps/gotoStep.js';
import { fillStep } from './steps/fillStep.js';
import { clickStep } from './steps/clickStep.js';
import { assertStep } from './steps/assertStep.js';
import { pressStep } from './steps/pressStep.js';
import { requestStep } from './steps/requestStep.js';
import { waitForStep } from './steps/waitForStep.js';

const stepHandlers = {
  goto: gotoStep,
  fill: fillStep,
  click: clickStep,
  assert: assertStep,
  press: pressStep,
  waitFor: waitForStep,
  // Tidak ada handler request di sini, khusus web test

};

export class WebTestRunner {
  constructor(testCase) {
    this.testCase = testCase;
  }

  async run() {
    const { settings } = this.testCase;
    const testName = this.testCase.name || 'UnnamedTest';

    // Buat folder artifacts khusus web test
    const artifactsDir = path.resolve('./artifacts');
    const screenshotsDir = path.join(artifactsDir, 'screenshots');
    const videosDir = path.join(artifactsDir, 'videos');
    [artifactsDir, screenshotsDir, videosDir].forEach(dir => {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });

    let result = { testName, groups: [], success: true };
    const groups = Array.isArray(this.testCase.groups) ? this.testCase.groups : [];
    for (const group of groups) {
      let groupResult = { id: group.id, name: group.name, steps: [], success: true };
      let failed = false;
      const steps = Array.isArray(group.steps) ? group.steps : [];
      let browser, context, page;
      browser = await chromium.launch({ headless: settings.headless });
      context = await browser.newContext({ recordVideo: { dir: videosDir } });
      page = await context.newPage();
      try {
        for (let j = 0; j < steps.length; j++) {
          const step = steps[j];
          let stepResult = { ...step, success: true, screenshot: null, skipped: false };
          if (failed) {
            stepResult.success = false;
            stepResult.skipped = true;
            stepResult.error = 'Step skipped due to previous failure';
            groupResult.steps.push(stepResult);
            continue;
          }
          try {
            const handler = stepHandlers[step.action];
            if (!handler) throw new Error('Unknown action: ' + step.action);
            await handler({ page, step, testCase: this.testCase });
            // Ambil screenshot setelah step sukses
            const screenshotPath = path.join(screenshotsDir, `${testName}_group${group.id}_step${j+1}_success.png`);
            await page.screenshot({ path: screenshotPath });
            stepResult.screenshot = screenshotPath;
          } catch (stepErr) {
            stepResult.success = false;
            stepResult.error = stepErr.message;
            groupResult.success = false;
            failed = true;
            // Screenshot juga jika gagal (replace file name biar jelas failed)
            const screenshotPath = path.join(screenshotsDir, `${testName}_group${group.id}_step${j+1}_failed.png`);
            await page.screenshot({ path: screenshotPath });
            stepResult.screenshot = screenshotPath;
          }
          groupResult.steps.push(stepResult);
        }
      } catch (err) {
        groupResult.success = false;
        groupResult.error = err.message;
      } finally {
        if (browser) await browser.close();
      }
      // Generate PDF report
      const { generatePdfReport } = await import('./report/generatePdfReport.js');
      groupResult.report = await generatePdfReport(groupResult, `${testName}_group${group.id}`, artifactsDir);
      // Generate Playwright script
      const { generatePlaywrightScript } = await import('./generator/generatePlaywrightScript.js');
      const baseUrl = this.testCase.baseUrl || (this.testCase.settings && this.testCase.settings.baseUrl) || '';
      const safeBaseUrl = baseUrl || '';
      const safeTestName = `${testName}_group${group.id}`;
      const generatedScript = generatePlaywrightScript(groupResult.steps, safeBaseUrl, safeTestName);
      const generatedDir = path.join(artifactsDir, 'generated');
      if (!fs.existsSync(generatedDir)) fs.mkdirSync(generatedDir, { recursive: true });
      const codeTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const codeFileName = `${safeTestName}_${codeTimestamp}.js`;
      const codeFilePath = path.join(generatedDir, codeFileName);
      fs.writeFileSync(codeFilePath, generatedScript, 'utf-8');
      groupResult.generatedCodeFile = codeFilePath;
      // Ambil path video
      const videoFiles = fs.readdirSync(videosDir)
        .filter(f => f.endsWith('.webm') || f.endsWith('.mp4'))
        .map(f => path.join(videosDir, f));
      groupResult.video = videoFiles.length > 0 ? videoFiles[videoFiles.length - 1] : null;
      result.groups.push(groupResult);
      if (!groupResult.success) result.success = false;
    }
    return result;
  }
}



