import { PDFDocument, PDFImage, StandardFonts, rgb } from 'pdf-lib';
import type { EvaluationRecord, RevisionApprovalMethod, ThesisRecord } from '../types/portal';
import { formatDateTimeId } from './format';
import { generateAcademicPdfBlob } from './pdfGenerator';

export async function createProposalResultPdf(
  sourceBlob: Blob,
  thesis: ThesisRecord,
  result: EvaluationRecord,
): Promise<Blob> {
  const proposal = await PDFDocument.load(await sourceBlob.arrayBuffer());
  const sheet = generateAcademicPdfBlob({
    title: 'LEMBAR HASIL SIDANG PROPOSAL',
    subtitle: `${thesis.studentName} (NRP ${thesis.studentNim})`,
    lines: [
      `Judul: ${thesis.newTitle ?? thesis.title}`,
      `Periode: ${thesis.semester}`,
      `Hasil sidang: ${result.status}`,
      `Tanggal hasil: ${formatDateTimeId(result.evaluatedAt)}`,
    ],
  });
  const resultPdf = await PDFDocument.load(await sheet.arrayBuffer());
  const [resultPage] = await proposal.copyPages(resultPdf, [0]);
  proposal.addPage(resultPage);
  return new Blob([new Uint8Array(await proposal.save())], { type: 'application/pdf' });
}

function toPdfSafe(text: string): string {
  return text
    .replace(/[—–]/g, '-')
    .replace(/[•·]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, ' ');
}

