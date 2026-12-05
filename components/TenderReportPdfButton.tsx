'use client';

import { useState } from 'react';
import { FileDown } from 'lucide-react';
import type { TenderReport } from '@/lib/tenders';
import { tenderStatusLabel } from '@/lib/tender-statuses';
import { loadPdfLogo } from '@/lib/pdf-logo';
import { saveOrShare, useIsNativeShell } from '@/lib/native-file';
import PdfPreviewModal from '@/components/PdfPreviewModal';

function downloadUrl(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function fmtDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function fmtMoney(value: number, currency = 'TZS'): string {
  return `${currency} ${value.toLocaleString()}`;
}

function lastY(doc: unknown, fallback: number): number {
  const y = (doc as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  return typeof y === 'number' ? y : fallback;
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
        orientation: 'landscape',
      });
      const d = doc as {
        setFontSize: (n: number) => void;
        setFont: (name: string, style?: string) => void;
        text: (t: string, x: number, y: number) => void;
        addImage: (
          dataUrl: string,
          format: string,
          x: number,
          y: number,
          w: number,
          h: number
        ) => void;
        internal: { pageSize: { getWidth: () => number; getHeight: () => number } };
      };

      const margin = 40;

      const logo = await loadPdfLogo();
      if (logo) {
        const logoHeight = 44;
        const logoWidth = (logo.width / logo.height) * logoHeight;
        d.addImage(
          logo.dataUrl,
          'PNG',
          d.internal.pageSize.getWidth() - margin - logoWidth,
          30,
          logoWidth,
          logoHeight
        );
      }

      d.setFontSize(20);
      d.setFont('helvetica', 'bold');
      d.text('KAPILLA GROUP LTD', margin, 50);
      d.setFontSize(13);
      d.setFont('helvetica', 'normal');
      d.text('Tender Report', margin, 72);
      d.setFontSize(9);
      d.text(`Period: ${report.label}   |   Generated: ${new Date().toLocaleString()}`, margin, 90);

      const { totals } = report;
      const winRate = totals.winRate != null ? `${totals.winRate}%` : '—';

      autoTable(doc, {
        startY: 108,
        theme: 'grid',
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 9, cellPadding: 4 },
        head: [['Summary', 'Value']],
        body: [
          ['Total tenders', String(totals.total)],
          ['Submitted', String(totals.submitted)],
          ['Shortlisted', String(totals.shortlisted)],
          ['Won', String(totals.won)],
          ['Lost', String(totals.lost)],
          ['Cancelled', String(totals.cancelled)],
          ['Win rate', winRate],
          ['Total bid value', fmtMoney(totals.totalValue)],
          ['Won value', fmtMoney(totals.wonValue)],
        ],
      });

      let cursor = lastY(doc, 108) + 18;

      if (report.byCategory.length > 0) {
        autoTable(doc, {
          startY: cursor,
          theme: 'grid',
          headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
          styles: { fontSize: 8.5, cellPadding: 4 },
          head: [['By category', 'Tenders', 'Won', 'Value']],
          body: report.byCategory.map((group) => [
            group.label,
            String(group.count),
            String(group.won),
            fmtMoney(group.value),
          ]),
        });
        cursor = lastY(doc, cursor) + 18;
      }

      if (report.rows.length > 0) {
        autoTable(doc, {
          startY: cursor,
          theme: 'grid',
          headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
          styles: { fontSize: 7.5, cellPadding: 3 },
          head: [
            [
              'Reference',
              'Title',
              'Entity',
              'Category',
              'Submitted',
              'Deadline',
              'Bid value',
              'Status',
            ],
          ],
          body: report.rows.map((row) => [
            row.referenceNo || '—',
            row.title,
            row.entity,
            row.categoryName || '—',
            fmtDate(row.submittedDate),
            fmtDate(row.deadline),
            row.bidValue != null ? `${row.currency} ${row.bidValue.toLocaleString()}` : '—',
            tenderStatusLabel(row.status),
          ]),
        });
      }

      const safe = report.label.replace(/[^a-z0-9\-]+/gi, '-');
      const fileName = `kapilla-tenders-${safe}.pdf`;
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
