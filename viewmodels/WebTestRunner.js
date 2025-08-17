import { chromium } from "@playwright/test";
import fs from "fs";
import path from "path";

import { gotoStep } from "./steps/gotoStep.js";
import { fillStep } from "./steps/fillStep.js";
import { clickStep } from "./steps/clickStep.js";
import { assertStep } from "./steps/assertStep.js";
import { pressStep } from "./steps/pressStep.js";
import { waitForStep } from "./steps/waitForStep.js";

const stepHandlers = {
  goto: gotoStep,
  fill: fillStep,
  click: clickStep,
  assert: assertStep,
  press: pressStep,
  waitFor: waitForStep,
  // Tidak ada handler request di sini, khusus web test
};

/**
 * WebTestRunner
 * Mendukung settings.loginCredential (opsional):
 *   - Jika ada, langkah loginCredential dijalankan sebelum group steps.
 *   - Jika loginCredential gagal, test group tidak dijalankan dan result.loginCredential berisi hasil langkah login.
 *   - result.loginCredential: { steps: [...], success: true/false }
 */
export class WebTestRunner {
  constructor(testCase) {
    this.testCase = testCase;
  }

  async run() {
    const { settings } = this.testCase;
    const testName = this.testCase.name || "UnnamedTest";
    const baseUrl = this.testCase.baseUrl;

    // Buat folder artifacts khusus web test
    const artifactsDir = path.resolve("./artifacts");
    const screenshotsDir = path.join(artifactsDir, "screenshots");
    const videosDir = path.join(artifactsDir, "videos");
    [artifactsDir, screenshotsDir, videosDir].forEach((dir) => {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });

    let result = { testName, baseUrl, groups: [], success: true };
    const groups = Array.isArray(this.testCase.groups)
      ? this.testCase.groups
      : [];
    // Jalankan loginCredential + group steps dalam satu browser/page context
    let loginCredentialResult = { steps: [], success: true };
    let browser, context, page;
    browser = await chromium.launch({ headless: settings.headless });
    context = await browser.newContext({ recordVideo: { dir: videosDir } });
    page = await context.newPage();
    // Jalankan loginCredential jika ada
    if (
      settings.loginCredential &&
      Array.isArray(settings.loginCredential) &&
      settings.loginCredential.length > 0
    ) {
      let failedLogin = false;
      for (let i = 0; i < settings.loginCredential.length; i++) {
        const step = settings.loginCredential[i];
        let stepResult = {
          ...step,
          success: true,
          screenshot: null,
          skipped: false,
        };
        if (failedLogin) {
          stepResult.success = false;
          stepResult.skipped = true;
          stepResult.error = "Step skipped due to previous failure";
          loginCredentialResult.steps.push(stepResult);
          continue;
        }
        try {
          const handler = stepHandlers[step.action];
          if (!handler) throw new Error("Unknown action: " + step.action);
          const start = Date.now();
          // Gunakan baseUrl jika step ada url relatif
          if (
            step.url &&
            !/^https?:\/\//.test(step.url) &&
            this.testCase.baseUrl
          ) {
            step.url =
              this.testCase.baseUrl.replace(/\/$/, "") +
              (step.url.startsWith("/") ? step.url : "/" + step.url);
          }
          await handler({ page, step, testCase: this.testCase });
          // Jalankan assertAfter jika ada
          if (Array.isArray(step.assertAfter)) {
            for (const assertion of step.assertAfter) {
              try {
                // Otomatis wait sebelum assertion
                if (assertion.selector) {
                  const rawTimeout = this.testCase.settings?.timeout || 30000;
                  const timeout = rawTimeout < 1000 ? rawTimeout * 1000 : rawTimeout;
                  const state = assertion.condition || "visible"; // use provided condition if any
                  await page.waitForSelector(assertion.selector, { state, timeout });
                } else if (
                  assertion.assertionType === "urlContains" &&
                  assertion.expected
                ) {
                  const rawTimeout = this.testCase.settings?.timeout || 30000;
                  const timeout = rawTimeout < 1000 ? rawTimeout * 1000 : rawTimeout;
                  const matchMode = assertion.match || "contains"; // 'contains' | 'equals' | 'regex'
                  if (matchMode === "equals") {
                    await page.waitForURL(assertion.expected, { timeout });
                  } else if (matchMode === "regex") {
                    const flags = assertion.regexFlags || ""; // case-sensitivity handled by flags
                    const re = new RegExp(assertion.expected, flags);
                    await page.waitForURL(re, { timeout });
                  } else {
                    await page.waitForURL(`**${assertion.expected}**`, { timeout });
                  }
                }
                await assertStep({
                  page,
                  step: assertion,
                  testCase: this.testCase,
                });
              } catch (assertErr) {
                stepResult.success = false;
                stepResult.error = assertErr.message || assertErr;
                if (assertion && assertion.expected !== undefined) {
                  stepResult.expected = assertion.expected;
                }
                failedLogin = true; // jika assertionAfter gagal, loginCredential stop
              }
            }
          }
          const end = Date.now();
          stepResult.durationMs = end - start;
          const screenshotPath = path.join(
            screenshotsDir,
            `${testName}_login_step${i + 1}_success.png`
          );
          await page.screenshot({ path: screenshotPath });
          stepResult.screenshot = toArtifactsPath(screenshotPath);
        } catch (stepErr) {
          stepResult.success = false;
          stepResult.error = stepErr.message;
          loginCredentialResult.success = false;
          failedLogin = true;
          const screenshotPath = path.join(
            screenshotsDir,
            `${testName}_login_step${i + 1}_failed.png`
          );
          await page.screenshot({ path: screenshotPath });
          stepResult.screenshot = toArtifactsPath(screenshotPath);
        }
        loginCredentialResult.steps.push(stepResult);
      }
      // Summary loginCredential
      loginCredentialResult.totalStep = loginCredentialResult.steps.length;
      loginCredentialResult.totalSuccess = loginCredentialResult.steps.filter(
        (s) => s.success
      ).length;
      loginCredentialResult.totalFailed = loginCredentialResult.steps.filter(
        (s) => !s.success
      ).length;
      loginCredentialResult.totalDuration = loginCredentialResult.steps.reduce(
        (acc, s) => acc + (s.durationMs || 0),
        0
      );
      if (!loginCredentialResult.success) {
        if (browser) await browser.close();
        result.loginCredential = loginCredentialResult;
        result.success = false;
        return result;
      }
      result.loginCredential = loginCredentialResult;
    }
    // Jalankan group steps di context/page yang sama
    try {
      for (const group of groups) {
        let groupResult = {
          id: group.id,
          name: group.name,
          steps: [],
          success: true,
        };
        let failed = false;
        const steps = Array.isArray(group.steps) ? group.steps : [];
        try {
          for (let j = 0; j < steps.length; j++) {
            const step = steps[j];
            let stepResult = {
              ...step,
              success: true,
              screenshot: null,
              skipped: false,
              durationMs: 0,
            };
            if (failed) {
              stepResult.success = false;
              stepResult.skipped = true;
              stepResult.error = "Step skipped due to previous failure";
              groupResult.steps.push(stepResult);
              continue;
            }
            try {
              const handler = stepHandlers[step.action];
              if (!handler) throw new Error("Unknown action: " + step.action);
              const start = Date.now();
              // Gunakan baseUrl jika step ada url relatif
              if (
                step.url &&
                !/^https?:\/\//.test(step.url) &&
                this.testCase.baseUrl
              ) {
                step.url =
                  this.testCase.baseUrl.replace(/\/$/, "") +
                  (step.url.startsWith("/") ? step.url : "/" + step.url);
              }
              await handler({ page, step, testCase: this.testCase });
              // Jalankan assertAfter jika ada
              if (Array.isArray(step.assertAfter)) {
                for (const assertion of step.assertAfter) {
                  try {
                    // Otomatis wait sebelum assertion
                    if (assertion.selector) {
                      const rawTimeout = this.testCase.settings?.timeout || 30000;
                      const timeout = rawTimeout < 1000 ? rawTimeout * 1000 : rawTimeout;
                      const state = assertion.condition || "visible"; // use provided condition if any
                      await page.waitForSelector(assertion.selector, { state, timeout });
                    } else if (
                      assertion.assertionType === "urlContains" &&
                      assertion.expected
                    ) {
                      const rawTimeout = this.testCase.settings?.timeout || 30000;
                      const timeout = rawTimeout < 1000 ? rawTimeout * 1000 : rawTimeout;
                      const matchMode = assertion.match || "contains"; // 'contains' | 'equals' | 'regex'
                      if (matchMode === "equals") {
                        await page.waitForURL(assertion.expected, { timeout });
                      } else if (matchMode === "regex") {
                        const flags = assertion.regexFlags || "";
                        const re = new RegExp(assertion.expected, flags);
                        await page.waitForURL(re, { timeout });
                      } else {
                        await page.waitForURL(`**${assertion.expected}**`, { timeout });
                      }
                    }
                    await assertStep({
                      page,
                      step: assertion,
                      testCase: this.testCase,
                    });
                  } catch (assertErr) {
                    stepResult.success = false;
                    stepResult.error = assertErr.message || assertErr;
                    if (assertion && assertion.expected !== undefined) {
                      stepResult.expected = assertion.expected;
                    }
                    failed = true; // jika assertionAfter gagal, group step stop
                    groupResult.success = false; // set group gagal juga
                  }
                }
              }
              const end = Date.now();
              stepResult.durationMs = end - start;
              // Ambil screenshot setelah step sukses
              const screenshotPath = path.join(
                screenshotsDir,
                `${testName}_group${group.id}_step${j + 1}_success.png`
              );
              await page.screenshot({ path: screenshotPath });
              stepResult.screenshot = toArtifactsPath(screenshotPath);
            } catch (stepErr) {
              stepResult.success = false;
              // Jika error object (dari assertStep), copy fields, else .message
              if (
                stepErr &&
                typeof stepErr === "object" &&
                "assertionError" in stepErr
              ) {
                stepResult.error = {
                  actual: stepErr.actual,
                  element: stepErr.element,
                  assertionError: stepErr.assertionError,
                };
              } else {
                stepResult.error = stepErr.message;
              }
              groupResult.success = false;
              failed = true;
              // Screenshot juga jika gagal (replace file name biar jelas failed)
              const screenshotPath = path.join(
                screenshotsDir,
                `${testName}_group${group.id}_step${j + 1}_failed.png`
              );
              await page.screenshot({ path: screenshotPath });
              stepResult.screenshot = toArtifactsPath(screenshotPath);
            }
            groupResult.steps.push(stepResult);
          }
        } catch (err) {
          groupResult.success = false;
          groupResult.error = err.message;
        } finally {
          if (browser) await browser.close();
        }
        // Generate Playwright script
        const { generatePlaywrightScript } = await import(
          "./generator/generatePlaywrightScript.js"
        );
        const baseUrl =
          this.testCase.baseUrl ||
          (this.testCase.settings && this.testCase.settings.baseUrl) ||
          "";
        const safeBaseUrl = baseUrl || "";
        const safeTestName = `${testName}_group${group.id}`;
        const generatedScript = generatePlaywrightScript(
          groupResult.steps,
          safeBaseUrl,
          safeTestName
        );
        const generatedDir = path.join(artifactsDir, "generated");
        if (!fs.existsSync(generatedDir))
          fs.mkdirSync(generatedDir, { recursive: true });
        const codeTimestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const codeFileName = `${safeTestName}_${codeTimestamp}.js`;
        const codeFilePath = path.join(generatedDir, codeFileName);
        fs.writeFileSync(codeFilePath, generatedScript, "utf-8");
        groupResult.generatedCodeFile = toArtifactsPath(codeFilePath);
        // Ambil path video
        const videoFiles = fs
          .readdirSync(videosDir)
          .filter((f) => f.endsWith(".webm") || f.endsWith(".mp4"))
          .map((f) => path.join(videosDir, f));
        // Summary group
        groupResult.totalStep = groupResult.steps.length;
        groupResult.totalSuccess = groupResult.steps.filter(
          (s) => s.success
        ).length;
        groupResult.totalFailed = groupResult.steps.filter(
          (s) => !s.success
        ).length;
        groupResult.totalDuration = groupResult.steps.reduce(
          (acc, s) => acc + (s.durationMs || 0),
          0
        );
        // Tambahkan failedMessage jika group gagal
        if (!groupResult.success) {
          // Default analysis: jika tidak ada error spesifik, tetap isi agar tidak kosong
          let defaultAnalysis = {
            issue: "Step gagal, error tidak spesifik.",
            suggestion:
              "Periksa error, log, dan screenshot pada step yang gagal.",
            recommendation: "Review urutan step, data test, dan assertion.",
          };
          const firstFailedIdx = groupResult.steps.findIndex((s) => !s.success);
          if (firstFailedIdx >= 0) {
            const failedStep = groupResult.steps[firstFailedIdx];
            let msg = `Step ${firstFailedIdx + 1}: `;
            if (
              failedStep.error &&
              typeof failedStep.error === "object" &&
              failedStep.error.assertionError
            ) {
              msg += failedStep.error.assertionError;
            } else {
              msg += failedStep.error || "Unknown error";
            }
            groupResult.failedMessage = msg;
            // Tambahkan analysis object
            // Issue: expected vs actual jika ada
            let issue = msg;
            let suggestion = "";
            let recommendation = "";
            if (
              failedStep.error &&
              typeof failedStep.error === "object" &&
              failedStep.error.assertionError
            ) {
              if (
                failedStep.error.assertionError.includes(
                  "Text does not contain"
                )
              ) {
                const expectedVal =
                  failedStep.expected ||
                  (failedStep.error && failedStep.error.expected) ||
                  "(unknown)";
                const actualVal =
                  (failedStep.error && failedStep.error.actual) || "";
                issue = `Text assertion failed. Expected "${expectedVal}" but found "${actualVal
                  .replace(/\n|\r/g, "")
                  .trim()}".`;
                suggestion =
                  "Periksa selector dan pastikan text pada elemen sudah sesuai.";
                recommendation =
                  "Cek apakah data test sudah benar, atau tambahkan wait/step sebelum assertion.";
              } else if (
                failedStep.error.assertionError.includes("URL does not contain")
              ) {
                issue = `URL assertion failed. Expected URL to contain "${
                  failedStep.expected
                }" but got "${(failedStep.error.actual || "")
                  .replace(/\n|\r/g, "")
                  .trim()}".`;
                suggestion =
                  "Pastikan navigasi sudah benar sebelum melakukan assertion URL.";
                recommendation =
                  "Tambahkan waitForNavigation atau cek urutan step.";
              } else {
                issue = `${failedStep.error.assertionError || msg}`;
                suggestion = "Periksa detail error dan langkah sebelumnya.";
                recommendation = "Review step dan data test.";
              }
            } else {
              suggestion = "Periksa error dan log detail.";
              recommendation = "Debug dengan screenshot dan cek urutan step.";
            }
            groupResult.analysis = {
              issue: issue || defaultAnalysis.issue,
              suggestion: suggestion || defaultAnalysis.suggestion,
              recommendation: recommendation || defaultAnalysis.recommendation,
            };
          } else {
            // Jika tidak ada failed step, tetap isi analysis agar tidak kosong
            groupResult.analysis = { ...defaultAnalysis };
          }
          result.success = false;
        }
        groupResult.video =
          videoFiles.length > 0
            ? toArtifactsPath(videoFiles[videoFiles.length - 1])
            : null;
        result.groups.push(groupResult);
      }
    } finally {
      if (browser) await browser.close();
    }
    return result;
  }
}

function toArtifactsPath(fullPath) {
  const idx = fullPath.indexOf("/artifacts/");
  return idx !== -1 ? fullPath.slice(idx) : fullPath;
}