function wrapByLength(text: string, maxChars: number): string[] {
  const clean = toPdfSafe(text).trim();
  if (!clean) return ['-'];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface SignedRevisionPdfParams {
  sourceBlob: Blob;
  proposalTitle: string;
  studentName: string;
  studentNim: string;
  versionLabel: string;
  signerName: string;
  signerIdentifier: string;
  signerRole: string;
  signedAtIso: string;
  notes: string;
  approvalMethod: RevisionApprovalMethod;
  signaturePngDataUrl?: string;
  useAiAutoPlacement?: boolean;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  if (!header.startsWith('data:image/png')) return null;
  try {
    const binary = atob(dataUrl.slice(commaIdx + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function fitInsideBox(
  imgW: number,
  imgH: number,
  maxW: number,
  maxH: number,
): { width: number; height: number } {
  if (imgW <= 0 || imgH <= 0) return { width: maxW, height: maxH };
  const scale = Math.min(maxW / imgW, maxH / imgH);
  return { width: imgW * scale, height: imgH * scale };
}

/**
 * Loads the student's proposal/revision PDF, optionally stamps the lecturer's PNG
 * signature via local AI auto-placement onto the last proposal page, and appends
 * an electronic endorsement sheet.
 */
export async function createSignedRevisionPdf(
  params: SignedRevisionPdfParams,
): Promise<Blob> {
  let pdfDoc: PDFDocument;
  try {
    const existingBytes = await params.sourceBlob.arrayBuffer();
    pdfDoc = await PDFDocument.load(existingBytes);
  } catch {
    const fallbackBlob = generateAcademicPdfBlob({
      title: `REVISI PROPOSAL TUGAS AKHIR - ${params.versionLabel}`,
      subtitle: `${params.studentName} (${params.studentNim})`,
      lines: [`Judul: ${params.proposalTitle}`],
    });
    pdfDoc = await PDFDocument.load(await fallbackBlob.arrayBuffer());
  }

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSignature = await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic);

  let embeddedPng: PDFImage | null = null;
  if (params.signaturePngDataUrl) {
    const pngBytes = dataUrlToUint8Array(params.signaturePngDataUrl);
    if (pngBytes) {
      try {
        embeddedPng = await pdfDoc.embedPng(pngBytes);
      } catch {
        embeddedPng = null;
      }
    }
  }

  const navy = rgb(0.06, 0.16, 0.4);
  const ink = rgb(0.05, 0.11, 0.19);
  const muted = rgb(0.32, 0.38, 0.46);
  const border = rgb(0.75, 0.82, 0.92);
  const softBg = rgb(0.95, 0.97, 1);
  const successGreen = rgb(0.09, 0.4, 0.2);

  // Stamp lecturer signature directly on the last page of the proposal PDF (AI Auto-Placement placeholder)
  if (pdfDoc.getPageCount() > 0 && (embeddedPng || params.useAiAutoPlacement)) {
    const lastProposalPage = pdfDoc.getPage(pdfDoc.getPageCount() - 1);
    const { width: lastWidth } = lastProposalPage.getSize();
    const stampW = 196;
    const stampH = 90;
    const stampX = Math.max(36, lastWidth - stampW - 36);
    const stampY = 34;

    lastProposalPage.drawRectangle({
      x: stampX,
      y: stampY,
      width: stampW,
      height: stampH,
      color: rgb(1, 1, 1),
      borderColor: navy,
      borderWidth: 1,
    });
    lastProposalPage.drawText(toPdfSafe('TTD DOSEN (AI AUTO-PLACEMENT)'), {
      x: stampX + 10,
      y: stampY + stampH - 14,
      size: 7,
      font: fontBold,
      color: navy,
    });

    if (embeddedPng) {
      const dims = fitInsideBox(embeddedPng.width, embeddedPng.height, stampW - 20, 40);
      lastProposalPage.drawImage(embeddedPng, {
        x: stampX + (stampW - dims.width) / 2,
        y: stampY + 30 + (40 - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
    } else {
      lastProposalPage.drawText(toPdfSafe(params.signerName.slice(0, 28)), {
        x: stampX + 12,
        y: stampY + 46,
        size: 11,
        font: fontSignature,
        color: navy,
      });
    }

    lastProposalPage.drawText(toPdfSafe(params.signerName.slice(0, 36)), {
      x: stampX + 10,
      y: stampY + 18,
      size: 7.5,
      font: fontBold,
      color: ink,
    });
    lastProposalPage.drawText(toPdfSafe(formatDateTimeId(params.signedAtIso)), {
      x: stampX + 10,
      y: stampY + 8,
      size: 6.5,
      font: fontRegular,
      color: muted,
    });
  }

  const page = pdfDoc.addPage([595, 842]);

  // Header band
  page.drawRectangle({ x: 48, y: 734, width: 499, height: 64, color: navy });
  page.drawText(toPdfSafe('INSTITUT SAINS DAN TEKNOLOGI TERPADU SURABAYA (ISTTS)'), {
    x: 64,
    y: 774,
    size: 11,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(toPdfSafe('LEMBAR PENGESAHAN REVISI PROPOSAL TUGAS AKHIR'), {
    x: 64,
    y: 752,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  // Proposal info
  let cursorY = 702;
  const drawMeta = (label: string, value: string) => {
    page.drawText(toPdfSafe(label), { x: 48, y: cursorY, size: 9.5, font: fontBold, color: muted });
    cursorY -= 15;
    for (const line of wrapByLength(value, 78).slice(0, 4)) {
      page.drawText(line, { x: 48, y: cursorY, size: 11, font: fontRegular, color: ink });
      cursorY -= 15;
    }
    cursorY -= 8;
  };

  drawMeta('MAHASISWA', `${params.studentName} (NRP ${params.studentNim})`);
  drawMeta('JUDUL PROPOSAL', params.proposalTitle);
  drawMeta('DOKUMEN DISAHKAN', params.versionLabel);

  // Electronic signature box
  const boxTop = cursorY - 6;
  const boxHeight = 250;
  const boxY = boxTop - boxHeight;

  page.drawRectangle({
    x: 48,
    y: boxY,
    width: 499,
    height: boxHeight,
    color: softBg,
    borderColor: navy,
    borderWidth: 1.5,
  });

  page.drawText(toPdfSafe('STATUS PENGESAHAN ELEKTRONIK'), {
    x: 66,
    y: boxTop - 24,
    size: 9.5,
    font: fontBold,
    color: navy,
  });

  const methodHeadline =
    params.approvalMethod === 'qr-opsional'
      ? 'DISETUJUI MELALUI PEMINDAIAN QR CODE (PENGGANTI TTD DOSEN)'
      : 'DISETUJUI LANGSUNG OLEH DOSEN PEMBIMBING';

  page.drawText(toPdfSafe(methodHeadline), {
    x: 66,
    y: boxTop - 42,
    size: 10.5,
    font: fontBold,
    color: successGreen,
  });

  page.drawLine({
    start: { x: 66, y: boxTop - 54 },
    end: { x: 529, y: boxTop - 54 },
    thickness: 0.75,
    color: border,
  });

  // Signature block
  page.drawText(toPdfSafe('TANDA TANGAN ELEKTRONIK TERVERIFIKASI:'), {
    x: 66,
    y: boxTop - 74,
    size: 9,
    font: fontBold,
    color: muted,
  });

  const sigBoxX = 66;
  const sigBoxY = boxTop - 138;
  const sigBoxW = 280;
  const sigBoxH = 56;

  page.drawRectangle({
    x: sigBoxX,
    y: sigBoxY,
    width: sigBoxW,
    height: sigBoxH,
    color: rgb(1, 1, 1),
    borderColor: border,
    borderWidth: 1,
  });

  if (embeddedPng) {
    const dims = fitInsideBox(embeddedPng.width, embeddedPng.height, sigBoxW - 24, sigBoxH - 12);
    page.drawImage(embeddedPng, {
      x: sigBoxX + (sigBoxW - dims.width) / 2,
      y: sigBoxY + (sigBoxH - dims.height) / 2,
      width: dims.width,
      height: dims.height,
    });
  } else {
    page.drawText(toPdfSafe(params.signerName), {
      x: 78,
      y: boxTop - 114,
      size: 13,
      font: fontSignature,
      color: navy,
    });
  }

  page.drawText(
    toPdfSafe(`${params.signerRole} - NIDN ${params.signerIdentifier}`),
    { x: 66, y: boxTop - 154, size: 10, font: fontBold, color: ink },
  );
  page.drawText(
    toPdfSafe(`Disahkan pada: ${formatDateTimeId(params.signedAtIso)}`),
    { x: 66, y: boxTop - 170, size: 9.5, font: fontRegular, color: muted },
  );
  if (params.useAiAutoPlacement) {
    page.drawText(toPdfSafe('Penempatan TTD: AI Auto-Placement (Simulasi Lokal)'), {
      x: 360,
      y: boxTop - 114,
      size: 8.5,
      font: fontBold,
      color: navy,
    });
  }

  page.drawText(toPdfSafe('CATATAN PENGESAHAN:'), {
    x: 66,
    y: boxTop - 190,
    size: 9,
    font: fontBold,
    color: muted,
  });

  let noteY = boxTop - 206;
  for (const part of wrapByLength(params.notes, 74).slice(0, 3)) {
    page.drawText(part, { x: 66, y: noteY, size: 9.5, font: fontRegular, color: ink });
    noteY -= 14;
  }

  page.drawText(
    toPdfSafe(
      'Dokumen ini disahkan secara digital pada Portal Tugas Akhir ISTTS.',
    ),
    { x: 48, y: 54, size: 8.5, font: fontRegular, color: muted },
  );

  const signedBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(signedBytes)], { type: 'application/pdf' });
}
