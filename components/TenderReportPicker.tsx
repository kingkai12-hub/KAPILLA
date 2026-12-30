'use client';

import { useState } from 'react';
import { CalendarRange, CalendarDays, Loader2, FileDown } from 'lucide-react';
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
  week: 'Weekly',
  month: 'Monthly',
  quarter: 'Quarterly',
  year: 'Annual',
};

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

interface Owner {
  id: string;
  name: string | null;
  email: string;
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

function fmtLongDate(value: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  const day = ordinal(d.getDate()).toUpperCase();
  const month = d.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase();
  return `${day} ${month}, ${d.getFullYear()}`;
}

function fit(d: Ctx, text: string, maxWidth: number): string {
  if (d.getTextWidth(text) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && d.getTextWidth(`${t}…`) > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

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

async function generatePdf(
  report: TenderReport
): Promise<{ blob: Blob; url: string; name: string }> {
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

  const logo = await loadPdfLogo();
  const bandY = drawLetterhead(d, pageW, margin, logo);

  const bandH = 26;
  gradientBand(d, margin, bandY, contentW, bandH, INDIGO, BLUE);
  const periodWord = PERIOD_WORD[report.period] ?? '';
  const title = `${periodWord} Tender Application Report`.trim().toUpperCase();
  d.setFontSize(11.5);
  d.setFont('helvetica', 'bold');
  d.setTextColor(255, 255, 255);
  d.text(title, pageW / 2, bandY + bandH / 2 + 4, { align: 'center' });

  const reportingRange = report.from
    ? `${fmtLongDate(report.from)} TO ${fmtLongDate(report.to)}`
    : 'ALL TIME';

  const infoY = bandY + bandH + 6;
  const cellH = 19;
  const half = contentW / 2;
  const rangeLabel =
    report.period === 'month'
      ? 'Reporting Month'
      : report.period === 'quarter'
        ? 'Reporting Quarter'
        : report.period === 'year'
          ? 'Reporting Year'
          : 'Reporting Week';
  infoCell(d, margin, infoY, half, cellH, 'Company Name', COMPANY_NAME);
  infoCell(d, margin + half, infoY, half, cellH, rangeLabel, reportingRange);
  infoCell(d, margin, infoY + cellH, half, cellH, 'Prepared By', report.preparedBy || '—');
  infoCell(d, margin + half, infoY + cellH, half, cellH, 'Report Date', fmtLongDate(generated));

  const subY = infoY + cellH * 2 + 22;
  d.setFontSize(10);
  d.setFont('helvetica', 'bold');
  d.setTextColor(...INK);
  d.text('TENDER APPLICATIONS', pageW / 2, subY, { align: 'center' });
  d.setDrawColor(...INDIGO);
  d.setLineWidth(1.4);
  d.line(pageW / 2 - 62, subY + 4, pageW / 2 + 62, subY + 4);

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
  return { blob, url: URL.createObjectURL(blob), name: fileName };
}

function downloadUrl(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

type ReportType = 'week' | 'month' | 'quarter' | 'year';

const REPORT_TYPES: { key: ReportType; label: string; adminOnly?: boolean }[] = [
  { key: 'week', label: 'Weekly' },
  { key: 'month', label: 'Monthly' },
  { key: 'quarter', label: 'Quarterly', adminOnly: true },
  { key: 'year', label: 'Annual', adminOnly: true },
];

function currentYear(): number {
  return new Date().getFullYear();
}

function defaultPeriodValue(type: ReportType): string {
  const now = new Date();
  switch (type) {
    case 'week':
      return '';
    case 'month':
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    case 'quarter': {
      const q = Math.floor(now.getMonth() / 3) + 1;
      return `${now.getFullYear()}-Q${q}`;
    }
    case 'year':
      return String(now.getFullYear());
  }
}

export default function TenderReportPicker({
  owners,
  showAll,
}: {
  owners: Owner[];
  showAll: boolean;
}) {
  const visibleTypes = REPORT_TYPES.filter((t) => !t.adminOnly || showAll);
  const [reportType, setReportType] = useState<ReportType>(visibleTypes[0].key);
  const [periodValue, setPeriodValue] = useState(defaultPeriodValue(visibleTypes[0].key));
  const [busy, setBusy] = useState(false);
  const [staffId, setStaffId] = useState('');
  const [preview, setPreview] = useState<{ blob: Blob; url: string; name: string } | null>(null);
  const native = useIsNativeShell();

  function closePreview() {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }

  async function save() {
    if (!preview) return;
    if (native && (await saveOrShare(preview.blob, preview.name, 'Save or share report'))) return;
    downloadUrl(preview.url, preview.name);
  }

  function handleTypeChange(type: ReportType) {
    setReportType(type);
    setPeriodValue(defaultPeriodValue(type));
  }

  async function generate() {
    setBusy(true);
    try {
      const res = await fetch('/api/tenders/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          period: reportType,
          periodValue,
          staffId: showAll ? staffId : undefined,
        }),
      });
      if (!res.ok) {
        alert('Could not build the report. Please try again.');
        return;
      }
      const report = (await res.json()) as TenderReport;
      const result = await generatePdf(report);
      setPreview(result);
    } catch (error) {
      console.error('[PDF] tender report failed', error);
      alert('Could not generate the PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white';
  const labelClass =
    'mb-1.5 block text-xs font-bold uppercase tracking-wide text-charcoal-muted dark:text-navy-300';

  const years: number[] = [];
  for (let y = currentYear(); y >= currentYear() - 5; y -= 1) years.push(y);

  return (
    <>
      <div className="mx-auto max-w-md space-y-5">
        {showAll && (
          <div>
            <label htmlFor="staff" className={labelClass}>
              Staff member
            </label>
            <select
              id="staff"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className={inputClass}
            >
              <option value="">All staff (combined)</option>
              {owners.map((owner) => (
                <option key={owner.id} value={owner.id}>
                  {owner.name ?? owner.email}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className={labelClass}>Report type</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {visibleTypes.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => handleTypeChange(t.key)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-bold transition-all ${
                  reportType === t.key
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/10 dark:text-indigo-300'
                    : 'border-navy-200 bg-white text-navy-700 hover:border-indigo-300 dark:border-navy-800 dark:bg-navy-900 dark:text-navy-200'
                }`}
              >
                {t.key === 'week' || t.key === 'quarter' ? (
                  <CalendarRange className="h-4 w-4" />
                ) : (
                  <CalendarDays className="h-4 w-4" />
                )}
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={labelClass}>Select period</label>
          {reportType === 'week' && (
            <input
              type="week"
              value={periodValue}
              onChange={(e) => setPeriodValue(e.target.value)}
              className={inputClass}
            />
          )}
          {reportType === 'month' && (
            <input
              type="month"
              value={periodValue}
              onChange={(e) => setPeriodValue(e.target.value)}
              className={inputClass}
            />
          )}
          {reportType === 'quarter' && (
            <div className="grid grid-cols-2 gap-3">
              <select
                value={periodValue.split('-Q')[1] ?? '1'}
                onChange={(e) => setPeriodValue(`${periodValue.split('-')[0]}-Q${e.target.value}`)}
                className={inputClass}
              >
                <option value="1">Q1 (Jan–Mar)</option>
                <option value="2">Q2 (Apr–Jun)</option>
                <option value="3">Q3 (Jul–Sep)</option>
                <option value="4">Q4 (Oct–Dec)</option>
              </select>
              <select
                value={periodValue.split('-')[0] ?? String(currentYear())}
                onChange={(e) =>
                  setPeriodValue(`${e.target.value}-Q${periodValue.split('-Q')[1] ?? '1'}`)
                }
                className={inputClass}
              >
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}
          {reportType === 'year' && (
            <select
              value={periodValue}
              onChange={(e) => setPeriodValue(e.target.value)}
              className={inputClass}
            >
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={generate}
          disabled={busy || !periodValue}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating PDF…
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4" />
              Generate PDF
            </>
          )}
        </button>
      </div>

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
