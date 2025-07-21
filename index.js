import express from 'express';
import webTestRouter from './routes/webTestRouter.js';
import apiTestRouter from './routes/apiTestRouter.js';

const app = express();
app.use(express.json());
app.use('/web-test', webTestRouter);
app.use('/api-test', apiTestRouter);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Automation Test Engine running on port ${PORT}`);
});
