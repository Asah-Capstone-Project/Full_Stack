// Narrow OOXML adapter for the five-column sales template. No formula evaluation.
import { inflateRawSync } from 'node:zlib';
import { posix } from 'node:path';
import { SaxesParser } from 'saxes';
import { ApiError } from './core.js';
const unsupported = () => new ApiError('UNSUPPORTED_FILE_TYPE', 415);
const MAX_EXPANDED = 30 * 1024 * 1024;
const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (b) => {
  let c = 0xffffffff;
  for (const n of b) c = crcTable[(c ^ n) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

export function readZip(buffer) {
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (
      buffer.readUInt32LE(i) === 0x06054b50 &&
      i + 22 + buffer.readUInt16LE(i + 20) === buffer.length
    ) {
      end = i;
      break;
    }
  }
  if (end < 0 || buffer.readUInt16LE(end + 4) || buffer.readUInt16LE(end + 6)) throw unsupported();
  const count = buffer.readUInt16LE(end + 10);
  let pos = buffer.readUInt32LE(end + 16),
    size = 0;
  if (count > 2000) throw new ApiError('FILE_TOO_LARGE', 413);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || buffer.readUInt32LE(pos) !== 0x02014b50) throw unsupported();
    const flags = buffer.readUInt16LE(pos + 8),
      method = buffer.readUInt16LE(pos + 10),
      expectedCRC = buffer.readUInt32LE(pos + 16);
    const packed = buffer.readUInt32LE(pos + 20),
      expanded = buffer.readUInt32LE(pos + 24);
    const nameLength = buffer.readUInt16LE(pos + 28),
      extraLength = buffer.readUInt16LE(pos + 30),
      commentLength = buffer.readUInt16LE(pos + 32),
      local = buffer.readUInt32LE(pos + 42);
    size += expanded;
    if (size > MAX_EXPANDED) throw new ApiError('FILE_TOO_LARGE', 413);
    if (
      flags & 1 ||
      ![0, 8].includes(method) ||
      pos + 46 + nameLength + extraLength + commentLength > end ||
      local + 30 > buffer.length ||
      buffer.readUInt32LE(local) !== 0x04034b50
    )
      throw unsupported();
    const name = buffer.subarray(pos + 46, pos + 46 + nameLength).toString('utf8');
    if (files.has(name) || name.startsWith('/') || name.split('/').includes('..'))
      throw unsupported();
    const offset = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    if (offset + packed > buffer.length) throw unsupported();
    let data;
    try {
      data =
        method === 0
          ? buffer.subarray(offset, offset + packed)
          : inflateRawSync(buffer.subarray(offset, offset + packed), {
              maxOutputLength: Math.max(1, expanded),
            });
    } catch {
      throw unsupported();
    }
    if (data.length !== expanded || crc32(data) !== expectedCRC) throw unsupported();
    files.set(name, data);
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}
const xml = (buffer) => {
  if (!buffer) throw unsupported();
  const parser = new SaxesParser({ xmlns: true });
  const root = { children: [] },
    stack = [root];
  parser.on('doctype', () => {
    throw unsupported();
  });
  parser.on('opentag', (tag) => {
    if (stack.length > 50) throw unsupported();
    const n = {
      name: tag.local,
      attrs: Object.fromEntries(Object.values(tag.attributes).map((a) => [a.name, a.value])),
      children: [],
      text: '',
    };
    stack.at(-1).children.push(n);
    stack.push(n);
  });
  parser.on('text', (s) => {
    stack.at(-1).text += s;
  });
  parser.on('cdata', (s) => {
    stack.at(-1).text += s;
  });
  parser.on('closetag', () => stack.pop());
  try {
    parser.write(new TextDecoder('utf-8', { fatal: true }).decode(buffer)).close();
  } catch {
    throw unsupported();
  }
  return root.children[0];
};
const child = (n, name) => n?.children.find((c) => c.name === name);
const children = (n, name) => n?.children.filter((c) => c.name === name) || [];
const stringText = (n) =>
  n
    ? n.name === 't'
      ? n.text
      : n.children
          .filter((c) => c.name !== 'rPh')
          .map(stringText)
          .join('')
    : '';
const escapeXml = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

