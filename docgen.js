/**
 * Pure-Node Office Document (.docx) & Spreadsheet (.xlsx) Generator
 * Zero external npm dependencies — uses Node's built-in `zlib` to build valid OpenXML ZIP archives
 * natively compatible with Google Docs, Microsoft Word, Google Sheets, Microsoft Excel, and LibreOffice.
 */

const zlib = require('zlib');

// ── MINIMAL PURE-NODE ZIP ARCHIVE BUILDER ─────────────────────────────────────
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf-8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf-8');
    const compressed = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    // Local file header (30 bytes)
    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4); // version needed
    localHdr.writeUInt16LE(0, 6);  // flags
    localHdr.writeUInt16LE(8, 8);  // deflate
    localHdr.writeUInt16LE(0, 10); // mod time
    localHdr.writeUInt16LE(0x5421, 12); // mod date
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(rawBuf.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    localParts.push(localHdr, nameBuf, compressed);

    // Central directory header (46 bytes)
    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0x5421, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(rawBuf.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);

    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ── WORD / GOOGLE DOCS (.DOCX) GENERATOR ─────────────────────────────────────
const DOCX_THEMES = {
  executive: { font: 'Calibri', primary: '0F172A', accent: '0284C7', text: '1E293B', muted: '64748B', boxFill: 'F1F5F9' },
  academic:  { font: 'Georgia', primary: '111827', accent: '1D4ED8', text: '1F2937', muted: '4B5563', boxFill: 'F8FAFC' },
  minimal:   { font: 'Arial',   primary: '000000', accent: '374151', text: '111827', muted: '6B7280', boxFill: 'F3F4F6' },
  creative:  { font: 'Segoe UI',primary: '312E81', accent: '7C3AED', text: '1E1B4B', muted: '6366F1', boxFill: 'EEF2FF' }
};

function makeDocxParagraph(text, opts = {}) {
  const {
    font = 'Calibri',
    sizeHalfPt = 22, // 11pt
    color = '1E293B',
    bold = false,
    italic = false,
    spaceBefore = 60,
    spaceAfter = 120,
    align = 'left',
    indentLeft = 0,
    shadingFill = null,
    borderBottom = null
  } = opts;

  const pBdr = borderBottom
    ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${borderBottom}"/></w:pBdr>`
    : '';
  const shd = shadingFill
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${shadingFill}"/>`
    : '';
  const ind = indentLeft > 0 ? `<w:ind w:left="${indentLeft}"/>` : '';

  return `<w:p>
    <w:pPr>
      <w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="276" w:lineRule="auto"/>
      <w:jc w:val="${align}"/>
      ${ind}${pBdr}${shd}
    </w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="${font}" w:hAnsi="${font}"/>
        <w:color w:val="${color}"/>
        <w:sz w:val="${sizeHalfPt}"/><w:szCs w:val="${sizeHalfPt}"/>
        ${bold ? '<w:b/>' : ''}
        ${italic ? '<w:i/>' : ''}
      </w:rPr>
      <w:t xml:space="preserve">${escapeXml(text)}</w:t>
    </w:r>
  </w:p>`;
}

function makeDocxTable(rows, theme) {
  if (!rows.length) return '';
  const colCount = Math.max(...rows.map(r => r.length));
  const colWidth = Math.floor(9000 / Math.max(1, colCount));

  const xmlRows = rows.map((row, rowIdx) => {
    const isHeader = rowIdx === 0;
    const cells = Array.from({ length: colCount }, (_, ci) => {
      const cellVal = (row[ci] || '').replace(/[*_`]/g, '').trim();
      const fill = isHeader ? theme.primary : (rowIdx % 2 === 1 ? 'FFFFFF' : theme.boxFill);
      const txtColor = isHeader ? 'FFFFFF' : theme.text;
      return `<w:tc>
        <w:tcPr>
          <w:tcW w:w="${colWidth}" w:type="dxa"/>
          <w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>
          <w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>
        </w:tcPr>
        ${makeDocxParagraph(cellVal, { font: theme.font, sizeHalfPt: 20, color: txtColor, bold: isHeader, spaceBefore: 0, spaceAfter: 0 })}
      </w:tc>`;
    }).join('');
    return `<w:tr>${cells}</w:tr>`;
  }).join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="9000" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
      </w:tblBorders>
    </w:tblPr>
    ${xmlRows}
  </w:tbl>`;
}

function generateDocxBuffer({ title = 'Document', markdownContent = '', style = 'executive' }) {
  const theme = DOCX_THEMES[style] || DOCX_THEMES.executive;
  const cleanTitle = String(title).replace(/[#*`_]/g, '').trim();
  const dateStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  const bodyParts = [];
  // Title Header Block
  bodyParts.push(makeDocxParagraph(cleanTitle, {
    font: theme.font, sizeHalfPt: 40, color: theme.primary, bold: true, spaceBefore: 0, spaceAfter: 60, borderBottom: theme.accent
  }));
  bodyParts.push(makeDocxParagraph(`Prepared for Ajay Kumar AJ  •  ${dateStr}`, {
    font: theme.font, sizeHalfPt: 18, color: theme.muted, italic: true, spaceBefore: 40, spaceAfter: 200
  }));

  const lines = String(markdownContent || '').split('\n');
  let tableBuffer = [];

  const flushTable = () => {
    if (tableBuffer.length > 0) {
      bodyParts.push(makeDocxTable(tableBuffer, theme));
      bodyParts.push(makeDocxParagraph('', { spaceBefore: 0, spaceAfter: 80 }));
      tableBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushTable();
      continue;
    }
    if (line.startsWith('```')) continue;

    // Markdown table row
    if (line.startsWith('|') && line.includes('|')) {
      const cells = line.split('|').slice(1, -1).map(c => c.trim());
      if (cells.length && !cells.every(c => /^[-:\s]+$/.test(c))) {
        tableBuffer.push(cells);
      }
      continue;
    }
    flushTable();

    if (line === '---') {
      bodyParts.push(makeDocxParagraph('', { borderBottom: 'CBD5E1', spaceBefore: 80, spaceAfter: 120 }));
    } else if (line.startsWith('# ')) {
      bodyParts.push(makeDocxParagraph(line.slice(2).replace(/[*_`]/g, ''), {
        font: theme.font, sizeHalfPt: 32, color: theme.primary, bold: true, spaceBefore: 220, spaceAfter: 100
      }));
    } else if (line.startsWith('## ')) {
      bodyParts.push(makeDocxParagraph(line.slice(3).replace(/[*_`]/g, ''), {
        font: theme.font, sizeHalfPt: 26, color: theme.accent, bold: true, spaceBefore: 180, spaceAfter: 80
      }));
    } else if (line.startsWith('### ')) {
      bodyParts.push(makeDocxParagraph(line.slice(4).replace(/[*_`]/g, ''), {
        font: theme.font, sizeHalfPt: 23, color: theme.primary, bold: true, spaceBefore: 140, spaceAfter: 60
      }));
    } else if (line.startsWith('> ')) {
      bodyParts.push(makeDocxParagraph(line.slice(2).replace(/[*_`]/g, ''), {
        font: theme.font, sizeHalfPt: 21, color: theme.text, italic: true, indentLeft: 320, shadingFill: theme.boxFill, spaceBefore: 80, spaceAfter: 100
      }));
    } else if (/^[-*•]\s+/.test(line)) {
      bodyParts.push(makeDocxParagraph('•  ' + line.replace(/^[-*•]\s+/, '').replace(/[*_`]/g, ''), {
        font: theme.font, sizeHalfPt: 22, color: theme.text, indentLeft: 360, spaceBefore: 30, spaceAfter: 60
      }));
    } else if (/^\d+\.\s+/.test(line)) {
      bodyParts.push(makeDocxParagraph(line.replace(/[*_`]/g, ''), {
        font: theme.font, sizeHalfPt: 22, color: theme.text, indentLeft: 360, spaceBefore: 30, spaceAfter: 60
      }));
    } else {
      bodyParts.push(makeDocxParagraph(line.replace(/[*_`]/g, ''), {
        font: theme.font, sizeHalfPt: 22, color: theme.text, spaceBefore: 40, spaceAfter: 110
      }));
    }
  }
  flushTable();

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n')}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr>
  </w:body>
</w:document>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'word/document.xml', data: documentXml }
  ]);
}

// ── EXCEL / GOOGLE SHEETS (.XLSX) GENERATOR ──────────────────────────────────
function colIndexToLetter(colIdx) {
  let letter = '';
  let num = colIdx + 1;
  while (num > 0) {
    const rem = (num - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

function generateXlsxBuffer({ sheets = [] }) {
  const safeSheets = (sheets && sheets.length)
    ? sheets
    : [{ name: 'Sheet1', rows: [['Status'], ['Empty']] }];

  const sheetEntries = [];
  const workbookSheetsXml = [];
  const workbookRelsXml = [];
  const contentTypeOverrides = [];

  safeSheets.forEach((sheet, idx) => {
    const sheetNum = idx + 1;
    const sheetName = String(sheet.name || `Sheet${sheetNum}`).replace(/[:\\/?*\[\]]/g, '').slice(0, 31) || `Sheet${sheetNum}`;
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    const colWidths = [];

    const rowsXml = rows.map((row, rIdx) => {
      const cells = Array.isArray(row) ? row : [row];
      const cellsXml = cells.map((val, cIdx) => {
        const ref = `${colIndexToLetter(cIdx)}${rIdx + 1}`;
        const rawStr = val === null || val === undefined ? '' : String(val);
        colWidths[cIdx] = Math.min(48, Math.max(colWidths[cIdx] || 12, rawStr.length + 4));

        const styleIdx = rIdx === 0 ? 1 : (rIdx % 2 === 0 ? 2 : 0);
        if (rIdx > 0 && typeof val === 'string' && val.startsWith('=')) {
          return `<c r="${ref}" s="${styleIdx}"><f>${escapeXml(val.slice(1))}</f></c>`;
        }
        if (rIdx > 0 && typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}" s="${styleIdx}"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t>${escapeXml(rawStr)}</t></is></c>`;
      }).join('');
      return `<row r="${rIdx + 1}"${rIdx === 0 ? ' ht="22" customHeight="1"' : ''}>${cellsXml}</row>`;
    }).join('');

    const colsXml = colWidths.length
      ? `<cols>${colWidths.map((w, ci) => `<col min="${ci + 1}" max="${ci + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;

    sheetEntries.push({ name: `xl/worksheets/sheet${sheetNum}.xml`, data: sheetXml });
    workbookSheetsXml.push(`<sheet name="${escapeXml(sheetName)}" sheetId="${sheetNum}" r:id="rId${sheetNum}"/>`);
    workbookRelsXml.push(`<Relationship Id="rId${sheetNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetNum}.xml"/>`);
    contentTypeOverrides.push(`<Override PartName="/xl/worksheets/sheet${sheetNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
  });

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border/>
    <border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFill="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheetsXml.join('')}</sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRelsXml.join('')}
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypeOverrides.join('')}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/styles.xml', data: stylesXml },
    ...sheetEntries
  ]);
}

module.exports = {
  generateDocxBuffer,
  generateXlsxBuffer
};
