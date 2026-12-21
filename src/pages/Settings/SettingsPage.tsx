import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { AppSettings } from '../../shared/types';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettingsLocal } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState<AppSettings>({ ...settings });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<AppSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      updateSettingsLocal(updated);
      setForm(updated);
      showToast('Court office settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6">
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Court Office Profile</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Printed on official A4 sheets, PDF, Excel, and Word reports.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Court / Office Name</label>
            <input
              type="text"
              required
              value={form.courtName}
              onChange={(e) => setForm((f) => ({ ...f, courtName: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Division / Section</label>
            <input
              type="text"
              required
              value={form.divisionName}
              onChange={(e) => setForm((f) => ({ ...f, divisionName: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Address</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
          />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Display &amp; Serial Prefixes</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Dates are stored in ISO YYYY-MM-DD and displayed in Bangladesh office format DD-MM-YYYY.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Time Format</label>
            <select
              value={form.timeFormat}
              onChange={(e) => setForm((f) => ({ ...f, timeFormat: e.target.value as '12h' | '24h' }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            >
              <option value="12h">12-hour (e.g. 10:30 AM)</option>
              <option value="24h">24-hour (e.g. 14:30)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Session Expiration (hours)</label>
            <input
              type="number"
              min={1}
              max={168}
              value={form.sessionTimeoutHours}
              onChange={(e) => setForm((f) => ({ ...f, sessionTimeoutHours: Number(e.target.value) || 12 }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">CourtDairy Prefix</label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.serialPrefixCourtDairy}
              onChange={(e) => setForm((f) => ({ ...f, serialPrefixCourtDairy: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">VolumnBook Prefix</label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.serialPrefixVolumeBook}
              onChange={(e) => setForm((f) => ({ ...f, serialPrefixVolumeBook: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">JusticeSchedule Prefix</label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.serialPrefixJusticeSchedule}
              onChange={(e) => setForm((f) => ({ ...f, serialPrefixJusticeSchedule: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 pt-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={form.enforceVolumeDateSequence}
            onChange={(e) => setForm((f) => ({ ...f, enforceVolumeDateSequence: e.target.checked }))}
            className="mt-0.5 rounded border-slate-300 text-brand-600"
          />
          <span>
            Enforce chronological VolumnBook dates (Judgement Date ≤ Draft Date ≤ Final Date ≤ Dispatch Date)
          </span>
        </label>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>
    </form>
  );
};
