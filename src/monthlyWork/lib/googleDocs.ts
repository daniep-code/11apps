import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { GeneratedCall, getCallLanguageOption } from '../types';

export interface ExportDocumentInput {
  title: string;
  description: string;
  calls: GeneratedCall[];
  defaultLanguage?: string;
}

export function getCallHeading(callNumber: number, languageCode?: string): string {
  const lang = getCallLanguageOption(languageCode);
  return `${lang.callHeadingWord} ${callNumber}`;
}

export function getSpeakerPrefix(
  speakerRole: 'agent' | 'person',
  personName: string,
  languageCode?: string
): string {
  const lang = getCallLanguageOption(languageCode);
  return speakerRole === 'agent'
    ? `${lang.agentLabel}:`
    : `${personName.trim() || lang.defaultPersonLabel}:`;
}

export function formatDocumentAsPlainText(doc: ExportDocumentInput): string {
  const parts: string[] = [];
  if (doc.title.trim()) {
    parts.push(doc.title.trim());
  }
  if (doc.description.trim()) {
    parts.push(doc.description.trim());
  }

  doc.calls.forEach((call, index) => {
    const callLang = call.language || doc.defaultLanguage;
    const callHeading = getCallHeading(index + 1, callLang);
    const callLines = call.lines.map(
      line => `${getSpeakerPrefix(line.speakerRole, call.personName, callLang)} ${line.text}`
    );
    parts.push([callHeading, ...callLines].join('\n'));
  });

  return parts.join('\n\n');
}

export async function downloadDocxFile(docData: ExportDocumentInput): Promise<void> {
  const children: Paragraph[] = [];

  if (docData.title.trim()) {
    children.push(
      new Paragraph({
        text: docData.title.trim(),
        heading: HeadingLevel.TITLE,
        spacing: { after: 200 },
      })
    );
  }

  if (docData.description.trim()) {
    const descLines = docData.description.trim().split(/\r?\n/);
    descLines.forEach((line, idx) => {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 22 })],
          spacing: { after: idx === descLines.length - 1 ? 320 : 120 },
        })
      );
    });
  }

  docData.calls.forEach((call, index) => {
    const callLang = call.language || docData.defaultLanguage;
    children.push(
      new Paragraph({
        text: getCallHeading(index + 1, callLang),
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 320, after: 160 },
      })
    );

    call.lines.forEach(line => {
      const prefix = getSpeakerPrefix(line.speakerRole, call.personName, callLang);
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${prefix} `, bold: true, size: 22 }),
            new TextRun({ text: line.text, size: 22 }),
          ],
          spacing: { after: 100 },
        })
      );
    });
  });

  const wordDoc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  const safeFileName = (docData.title.trim() || 'monthly-work-transcripts')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'monthly-work-transcripts';

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileName}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
