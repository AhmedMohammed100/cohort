import type { AssistantFile } from './assistantFiles';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function utf8(value: string): number[] {
  const bytes: number[] = [];
  for (const char of value) {
    const n = char.codePointAt(0)!;
    if (n < 128) bytes.push(n);
    else if (n < 2048) bytes.push(192 | n >> 6, 128 | n & 63);
    else if (n < 65536) bytes.push(224 | n >> 12, 128 | n >> 6 & 63, 128 | n & 63);
    else bytes.push(240 | n >> 18, 128 | n >> 12 & 63, 128 | n >> 6 & 63, 128 | n & 63);
  }
  return bytes;
}
export function bytesToBase64(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = bytes[i] << 16 | (bytes[i + 1] || 0) << 8 | (bytes[i + 2] || 0);
    out += alphabet[n >> 18 & 63] + alphabet[n >> 12 & 63] + (i + 1 < bytes.length ? alphabet[n >> 6 & 63] : '=') + (i + 2 < bytes.length ? alphabet[n & 63] : '=');
  }
  return out;
}
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
function zip(entries: [string, string][]): number[] {
  const out: number[] = [], central: number[] = [];
  const put = (a: number[], n: number, count: number) => { for (let i = 0; i < count; i++) a.push(n >>> (8 * i) & 255); };
  const crc = (data: number[]) => { let c = -1; for (const b of data) { c ^= b; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ -1) >>> 0; };
  for (const [name, content] of entries) {
    const key = utf8(name), data = utf8(content), sum = crc(data), offset = out.length;
    put(out, 0x04034b50, 4); put(out, 20, 2); put(out, 0, 2); put(out, 0, 2); put(out, 0, 4); put(out, sum, 4); put(out, data.length, 4); put(out, data.length, 4); put(out, key.length, 2); put(out, 0, 2); out.push(...key, ...data);
    put(central, 0x02014b50, 4); put(central, 20, 2); put(central, 20, 2); put(central, 0, 2); put(central, 0, 2); put(central, 0, 4); put(central, sum, 4); put(central, data.length, 4); put(central, data.length, 4); put(central, key.length, 2); put(central, 0, 2); put(central, 0, 2); put(central, 0, 2); put(central, 0, 2); put(central, 0, 4); put(central, offset, 4); central.push(...key);
  }
  const start = out.length; out.push(...central); put(out, 0x06054b50, 4); put(out, 0, 4); put(out, entries.length, 2); put(out, entries.length, 2); put(out, central.length, 4); put(out, start, 4); put(out, 0, 2); return out;
}
function word(text: string): number[] {
  const paragraphs = text.split('\n').map(line => '<w:p><w:r><w:t xml:space="preserve">' + xml(line) + '</w:t></w:r></w:p>').join('');
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paragraphs + '<w:sectPr/></w:body></w:document>'],
  ]);
}
function pdf(text: string): number[] {
  const normalized = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/•/g, '-').replace(/[^\x20-\x7e\n]/g, '?');
  const lines: string[] = [];
  for (const paragraph of normalized.split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/)) {
      while (word.length > 78) { if (line) { lines.push(line); line = ''; } lines.push(word.slice(0, 78)); word = word.slice(78); }
      if (line && (line + ' ' + word).length > 78) { lines.push(line); line = ''; }
      line += (line && word ? ' ' : '') + word;
    }
    lines.push(line);
  }
  const pages: string[][] = []; for (let i = 0; i < lines.length; i += 48) pages.push(lines.slice(i, i + 48));
  const objects: string[] = ['', '<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const ids: number[] = [];
  for (const page of pages) {
    const id = objects.length; ids.push(id);
    const stream = 'BT /F1 11 Tf 14 TL 48 790 Td\n' + page.map((line, i) => (i ? 'T* ' : '') + '(' + line.replace(/([\\()])/g, '\\$1') + ') Tj').join('\n') + '\nET';
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (id + 1) + ' 0 R >>', '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
  }
  objects[2] = '<< /Type /Pages /Count ' + ids.length + ' /Kids [' + ids.map(id => id + ' 0 R').join(' ') + '] >>';
  let out = '%PDF-1.4\n'; const offsets = [0];
  for (let i = 1; i < objects.length; i++) { offsets.push(out.length); out += i + ' 0 obj\n' + objects[i] + '\nendobj\n'; }
  const xref = out.length; out += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n' + offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return utf8(out);
}
export function createAssistantDocument(text: string, format: 'docx' | 'pdf'): AssistantFile {
  const bytes = format === 'docx' ? word(text) : pdf(text);
  return { name: 'Study-notes-' + Date.now() + '.' + format, mimeType: format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf', base64: bytesToBase64(bytes) };
}

export type TextFormat = { font: 'Arial' | 'Georgia' | 'Courier New'; size: number; bold: boolean; italic: boolean; underline: boolean; heading: number };
export type TextRun = { text: string; format: TextFormat };
export const defaultTextFormat: TextFormat = { font: 'Arial', size: 12, bold: false, italic: false, underline: false, heading: 0 };

export function createFormattedDocument(runs: TextRun[], title: string, format: 'docx' | 'pdf'): AssistantFile {
  const metadata = bytesToBase64(utf8(JSON.stringify(runs)));
  let bytes: number[];
  if (format === 'docx') {
    const paragraphs: string[] = [];
    let current = '';
    let paragraphHeading = 0;
    const flush = () => { paragraphs.push('<w:p>' + (paragraphHeading ? '<w:pPr><w:pStyle w:val="Heading' + paragraphHeading + '"/></w:pPr>' : '') + current + '</w:p>'); current = ''; paragraphHeading = 0; };
    for (const run of runs) {
      const f = run.format;
      const properties = '<w:rPr><w:rFonts w:ascii="' + xml(f.font) + '" w:hAnsi="' + xml(f.font) + '"/>' +
        (f.bold || f.heading ? '<w:b/>' : '') + (f.italic ? '<w:i/>' : '') + (f.underline ? '<w:u w:val="single"/>' : '') +
        '<w:sz w:val="' + Math.round((f.heading ? [12, 24, 18, 14][f.heading] || f.size : f.size) * 2) + '"/></w:rPr>';
      const lines = run.text.split('\n');
      lines.forEach((line, i) => {
        if (i) flush();
        if (!current && f.heading) paragraphHeading = f.heading;
        if (line) current += '<w:r>' + properties + '<w:t xml:space="preserve">' + xml(line) + '</w:t></w:r>';
      });
    }
    flush();
    bytes = zip([
      ['cohort-format.json', JSON.stringify(runs)],
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paragraphs.join('') + '<w:sectPr/></w:body></w:document>'],
    ]);
  } else {
    const fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic', 'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'];
    const objects = ['', '<< /Type /Catalog /Pages 2 0 R >>', ''];
    fonts.forEach(font => objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /' + font + ' >>'));
    const streams: string[] = [];
    let stream = '', x = 48, y = 790, lineHeight = 18;
    const newline = () => { x = 48; y -= lineHeight; lineHeight = 18; if (y < 48) { streams.push(stream); stream = ''; y = 790; } };
    for (const run of runs) {
      const f = run.format, size = f.heading ? [12, 24, 18, 14][f.heading] || f.size : f.size;
      const family = f.font === 'Georgia' ? 4 : f.font === 'Courier New' ? 8 : 0;
      const font = family + ((f.bold || !!f.heading) ? 1 : 0) + (f.italic ? 2 : 0);
      const text = run.text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\n]/g, '?');
      for (const ch of text) {
        if (ch === '\n') { newline(); continue; }
        const width = size * (f.font === 'Courier New' ? 0.6 : 0.56);
        if (x + width > 546) newline();
        lineHeight = Math.max(lineHeight, size * 1.4);
        const escaped = ch.replace(/[\\()]/g, '\\$&');
        stream += 'BT /F' + (font + 1) + ' ' + size + ' Tf 1 0 0 1 ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Tm (' + escaped + ') Tj ET\n';
        if (f.underline) stream += (x.toFixed(2) + ' ' + (y - 2).toFixed(2) + ' m ' + (x + width).toFixed(2) + ' ' + (y - 2).toFixed(2) + ' l S\n');
        x += width;
      }
    }
    streams.push(stream);
    const ids: number[] = [];
    const resources = fonts.map((_, i) => '/F' + (i + 1) + ' ' + (i + 3) + ' 0 R').join(' ');
    for (const content of streams) {
      const id = objects.length; ids.push(id);
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << ' + resources + ' >> >> /Contents ' + (id + 1) + ' 0 R >>', '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream');
    }
    objects[2] = '<< /Type /Pages /Count ' + ids.length + ' /Kids [' + ids.map(id => id + ' 0 R').join(' ') + '] >>';
    let out = '%PDF-1.4\n'; const offsets: number[] = [];
    for (let i = 1; i < objects.length; i++) { offsets.push(out.length); out += i + ' 0 obj\n' + objects[i] + '\nendobj\n'; }
    out += '%COHORT_FORMAT:' + metadata + '\n';
    const xref = out.length;
    out += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n' + offsets.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    bytes = utf8(out);
  }
  const name = title.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 100) || 'Class document';
  return { name: name + '.' + format, mimeType: format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf', base64: bytesToBase64(bytes) };
}
