'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Save, Trash2, Plus } from 'lucide-react';
import { TENDER_STATUSES } from '@/lib/tender-statuses';
import type { TenderCategorySummary, TenderRow } from '@/lib/tenders';

function toInputDate(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10);
}

const inputClass =
  'glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none transition-colors placeholder:text-charcoal-muted focus:border-navy-500 dark:text-white';
const labelClass =
  'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-charcoal-muted dark:text-navy-300';

export default function TenderForm({
  categories: initialCategories,
  tender,
  canCreateCategory,
}: {
  categories: TenderCategorySummary[];
  tender?: TenderRow;
  canCreateCategory: boolean;
}) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);

  const [form, setForm] = useState({
    title: tender?.title ?? '',
    entity: tender?.entity ?? '',
    referenceNo: tender?.referenceNo ?? '',
    source: tender?.source ?? '',
    categoryId: tender?.categoryId ?? '',
    publishedDate: toInputDate(tender?.publishedDate),
    deadline: toInputDate(tender?.deadline),
    submittedDate: toInputDate(tender?.submittedDate) || new Date().toISOString().slice(0, 10),
    bidValue: tender?.bidValue != null ? String(tender.bidValue) : '',
    currency: tender?.currency ?? 'TZS',
    status: tender?.status ?? 'SUBMITTED',
    awardedTo: tender?.awardedTo ?? '',
    resultDate: toInputDate(tender?.resultDate),
    notes: tender?.notes ?? '',
  });

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function addCategory() {
    const name = newCategory.trim();
    if (!name) return;
    setAddingCategory(true);
    try {
      const res = await fetch('/api/tenders/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.category) {
        alert(data.error || 'Could not add the category');
        return;
      }
      const created = data.category as TenderCategorySummary;
      setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      update('categoryId', created.id);
      setNewCategory('');
    } catch {
      alert('Network error adding the category');
    } finally {
      setAddingCategory(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.entity.trim()) {
      setError('Tender title and tendering entity are required.');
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
      {/* Tender details */}
      <div className="glass rounded-2xl p-5 sm:p-6">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-navy-500 dark:text-navy-300">
          Tender details
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="title">
              Tender title *
            </label>
            <input
              id="title"
              className={inputClass}
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="e.g. Supply of office stationery"
              required
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="entity">
              Tendering entity *
            </label>
            <input
              id="entity"
              className={inputClass}
              value={form.entity}
              onChange={(e) => update('entity', e.target.value)}
              placeholder="e.g. TANESCO, TRA, Local Government"
              required
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="referenceNo">
              Reference / tender no.
            </label>
            <input
              id="referenceNo"
              className={inputClass}
              value={form.referenceNo}
              onChange={(e) => update('referenceNo', e.target.value)}
              placeholder="e.g. AE/001/2025/26"
            />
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
              <option value="Nest" />
              <option value="TANePS" />
              <option value="Manual" />
            </datalist>
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="categoryId">
              Category
            </label>
            <select
              id="categoryId"
              className={inputClass}
              value={form.categoryId}
              onChange={(e) => update('categoryId', e.target.value)}
            >
              <option value="">Uncategorised</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            {canCreateCategory && (
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  className={inputClass}
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Add a new category…"
                />
                <button
                  type="button"
                  onClick={addCategory}
                  disabled={addingCategory || !newCategory.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-900 disabled:opacity-50 dark:bg-navy-700 dark:hover:bg-navy-600"
                >
                  {addingCategory ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Add
                </button>
              </div>
            )}
          </div>

          <div>
            <label className={labelClass} htmlFor="publishedDate">
              Published date
            </label>
            <input
              id="publishedDate"
              type="date"
              className={inputClass}
              value={form.publishedDate}
              onChange={(e) => update('publishedDate', e.target.value)}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="submittedDate">
              Date we submitted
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
            <label className={labelClass} htmlFor="deadline">
              Submission deadline
            </label>
            <input
              id="deadline"
              type="date"
              className={inputClass}
              value={form.deadline}
              onChange={(e) => update('deadline', e.target.value)}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="bidValue">
              Bid value
            </label>
            <div className="flex gap-2">
              <input
                id="bidValue"
                type="number"
                min="0"
                step="any"
                className={inputClass}
                value={form.bidValue}
                onChange={(e) => update('bidValue', e.target.value)}
                placeholder="0"
              />
              <select
                aria-label="Currency"
                className={`${inputClass} w-24 shrink-0`}
                value={form.currency}
                onChange={(e) => update('currency', e.target.value)}
              >
                <option value="TZS">TZS</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="KES">KES</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Outcome */}
      <div className="glass rounded-2xl p-5 sm:p-6">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-navy-500 dark:text-navy-300">
          Outcome
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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

          <div>
            <label className={labelClass} htmlFor="resultDate">
              Result date
            </label>
            <input
              id="resultDate"
              type="date"
              className={inputClass}
              value={form.resultDate}
              onChange={(e) => update('resultDate', e.target.value)}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="awardedTo">
              Awarded to / remarks on result
            </label>
            <input
              id="awardedTo"
              className={inputClass}
              value={form.awardedTo}
              onChange={(e) => update('awardedTo', e.target.value)}
              placeholder="e.g. Awarded to KAPILLA, or the winning bidder"
            />
          </div>
        </div>
      </div>

      {/* Notes */}
      <div className="glass rounded-2xl p-5 sm:p-6">
        <label className={labelClass} htmlFor="notes">
          Notes
        </label>
        <textarea
          id="notes"
          rows={4}
          className={inputClass}
          value={form.notes}
          onChange={(e) => update('notes', e.target.value)}
          placeholder="Any extra details about this tender…"
        />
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
