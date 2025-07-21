import express from 'express';
import { TestCase } from '../models/TestCase.js';
import { WebTestRunner } from '../viewmodels/WebTestRunner.js';

const webTestRouter = express.Router();

webTestRouter.post('/run', async (req, res) => {
  try {
    const testCase = TestCase.fromJson(req.body);
    const runner = new WebTestRunner(testCase);
    const result = await runner.run();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default webTestRouter;
