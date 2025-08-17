import express from "express";
import path from "path";
import cors from "cors";
import { fileURLToPath } from "url";
import webTestRouter from "./routes/webTestRouter.js";
import apiTestRouter from "./routes/apiTestRouter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(cors());
app.use("/web-test", webTestRouter);
app.use("/api-test", apiTestRouter);
app.use("/artifacts", express.static(path.join(__dirname, "artifacts")));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Automation Test Engine running on port ${PORT}`);
});
