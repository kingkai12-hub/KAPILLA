'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Save, Trash2 } from 'lucide-react';
import { TENDER_STATUSES } from '@/lib/tender-statuses';
import type { TenderRow } from '@/lib/tenders';

const APPLICATION_TYPES = [
  'Bid',
  'Prequalification',
  'Expression of Interest',
  'Invitation to Tender',
  'Request for Proposal (RFP)',
  'Request for Quotation (RFQ)',
  'Tender with Quotation',
  'Direct Contract',
  'Framework Agreement',
  'Shopping',
] as const;

const SOURCE_OPTIONS = ['Nest', 'TANePS', 'Private', 'Manual'] as const;

function toInputDate(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10);
}

const inputClass =
  'glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none transition-colors placeholder:text-charcoal-muted focus:border-navy-500 dark:text-white';
const labelClass =
  'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-charcoal-muted dark:text-navy-300';

export default function TenderForm({ tender }: { tender?: TenderRow }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: tender?.title ?? '',
    entity: tender?.entity ?? '',
    referenceNo: tender?.referenceNo ?? '',
    source: tender?.source ?? '',
    submittedDate: toInputDate(tender?.submittedDate) || new Date().toISOString().slice(0, 10),
    status: tender?.status ?? 'SUBMITTED',
  });

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.entity.trim()) {
      setError('Tender description and procuring entity are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(tender ? `/api/tenders/${tender.id}` : '/api/tenders', {
        method: tender ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not save the tender');
        return;
      }
      router.push('/staff/tenders');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!tender) return;
    if (!confirm('Delete this tender? This cannot be undone.')) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tenders/${tender.id}`, { method: 'DELETE' });
      if (!res.ok) {
        alert('Could not delete the tender');
        return;
      }
      router.push('/staff/tenders');
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="glass rounded-2xl p-5 sm:p-6">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-navy-500 dark:text-navy-300">
          Tender details
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="title">
              Tender description *
            </label>
            <input
              id="title"
              className={inputClass}
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="e.g. Supply of office consumables and stationeries"
              required
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="entity">
              Procuring entity *
            </label>
            <input
              id="entity"
              className={inputClass}
              value={form.entity}
              onChange={(e) => update('entity', e.target.value)}
              placeholder="e.g. Mbondole Secondary School, Ministry of Livestock"
              required
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="referenceNo">
              Application type
            </label>
            <select
              id="referenceNo"
              className={inputClass}
              value={form.referenceNo}
              onChange={(e) => update('referenceNo', e.target.value)}
            >
              <option value="">Select type…</option>
              {APPLICATION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass} htmlFor="source">
              Source / portal
            </label>
            <input
              id="source"
              className={inputClass}
              list="tender-source-options"
              value={form.source}
              onChange={(e) => update('source', e.target.value)}
              placeholder="e.g. Nest, TANePS, Manual"
            />
            <datalist id="tender-source-options">
              {SOURCE_OPTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div>
            <label className={labelClass} htmlFor="submittedDate">
              Submission date
            </label>
            <input
              id="submittedDate"
              type="date"
              className={inputClass}
              value={form.submittedDate}
              onChange={(e) => update('submittedDate', e.target.value)}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="status">
              Status
            </label>
            <select
              id="status"
              className={inputClass}
              value={form.status}
              onChange={(e) => update('status', e.target.value)}
            >
              {TENDER_STATUSES.map((status) => (
                <option key={status.key} value={status.key}>
                  {status.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        {tender ? (
          <button
            type="button"
            onClick={remove}
            disabled={deleting || saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Delete
          </button>
        ) : (
          <span />
        )}

        <button
          type="submit"
          disabled={saving || deleting}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {tender ? 'Save changes' : 'Log tender'}
        </button>
      </div>
    </form>
  );
}
