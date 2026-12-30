/**
 * Direct Tamil Thermal Receipt Printing Engine
 */

export function printDirectBill(billToPrint, settings = {}, onAfterPrint) {
  if (!billToPrint) return;

  const getDateObj = (bill) => {
    if (!bill) return new Date();
    if (bill.createdAt) {
      const d = new Date(bill.createdAt);
      if (!isNaN(d.getTime())) return d;
    }
    if (bill.timestamp) {
      const d = new Date(bill.timestamp);
      if (!isNaN(d.getTime())) return d;
    }
    if (bill.date) {
      const parts = String(bill.date).split(/[\/\-]/);
      if (parts.length === 3) {
        const parsed = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        if (!isNaN(parsed.getTime())) return parsed;
      }
    }
    return new Date();
  };

  const billDate = getDateObj(billToPrint);
  const dateStr = billToPrint.date || billDate.toLocaleDateString('ta-IN');
  const timeStr = billToPrint.time || billDate.toLocaleTimeString('ta-IN');

  const shopNameTa = settings?.shopNameTa || 'நந்தினி ஸ்நாக்ஸ்';
  const taglineTa = settings?.taglineTa || 'சுவைகளின் அரசி';
  const shopPhone = settings?.phone || '89738 47743';
  const shopAddress = settings?.address || 'காட்டூர் வீதி, டி என் பாளையம், கோபி, ஈரோடு- 638506';
  const footerNote =
    settings?.billFooterNoteTa || 'எங்கள் தின்பண்டங்களை வாங்கியதற்கு நன்றி! மீண்டும் வருக...';
  const paperWidth = settings?.printerType === '58mm' ? '58mm' : '80mm';

  const hasCustomer =
    billToPrint.customerKey ||
    (billToPrint.customerName &&
      billToPrint.customerName !== 'Cash' &&
      billToPrint.customerName !== 'வாடிக்கையாளர் (Cash)');

  const itemsTotal = Number(billToPrint.subtotal ?? billToPrint.grandTotal ?? 0);
  const oldBalance = Number(billToPrint.previousBalance || 0);
  const finalTotal = Number(billToPrint.netTotal ?? itemsTotal + oldBalance);

  const billContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${shopNameTa} பில்</title>
        <meta charset="UTF-8">
        <style>
          @page {
            size: ${paperWidth} auto;
            margin: 0;
          }
          html, body {
            width: ${paperWidth};
            margin: 0;
            padding: 4px;
            font-family: Arial, 'Mukta Malar', sans-serif;
            font-size: 13.5px;
            box-sizing: border-box;
          }
          .header {
            text-align: center;
            margin-bottom: 2mm;
          }
          .shop-name {
            font-size: 17px;
            font-weight: bold;
            margin: 0 0 2px 0;
          }
          .bill-title {
            font-weight: bold;
            margin: 2px 0;
          }
          .contact {
            margin: 2px 0;
            font-size: 12px;
          }
          .customer-info {
            display: flex;
            justify-content: space-between;
            margin-bottom: 2mm;
            font-size: 12.5px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
          }
          th, td {
            padding: 1.5mm 0;
          }
          th {
            border-top: 1px dashed #000;
            border-bottom: 1px dashed #000;
            text-align: left;
            font-size: 12px;
          }
          .item-row, tr, td, th {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .summary-row td {
            padding: 1mm 0;
            font-size: 13px;
          }
          .total-row {
            font-weight: bold;
            border-top: 1px dashed #000;
            border-bottom: 1px dashed #000;
            font-size: 14.5px;
          }
          .footer {
            text-align: center;
            margin-top: 3mm;
            font-size: 11.5px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <p class="shop-name">${shopNameTa}</p>
          ${taglineTa ? `<p class="contact" style="font-weight:bold;">${taglineTa}</p>` : ''}
          <p class="bill-title">கேஷ் பில்</p>
          ${shopAddress ? `<p class="contact">${shopAddress}</p>` : ''}
          ${shopPhone ? `<p class="contact">தொலைபேசி: ${shopPhone}</p>` : ''}
        </div>

        <div class="customer-info">
          <div>
            <div>பில் எண்: ${billToPrint.billNumber}</div>
            ${hasCustomer ? `<div><strong>வாடிக்கையாளர்:</strong> ${billToPrint.customerName}</div>` : ''}
          </div>
          <div style="text-align: right;">
            <div>தேதி: ${dateStr}</div>
            <div>நேரம்: ${timeStr}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th width="10%">#</th>
              <th width="42%">பொருள்</th>
              <th width="14%">அளவு</th>
              <th width="16%">விலை</th>
              <th width="18%" style="text-align:right;">மொத்தம்</th>
            </tr>
          </thead>
          <tbody>
            ${(billToPrint.items || [])
              .map(
                (item, idx) => `
              <tr class="item-row">
                <td>${idx + 1}</td>
                <td>${item.nameTa || item.nameTamil || item.nameEn || '-'}</td>
                <td>${item.quantity}</td>
                <td>₹${Number(item.price || 0).toFixed(2)}</td>
                <td style="text-align:right;">₹${Number(item.total || (item.price || 0) * (item.quantity || 0)).toFixed(2)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>

        <table>
          ${
            hasCustomer
              ? `
              <tr class="summary-row" style="border-top: 1px dashed #000;">
                <td width="68%" style="text-align: right; padding-right: 6px;">பில் தொகை (Bill Amount):</td>
                <td width="32%" style="text-align: right; font-weight: bold; white-space: nowrap;">₹${itemsTotal.toFixed(2)}</td>
              </tr>
              <tr class="summary-row">
                <td width="68%" style="text-align: right; padding-right: 6px;">பழைய பாக்கி (Old Balance):</td>
                <td width="32%" style="text-align: right; font-weight: bold; white-space: nowrap;">₹${oldBalance.toFixed(2)}</td>
              </tr>
              <tr class="total-row">
                <td width="68%" style="text-align: right; padding-right: 6px;">இறுதி மொத்தம் (Final Total):</td>
                <td width="32%" style="text-align: right; white-space: nowrap;">₹${finalTotal.toFixed(2)}</td>
              </tr>
            `
              : `
              <tr class="total-row">
                <td width="68%" style="text-align: right; padding-right: 6px;">மொத்த தொகை:</td>
                <td width="32%" style="text-align: right; white-space: nowrap;">₹${itemsTotal.toFixed(2)}</td>
              </tr>
            `
          }
        </table>

        <div class="footer">
          <p>${footerNote}</p>
        </div>
      </body>
    </html>
  `;

  const printFrame = document.createElement('iframe');
  printFrame.style.position = 'fixed';
  printFrame.style.top = '-10000px';
  printFrame.style.left = '-10000px';
  printFrame.style.width = paperWidth;
  printFrame.style.height = '100mm';
  printFrame.style.border = '0';
  document.body.appendChild(printFrame);

  const doc = printFrame.contentWindow.document;
  doc.open();
  doc.write(billContent);
  doc.close();

  let hasCleanedUp = false;
  const finishPrint = () => {
    if (hasCleanedUp) return;
    hasCleanedUp = true;
    try {
      if (printFrame.parentNode) {
        printFrame.parentNode.removeChild(printFrame);
      }
    } catch (_) {}
    window.focus();
    if (typeof onAfterPrint === 'function') {
      onAfterPrint();
    }
  };

  printFrame.contentWindow.addEventListener('afterprint', finishPrint);
  window.addEventListener('afterprint', finishPrint, { once: true });

  setTimeout(() => {
    try {
      printFrame.contentWindow.focus();
      printFrame.contentWindow.print();
    } catch (e) {
      console.warn('Direct print error:', e);
    } finally {
      finishPrint();
    }
    setTimeout(finishPrint, 1500);
  }, 250);
}
