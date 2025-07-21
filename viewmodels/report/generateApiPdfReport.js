import PDFDocument from 'pdfkit';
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

  // Table rows
  let rowY = tableY + 22;
  groupResult.steps.forEach((step, idx) => {
    x = startX;
    doc.fontSize(10).font('Helvetica').fillColor('black');
    doc.rect(x, rowY, colWidths[0], 20).stroke();
    doc.text(String(idx + 1), x + 2, rowY + 5, { width: colWidths[0] - 4, align: 'center' }); x += colWidths[0];
    doc.rect(x, rowY, colWidths[1], 20).stroke();
    doc.text(step.method || step.action, x + 2, rowY + 5, { width: colWidths[1] - 4, align: 'center' }); x += colWidths[1];
    doc.rect(x, rowY, colWidths[2], 20).stroke();
    doc.text(step.endpoint || '', x + 2, rowY + 5, { width: colWidths[2] - 4 }); x += colWidths[2];
    doc.rect(x, rowY, colWidths[3], 20).stroke();
    doc.fillColor(step.success ? 'green' : 'red').font('Helvetica-Bold').text(step.success ? 'PASS' : 'FAIL', x + 2, rowY + 5, { width: colWidths[3] - 4, align: 'center' });
    doc.fillColor('black').font('Helvetica'); x += colWidths[3];
    doc.rect(x, rowY, colWidths[4], 20).stroke();
    const assertions = Array.isArray(step.assertions) ? step.assertions.map(a => a.type).join(', ') : '';
    doc.text(assertions, x + 2, rowY + 5, { width: colWidths[4] - 4 }); x += colWidths[4];
    doc.rect(x, rowY, colWidths[5], 20).stroke();
    doc.text(step.error || '', x + 2, rowY + 5, { width: colWidths[5] - 4 });
    rowY += 20;
  });
  doc.moveDown(1.5);


  // --- DETAIL PER STEP ---
  groupResult.steps.forEach((step, idx) => {
    doc.addPage();
    doc.fontSize(15).font('Helvetica-Bold').text(`Step ${idx + 1}: ${step.method || step.action} ${step.endpoint || ''}`);
    doc.moveDown(0.5);
    doc.fontSize(12).font('Helvetica').text(`Status:`, { continued: true });
    doc.fillColor(step.success ? 'green' : 'red').font('Helvetica-Bold').text(` ${step.success ? 'PASS' : 'FAIL'}`);
    doc.fillColor('black').font('Helvetica');
    if (step.error) {
      doc.fontSize(11).fillColor('red').text(`Error: ${step.error}`);
      doc.fillColor('black');
    }
    doc.moveDown(0.5);
    // Request
    doc.fontSize(12).font('Helvetica-Bold').text('Request:');
    doc.fontSize(10).font('Courier').text(`Method: ${step.method}`);
    doc.text(`URL: ${step.endpoint || ''}`);
    if (step.headers) doc.text(`Headers: ${prettyJson(step.headers)}`);
    if (step.body) doc.text(`Body: ${prettyJson(step.body)}`);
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
        doc.font('Helvetica').fontSize(10).text(`- [${a.type}] ${a.expected || a.jsonPath || ''}`);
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
