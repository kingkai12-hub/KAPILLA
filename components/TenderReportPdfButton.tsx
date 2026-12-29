'use client';

import { useState } from 'react';
import { FileDown } from 'lucide-react';
import type { TenderReport } from '@/lib/tenders';
import { tenderStatusLabel } from '@/lib/tender-statuses';
import { loadPdfLogo, type PdfLogo } from '@/lib/pdf-logo';
import { saveOrShare, useIsNativeShell } from '@/lib/native-file';
import PdfPreviewModal from '@/components/PdfPreviewModal';

const COMPANY_NAME = 'KAPILLA GROUP LTD';

const COMPANY_CONTACTS = [
  'P.O Box 71729, Sea Cliff Village',
  'Dar es Salaam, Tanzania',
  'Tel: +255 756 656 218 / +255 766 724 062',
  'Email: info@kapillagroup.co.tz',
];

const PERIOD_WORD: Record<string, string> = {
  day: 'Daily',
  week: 'Weekly',
  month: 'Monthly',
  quarter: 'Quarterly',
  year: 'Yearly',
  all: '',
};

// Brand colours used across the report document.
const INDIGO: [number, number, number] = [79, 70, 229];
const BLUE: [number, number, number] = [37, 99, 235];
const INK: [number, number, number] = [11, 31, 58];
const MUTED: [number, number, number] = [46, 99, 168];
const HAIRLINE: [number, number, number] = [231, 237, 246];
const TINT: [number, number, number] = [244, 247, 251];
const ZEBRA: [number, number, number] = [247, 249, 252];

interface Ctx {
  setFontSize: (n: number) => void;
  setFont: (name: string, style?: string) => void;
  setTextColor: (r: number, g?: number, b?: number) => void;
  setFillColor: (r: number, g?: number, b?: number) => void;
  setDrawColor: (r: number, g?: number, b?: number) => void;
  setLineWidth: (n: number) => void;
  text: (t: string, x: number, y: number, o?: { align?: string }) => void;
  rect: (x: number, y: number, w: number, h: number, style?: string) => void;
  line: (x1: number, y1: number, x2: number, y2: number) => void;
  getTextWidth: (t: string) => number;
  setPage: (n: number) => void;
  getNumberOfPages: () => number;
  addImage: (dataUrl: string, format: string, x: number, y: number, w: number, h: number) => void;
  internal: { pageSize: { getWidth: () => number; getHeight: () => number } };
}

