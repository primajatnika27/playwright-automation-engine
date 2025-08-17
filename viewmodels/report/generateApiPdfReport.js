import PDFDocument from 'pdfkit';
import dotenv from 'dotenv';
dotenv.config();
import fs from 'fs';
import path from 'path';

function prettyJson(obj) {
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return String(obj);
  }
}

export async function generateApiPdfReport(groupResult, fileBaseName, artifactsDir) {
  const reportsDir = path.join(artifactsDir, 'reports');
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });
  const fileName = `${fileBaseName}_${new Date().toISOString().replace(/[:.]/g, '-')}.pdf`;
  const filePath = path.join(reportsDir, fileName);

  const doc = new PDFDocument({ margin: 36 });
  doc.pipe(fs.createWriteStream(filePath));

  // --- COVER PAGE ---
  doc.fontSize(22).text('API Test Report', { align: 'center', underline: true });
  doc.moveDown();
  // Tambahkan URL report jika host tersedia
  const host = process.env.HOSTNAME || process.env.HOST;
  if (host) {
    const reportUrl = `http://${host}/api_artifacts/reports/${fileName}`;
    doc.fontSize(11).fillColor('blue').text(`Report URL: ${reportUrl}`, { link: reportUrl, underline: true });
    doc.fillColor('black');
    doc.moveDown(0.5);
  }
  doc.fontSize(14).text(`Test Case: ${groupResult.name} (ID: ${groupResult.id})`);
  doc.fontSize(12).text(`Generated: ${new Date().toLocaleString()}`);
  doc.fontSize(12).text(`Status:`, { continued: true });
  doc.fillColor(groupResult.success ? 'green' : 'red').font('Helvetica-Bold').text(` ${groupResult.success ? 'SUCCESS' : 'FAILED'}`);
  doc.fillColor('black').font('Helvetica');
  doc.moveDown(1.5);
  doc.fontSize(12).text(`Total Steps: ${groupResult.steps.length}`);
  doc.moveDown(0.5);
  doc.moveTo(doc.x, doc.y).lineTo(doc.page.width - 36, doc.y).stroke();
  doc.moveDown();

  // --- SUMMARY TABLE ---
  doc.fontSize(13).font('Helvetica-Bold').text('Step Summary:', { underline: true });
  doc.moveDown(0.5);

  // Table layout
  const startX = 36;
  const colWidths = [30, 60, 170, 60, 120, 120]; // No, Method, Endpoint, Status, Assertions, Error
  const tableY = doc.y;
  let x = startX;

  // Draw header background
  doc.save();
  doc.rect(startX, tableY, colWidths.reduce((a, b) => a + b, 0), 22).fill('#EEEEEE');
  doc.restore();

  // Table header
  doc.fontSize(11).font('Helvetica-Bold').fillColor('black');
  x = startX;
  doc.text('No', x + 2, tableY + 5, { width: colWidths[0] - 4, align: 'center' }); x += colWidths[0];
  doc.text('Method', x + 2, tableY + 5, { width: colWidths[1] - 4, align: 'center' }); x += colWidths[1];
  doc.text('Endpoint', x + 2, tableY + 5, { width: colWidths[2] - 4, align: 'center' }); x += colWidths[2];
  doc.text('Status', x + 2, tableY + 5, { width: colWidths[3] - 4, align: 'center' }); x += colWidths[3];
  doc.text('Assertions', x + 2, tableY + 5, { width: colWidths[4] - 4, align: 'center' }); x += colWidths[4];
  doc.text('Error', x + 2, tableY + 5, { width: colWidths[5] - 4, align: 'center' });

  // Draw header bottom border
  doc.moveTo(startX, tableY + 22).lineTo(startX + colWidths.reduce((a, b) => a + b, 0), tableY + 22).stroke();

  // Helper untuk replace {{var}} dengan value dari savedVars
  function replaceVars(str, vars) {
    if (typeof str !== 'string') return str;
    return str.replace(/{{(.*?)}}/g, (_, varName) => vars && vars[varName] !== undefined ? vars[varName] : `{{${varName}}}`);
  }

  // Table rows
  let rowY = tableY + 22;
  groupResult.steps.forEach((step, idx) => {
    x = startX;
    doc.fontSize(10).font('Helvetica').fillColor('black');
    // Prepare contents for each column
    const colContents = [
      String(idx + 1),
      step.method || step.action,
      replaceVars(step.endpoint || '', step.savedVars),
      step.success ? 'PASS' : 'FAIL',
      Array.isArray(step.assertions) ? step.assertions.map(a => replaceVars(a.type, step.savedVars)).join(', ') : '',
      replaceVars(step.error || '', step.savedVars)
    ];
    // Measure max height needed for this row
    const colHeights = colContents.map((content, i) => {
      return doc.heightOfString(content, { width: colWidths[i] - 4, align: i === 0 || i === 1 || i === 3 ? 'center' : 'left' });
    });
    const rowHeight = Math.max(...colHeights) + 10; // 10px padding
    // Draw cells and text
    x = startX;
    for (let i = 0; i < colContents.length; i++) {
      doc.rect(x, rowY, colWidths[i], rowHeight).stroke();
      doc.text(colContents[i], x + 2, rowY + 5, { width: colWidths[i] - 4, align: i === 0 || i === 1 || i === 3 ? 'center' : 'left' });
      x += colWidths[i];
    }
    rowY += rowHeight;
  });
  doc.moveDown(1.5);


  // --- DETAIL PER STEP ---
  groupResult.steps.forEach((step, idx) => {
    doc.addPage();
    doc.fontSize(15).font('Helvetica-Bold').text(`Step ${idx + 1}: ${replaceVars(step.method || step.action, step.savedVars)} ${replaceVars(step.endpoint || '', step.savedVars)}`);
    doc.moveDown(0.5);
    doc.fontSize(12).font('Helvetica').text(`Status:`, { continued: true });
    doc.fillColor(step.success ? 'green' : 'red').font('Helvetica-Bold').text(` ${step.success ? 'PASS' : 'FAIL'}`);
    doc.fillColor('black').font('Helvetica');
    if (step.error) {
      doc.fontSize(11).fillColor('red').text(`Error: ${replaceVars(step.error, step.savedVars)}`);
      doc.fillColor('black');
    }
    doc.moveDown(0.5);
    // Saved Vars (chaining)
    if (step.savedVars && Object.keys(step.savedVars).length > 0) {
      doc.fontSize(12).font('Helvetica-Bold').text('Saved Vars (Chaining):');
      doc.fontSize(10).font('Courier').text(prettyJson(step.savedVars));
      doc.moveDown(0.5);
    }
    // Request
    doc.fontSize(12).font('Helvetica-Bold').text('Request:');
    doc.fontSize(10).font('Courier').text(`Method: ${replaceVars(step.method, step.savedVars)}`);
    doc.text(`URL: ${replaceVars(step.endpoint || '', step.savedVars)}`);
    if (step.headers) doc.text(`Headers: ${prettyJson(JSON.parse(replaceVars(JSON.stringify(step.headers), step.savedVars)))}`);
    if (step.body) doc.text(`Body: ${prettyJson(JSON.parse(replaceVars(JSON.stringify(step.body), step.savedVars)))}`);
    doc.moveDown(0.5);
    // Response
    if (step.api) {
      doc.fontSize(12).font('Helvetica-Bold').text('Response:');
      doc.fontSize(10).font('Courier').text(`Status: ${step.api.responseStatus}`);
      doc.text(`Headers: ${prettyJson(step.api.responseHeaders)}`);
      doc.text(`Body: ${prettyJson(step.api.responseBody)}`);
      doc.moveDown(0.5);
    }
    // Assertions
    if (Array.isArray(step.assertions)) {
      doc.fontSize(12).font('Helvetica-Bold').text('Assertions:');
      step.assertions.forEach((a, i) => {
        doc.font('Helvetica').fontSize(10).text(`- [${replaceVars(a.type, step.savedVars)}] ${replaceVars(a.expected || a.jsonPath || '', step.savedVars)}`);
      });
      doc.moveDown(0.5);
    }
    doc.moveDown();
    doc.moveTo(doc.x, doc.y).lineTo(doc.page.width - 36, doc.y).stroke();
    doc.moveDown();
  });

  doc.end();
  return filePath;
}
