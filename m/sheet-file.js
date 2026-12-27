// 엑셀(.xlsx)과 CSV를 읽어 [{ name, rows: [{ number, cells: [글자] }] }]로 돌려준다. 외부 라이브러리는 쓰지 않는다.
const MAX_FILE = 5_000_000;
const MAX_PART = 30_000_000; // 압축을 풀었을 때 한 부분의 최대 크기
const DAY_MS = 86_400_000;

export async function readSheets(file) {
  if (file.size > MAX_FILE) throw new Error('파일이 너무 큽니다. 5MB보다 작은 파일을 골라 주세요.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      return await readXlsx(bytes);
    } catch (error) {
      console.warn('엑셀 읽기 실패', error);
      throw new Error('엑셀 파일을 읽지 못했습니다. .xlsx나 CSV로 다시 저장해 올려 주세요.');
    }
  }
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error('예전 엑셀(.xls)이거나 암호가 걸린 파일입니다. 암호 없이 .xlsx로 저장해 올려 주세요.');
  return [{ name: '', rows: parseCsv(decodeText(bytes)) }];
}

function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes); // 한국어 엑셀이 기본으로 저장하는 CSV
  }
}

export function parseCsv(text) {
  const [head] = text.split(/[\r\n]/, 1);
  const mark = ['\t', ';'].find((sign) => head.includes(sign)) ?? ',';
  const rows = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { cells.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); rows.push({ number: rows.length + 1, cells }); cells = []; };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i += 1; } else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (c === mark) endCell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      endRow();
    } else cell += c;
  }
  if (cell || cells.length) endRow();
  return rows;
}

// xlsx는 XML 파일들을 묶은 zip이다. 끝에 있는 목차를 보고 필요한 부분만 푼다.
function openZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('zip 목차가 없음');
  const parts = new Map();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    parts.set(name, { method: view.getUint16(at + 10, true), packed: view.getUint32(at + 20, true), size: view.getUint32(at + 24, true), start: view.getUint32(at + 42, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async (name) => {
    const part = parts.get(name);
    if (!part) return null;
    if (part.size > MAX_PART) throw new Error('내용이 너무 큼');
    const from = part.start + 30 + view.getUint16(part.start + 26, true) + view.getUint16(part.start + 28, true);
    const data = new Blob([bytes.subarray(from, from + part.packed)]);
    const text = await new Response(part.method ? data.stream().pipeThrough(new DecompressionStream('deflate-raw')) : data).text();
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    if (tags(xml, 'parsererror').length) throw new Error(`XML 오류: ${name}`);
    return xml;
  };
}

const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];
// 한자 읽기(rPh)를 뺀 글자
const textOf = (node) => tags(node, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');

async function readXlsx(bytes) {
  const part = openZip(bytes);
  const book = await part('xl/workbook.xml');
  const targets = new Map(tags(await part('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const strings = await part('xl/sharedStrings.xml');
  const shared = strings ? tags(strings, 'si').map(textOf) : [];
  const dateStyles = readDateStyles(await part('xl/styles.xml'));
  const from1904 = ['1', 'true'].includes(tags(book, 'workbookPr')[0]?.getAttribute('date1904'));
  const sheets = [];
  for (const sheet of tags(book, 'sheet')) {
    const id = [...sheet.attributes].find((a) => a.localName === 'id' && a.prefix)?.value;
    const target = targets.get(id) ?? '';
    const xml = await part(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    if (xml) sheets.push({ name: sheet.getAttribute('name'), rows: readRows(xml, shared, dateStyles, from1904 ? 1462 : 0) });
  }
  return sheets;
}

// 칸 모양 번호마다 날짜 모양인지 알려 준다.
function readDateStyles(xml) {
  if (!xml) return [];
  const custom = new Map(tags(xml, 'numFmt').map((f) => [f.getAttribute('numFmtId'), f.getAttribute('formatCode').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')]));
  const isBuiltIn = (id) => (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 58);
  return tags(tags(xml, 'cellXfs')[0] ?? xml, 'xf').map((xf) => {
    const id = xf.getAttribute('numFmtId');
    return custom.has(id) ? /[yd]/i.test(custom.get(id)) : isBuiltIn(Number(id));
  });
}

// 엑셀은 날짜를 1899-12-30부터 센 날 수로 저장한다.
export const serialToYmd = (serial) => new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * DAY_MS).toISOString().slice(0, 10);

function readRows(xml, shared, dateStyles, shift) {
  const valueOf = (c) => {
    const value = tags(c, 'v')[0]?.textContent ?? '';
    const type = c.getAttribute('t') ?? 'n';
    if (type === 's') return shared[value] ?? '';
    if (type === 'inlineStr') return textOf(c);
    if (type === 'e') return '';
    if (type !== 'n' || !value) return value;
    const number = Number(value);
    const isDate = dateStyles[c.getAttribute('s') ?? 0] && number >= 1 && number < 200_000;
    return isDate ? serialToYmd(number + shift) : String(Number(number.toPrecision(12)));
  };
  let last = 0;
  return tags(xml, 'row').map((row) => {
    last = Number(row.getAttribute('r')) || last + 1;
    const cells = [];
    for (const c of tags(row, 'c')) {
      const letters = /^[A-Z]+/.exec(c.getAttribute('r') ?? '')?.[0];
      const column = letters ? [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1 : cells.length;
      cells[column] = valueOf(c).trim();
    }
    return { number: last, cells: Array.from(cells, (text) => text ?? '') };
  });
}
