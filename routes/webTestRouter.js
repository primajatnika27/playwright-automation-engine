import express from 'express';
import { TestCase } from '../models/TestCase.js';
import { WebTestRunner } from '../viewmodels/WebTestRunner.js';
import { generatePdfReport } from '../viewmodels/report/generatePdfReport.js';

const webTestRouter = express.Router();

webTestRouter.post('/run', async (req, res) => {
  try {
    const testCase = TestCase.fromJson(req.body);
    const runner = new WebTestRunner(testCase);
    const result = await runner.run();
    // Generate PDF report setelah test selesai
    const pdfPath = await generatePdfReport(result, result.testName, './artifacts');
    result.report = pdfPath; // Sertakan path report di response
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default webTestRouter;