function downloadUrl(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function ordinal(n: number): string {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]}`;
}

function fmtDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** e.g. "28TH DECEMBER, 2026" */
function fmtLongDate(value: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  const day = ordinal(d.getDate()).toUpperCase();
  const month = d.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase();
  return `${day} ${month}, ${d.getFullYear()}`;
}

/** Trim text with an ellipsis so it never overflows a fixed-width cell. */
function fit(d: Ctx, text: string, maxWidth: number): string {
  if (d.getTextWidth(text) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && d.getTextWidth(`${t}…`) > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

/** Draw a left-to-right gradient band (jsPDF has no native gradient). */
function gradientBand(
  d: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  from: [number, number, number],
  to: [number, number, number]
) {
  const steps = 72;
  const sw = w / steps;
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    d.setFillColor(
      Math.round(from[0] + (to[0] - from[0]) * t),
      Math.round(from[1] + (to[1] - from[1]) * t),
      Math.round(from[2] + (to[2] - from[2]) * t)
    );
    d.rect(x + i * sw, y, sw + 0.6, h, 'F');
  }
}

/** One label/value cell in the report header grid. */
function infoCell(
  d: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string
) {
  const labelW = 92;
  d.setDrawColor(...HAIRLINE);
  d.setLineWidth(0.6);
  d.setFillColor(...TINT);
  d.rect(x, y, labelW, h, 'FD');
  d.setFillColor(255, 255, 255);
  d.rect(x + labelW, y, w - labelW, h, 'FD');

  d.setFontSize(6.3);
  d.setFont('helvetica', 'bold');
  d.setTextColor(...MUTED);
  d.text(label.toUpperCase(), x + 4, y + h / 2 + 2);

  d.setFontSize(7.4);
  d.setFont('helvetica', 'bold');
  d.setTextColor(...INK);
  d.text(fit(d, value, w - labelW - 8), x + labelW + 4, y + h / 2 + 2.4);
}

/**
 * Draws the company letterhead — logo on the left, company name and contact
 * details on the right — followed by a rule. Returns the y position where the
 * report body should start.
 */
function drawLetterhead(d: Ctx, pageW: number, margin: number, logo: PdfLogo | null): number {
  const left = margin;
  const right = pageW - margin;
  const top = 32;
  const logoH = 46;

  if (logo) {
    const logoW = (logo.width / logo.height) * logoH;
    d.addImage(logo.dataUrl, 'PNG', left, top, logoW, logoH);
  }

  d.setFont('helvetica', 'bold');
  d.setFontSize(13);
  d.setTextColor(...INK);
  d.text(COMPANY_NAME, right, top + 13, { align: 'right' });

  d.setFont('helvetica', 'normal');
  d.setFontSize(7.4);
  d.setTextColor(...MUTED);
  let y = top + 13;
  for (const line of COMPANY_CONTACTS) {
    y += 10;
    d.text(line, right, y, { align: 'right' });
  }

  const ruleY = Math.max(top + logoH, y + 8);
  d.setDrawColor(...INK);
  d.setLineWidth(1);
  d.line(left, ruleY, right, ruleY);
  d.setDrawColor(...INDIGO);
  d.setLineWidth(2.6);
  d.line(left, ruleY, left + 96, ruleY);

  return ruleY + 14;
}

export default function TenderReportPdfButton({ report }: { report: TenderReport }) {
  const [busy, setBusy] = useState(false);
  const native = useIsNativeShell();
  const [preview, setPreview] = useState<{ blob: Blob; url: string; name: string } | null>(null);

  function closePreview() {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }

  async function save() {
    if (!preview) return;
    // In the Android app a download link is ignored, so save + share instead.
    if (native && (await saveOrShare(preview.blob, preview.name, 'Save or share report'))) return;
    downloadUrl(preview.url, preview.name);
  }

  async function generate() {
    setBusy(true);
    try {
      const jspdfModule = await import('jspdf');
      const atModule = await import('jspdf-autotable');
      const JsPDF =
        (jspdfModule as unknown as { jsPDF?: unknown }).jsPDF ??
        (jspdfModule as unknown as { default?: unknown }).default;
      const autoTable = ((atModule as unknown as { default?: unknown }).default ?? atModule) as (
        doc: unknown,
        options: Record<string, unknown>
      ) => void;

      const doc = new (JsPDF as new (opts: Record<string, unknown>) => unknown)({
        unit: 'pt',
        format: 'a4',
        orientation: 'portrait',
      });
      const d = doc as unknown as Ctx;

      const pageW = d.internal.pageSize.getWidth();
      const margin = 34;
      const contentW = pageW - margin * 2;
      const generated = new Date();

      // Letterhead — brand logo on the left, company details on the right.
      const logo = await loadPdfLogo();
      const bandY = drawLetterhead(d, pageW, margin, logo);

      // Title band
      const bandH = 26;
      gradientBand(d, margin, bandY, contentW, bandH, INDIGO, BLUE);
      const periodWord = PERIOD_WORD[report.period] ?? '';
      const title = `${periodWord} Tender Application Report`.trim().toUpperCase();
      d.setFontSize(11.5);
      d.setFont('helvetica', 'bold');
      d.setTextColor(255, 255, 255);
      d.text(title, pageW / 2, bandY + bandH / 2 + 4, { align: 'center' });

      // Reporting range: use the actual date window when the period has one.
      const reportingRange = report.from
        ? `${fmtLongDate(report.from)} TO ${fmtLongDate(report.to)}`
        : 'ALL TIME';

      // Header info grid (2 x 2)
      const infoY = bandY + bandH + 6;
      const cellH = 19;
      const half = contentW / 2;
      const rangeLabel = report.period === 'month' ? 'Reporting Month' : 'Reporting Week';
      infoCell(d, margin, infoY, half, cellH, 'Company Name', COMPANY_NAME);
      infoCell(d, margin + half, infoY, half, cellH, rangeLabel, reportingRange);
      infoCell(d, margin, infoY + cellH, half, cellH, 'Prepared By', report.preparedBy || '—');
      infoCell(d, margin + half, infoY + cellH, half, cellH, 'Report Date', fmtLongDate(generated));

      // Section subtitle
      const subY = infoY + cellH * 2 + 22;
      d.setFontSize(10);
      d.setFont('helvetica', 'bold');
      d.setTextColor(...INK);
      d.text('TENDER APPLICATIONS', pageW / 2, subY, { align: 'center' });
      d.setDrawColor(...INDIGO);
      d.setLineWidth(1.4);
      d.line(pageW / 2 - 62, subY + 4, pageW / 2 + 62, subY + 4);

      // Main table
      autoTable(doc, {
        startY: subY + 14,
        margin: { left: margin, right: margin },
        theme: 'grid',
        headStyles: {
          fillColor: INDIGO,
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7,
          halign: 'left',
        },
        footStyles: {
          fillColor: TINT,
          textColor: INK,
          fontStyle: 'bold',
          fontSize: 7,
        },
        styles: {
          fontSize: 7,
          cellPadding: 3.2,
          lineColor: HAIRLINE,
          lineWidth: 0.6,
          textColor: INK,
          valign: 'middle',
        },
        alternateRowStyles: { fillColor: ZEBRA },
        columnStyles: {
          0: { cellWidth: 28, halign: 'center' },
          1: { cellWidth: 92 },
          2: { cellWidth: 96 },
          3: { cellWidth: 140 },
          4: { cellWidth: 60, halign: 'center' },
          5: { cellWidth: 62 },
          6: { cellWidth: 49 },
        },
        head: [
          [
            'S/N',
            'Tender No. / Reference',
            'Procuring Entity',
            'Tender Description',
            'Source / Portal',
            'Submission Date',
            'Status',
          ],
        ],
        body: report.rows.map((row, index) => [
          String(index + 1),
          row.referenceNo || '—',
          row.entity,
          row.title,
          row.source || '—',
          fmtDate(row.submittedDate),
          tenderStatusLabel(row.status),
        ]),
        foot: [
          [
            { content: 'TOTAL', colSpan: 5, styles: { halign: 'right' } },
            { content: String(report.totals.total), styles: { halign: 'center' } },
            { content: `${report.totals.won} won`, styles: { halign: 'center' } },
          ],
        ],
        showFoot: 'lastPage',
      });

      // Footer on every page
      const pageH = d.internal.pageSize.getHeight();
      const pageCount = d.getNumberOfPages();
      for (let i = 1; i <= pageCount; i += 1) {
        d.setPage(i);
        d.setDrawColor(...HAIRLINE);
        d.setLineWidth(0.6);
        d.line(margin, pageH - 28, pageW - margin, pageH - 28);
        d.setFontSize(6.5);
        d.setFont('helvetica', 'normal');
        d.setTextColor(150, 160, 175);
        d.text(`${COMPANY_NAME} — Confidential`, margin, pageH - 16);
        d.text(`Generated ${generated.toLocaleString()}`, pageW / 2, pageH - 16, {
          align: 'center',
        });
        d.text(`Page ${i} of ${pageCount}`, pageW - margin, pageH - 16, { align: 'right' });
      }

      const safe = report.label.replace(/[^a-z0-9\-]+/gi, '-');
      const fileName = `kapilla-tender-report-${safe}.pdf`;
      const blob = (doc as unknown as { output: (type: 'blob') => Blob }).output('blob');
      // Always preview first — including inside the app, where pdf.js renders it.
      setPreview({ blob, url: URL.createObjectURL(blob), name: fileName });
    } catch (error) {
      console.error('[PDF] tender report failed', error);
      alert('Could not generate the PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={generate}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <FileDown className="h-4 w-4" />
        {busy ? 'Generating…' : 'Preview PDF'}
      </button>
      <PdfPreviewModal
        open={preview !== null}
        onClose={closePreview}
        title="Tender report"
        src={preview?.url ?? null}
        onSave={save}
      />
    </>
  );
}