export function workbookRows(buffer, maxRows) {
  const files = readZip(buffer),
    workbook = xml(files.get('xl/workbook.xml'));
  const relations = xml(files.get('xl/_rels/workbook.xml.rels'));
  const sheet = children(child(workbook, 'sheets'), 'sheet').find(
    (s) => s.attrs.name !== 'Petunjuk',
  );
  if (!sheet) return [];
  const relation = children(relations, 'Relationship').find(
    (r) => r.attrs.Id === sheet.attrs['r:id'],
  );
  if (!relation || relation.attrs.TargetMode === 'External') throw unsupported();
  const target = relation.attrs.Target.startsWith('/')
    ? relation.attrs.Target.slice(1)
    : posix.normalize(`xl/${relation.attrs.Target}`);
  if (!target.startsWith('xl/worksheets/')) throw unsupported();
  const shared = files.has('xl/sharedStrings.xml')
    ? children(xml(files.get('xl/sharedStrings.xml')), 'si').map(stringText)
    : [];
  const style = files.has('xl/styles.xml') ? xml(files.get('xl/styles.xml')) : null;
  const formats = new Map(
    children(child(style, 'numFmts'), 'numFmt').map((f) => [
      Number(f.attrs.numFmtId),
      f.attrs.formatCode,
    ]),
  );
  const dateStyles = children(child(style, 'cellXfs'), 'xf').map((f) => {
    const id = Number(f.attrs.numFmtId),
      format = (formats.get(id) || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
    return (
      (id >= 14 && id <= 22) ||
      (id >= 27 && id <= 36) ||
      (id >= 50 && id <= 58) ||
      /[dy]/i.test(format)
    );
  });
  const date1904 = ['1', 'true'].includes(child(workbook, 'workbookPr')?.attrs.date1904);
  const rows = [],
    used = new Set();
  for (const row of children(child(xml(files.get(target)), 'sheetData'), 'row')) {
    const number = Number(row.attrs.r);
    if (!Number.isInteger(number) || number < 1 || used.has(number)) throw unsupported();
    used.add(number);
    const cells = [];
    const cellRefs = new Set();
    for (const cell of children(row, 'c')) {
      const ref = /^([A-Z]+)(\d+)$/.exec(cell.attrs.r || '');
      if (!ref || Number(ref[2]) !== number || cellRefs.has(ref[1])) throw unsupported();
      cellRefs.add(ref[1]);
      const index = [...ref[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
      if (index > 100)
        throw new ApiError('IMPORT_VALIDATION_FAILED', 400, [
          { row: number, column: 'file', code: 'UNEXPECTED_COLUMN' },
        ]);
      let value = child(cell, 'v')?.text ?? '';
      if (child(cell, 'f')) value = '#INVALID_CELL';
      else if (cell.attrs.t === 's') value = shared[Number(value)] ?? '#INVALID_CELL';
      else if (cell.attrs.t === 'inlineStr') value = stringText(child(cell, 'is'));
      else if (cell.attrs.t === 'e' || cell.attrs.t === 'b') value = '#INVALID_CELL';
      else if (cell.attrs.t === 'd')
        value = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) ? value.slice(0, 10) : '#INVALID_CELL';
      else if (value && dateStyles[Number(cell.attrs.s || 0)]) {
        const serial = Number(value),
          base = date1904 ? '1904-01-01' : serial < 60 ? '1899-12-31' : '1899-12-30';
        value =
          Number.isFinite(serial) && serial >= 0 && serial < 2958466 && (date1904 || serial !== 60)
            ? new Date(Date.parse(base) + Math.floor(serial) * 86400000).toISOString().slice(0, 10)
            : '#INVALID_CELL';
      }
      cells[index] = value;
    }
    if (cells.some((v) => v.trim()))
      rows.push({
        row: number,
        cells: Array.from({ length: cells.length }, (_, i) => cells[i] ?? ''),
      });
    if (rows.length > maxRows + 1) break;
  }
  return rows.sort((a, b) => a.row - b.row);
}

export function writeZip(entries) {
  const chunks = [],
    directory = [];
  let offset = 0;
  for (const [path, content] of entries) {
    const name = Buffer.from(path),
      data = Buffer.from(content),
      crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    chunks.push(local, name, data);
    directory.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const cd = Buffer.concat(directory),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, cd, end]);
}
// Gaya sel template: 0 biasa, 1 judul kolom, 2 tanggal, 3 bilangan bulat, 4 uang, 5 teks, 6 teks terbungkus, 7 tebal.
const STYLE = { header: 1, date: 2, integer: 3, money: 4, text: 5, wrap: 6, bold: 7 };
const STYLES_XML =
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="8">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>' +
  '<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

const columnName = (index) => {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

function sheetXml(sheet, ns) {
  const views = sheet.freezeHeader
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    : '';
  const cols = sheet.columns?.length
    ? `<cols>${sheet.columns
        .map((c, i) => {
          const style = c.style ? ` style="${STYLE[c.style]}"` : '';
          return `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"${style}/>`;
        })
        .join('')}</cols>`
    : '';
  const rows = sheet.rows
    .map((r, j) => {
      const cells = r
        .map((cell, k) => {
          if (cell === null || cell === undefined || cell === '') return '';
          const { v, s } = typeof cell === 'object' ? cell : { v: cell };
          const style = s ? ` s="${STYLE[s]}"` : '';
          return `<c r="${columnName(k)}${j + 1}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`;
        })
        .join('');
      return `<row r="${j + 1}">${cells}</row>`;
    })
    .join('');
  const checks = sheet.validations?.length
    ? `<dataValidations count="${sheet.validations.length}">${sheet.validations
        .map((d) => {
          const error = d.strict
            ? `showErrorMessage="1" errorTitle="${escapeXml(d.errorTitle)}" error="${escapeXml(d.error)}"`
            : 'showErrorMessage="0"';
          return `<dataValidation type="list" allowBlank="1" ${error} sqref="${d.range}"><formula1>"${escapeXml(d.list.join(','))}"</formula1></dataValidation>`;
        })
        .join('')}</dataValidations>`
    : '';
  return `<worksheet xmlns="${ns}">${views}${cols}<sheetData>${rows}</sheetData>${checks}</worksheet>`;
}

export function makeWorkbook(sheets) {
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const styles = sheets.length + 1;
  return writeZip([
    [
      '[Content_Types].xml',
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    ],
    [
      '_rels/.rels',
      `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `<workbook xmlns="${ns}" xmlns:r="${office}"><sheets>${sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="${rel}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${office}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${styles}" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ['xl/styles.xml', STYLES_XML],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, ns)]),
  ]);
}
