import express from 'express';
import { ApiTestRunner } from '../viewmodels/ApiTestRunner.js';

const apiTestRouter = express.Router();

apiTestRouter.post('/run', async (req, res) => {
  try {
    const runner = new ApiTestRunner(req.body);
    const result = await runner.run();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default apiTestRouter;
