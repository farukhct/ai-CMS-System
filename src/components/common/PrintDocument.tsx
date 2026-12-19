import React from 'react';
import { formatDateTimeDMY } from '../../shared/dates';

interface PrintRecordProps {
  courtName: string;
  divisionName: string;
  title: string;
  serialNo: string;
  fields: Array<{ label: string; value: string }>;
  timeFormat: '12h' | '24h';
}

export const PrintRecordSheet: React.FC<PrintRecordProps> = ({
  courtName,
  divisionName,
  title,
  serialNo,
  fields,
  timeFormat,
}) => {
  return (
    <div className="print-only print-container">
      <div className="text-center border-b-2 border-[#0b4482] pb-3 mb-5">
        <h1 className="text-xl font-bold text-[#0b4482]">{courtName}</h1>
        <p className="text-xs text-slate-600 mt-0.5">{divisionName}</p>
        <p className="text-sm font-semibold text-slate-900 mt-2">{title}</p>
        <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
          Serial No: {serialNo} · Generated: {formatDateTimeDMY(new Date().toISOString(), timeFormat)}
        </p>
      </div>
      <table className="print-table">
        <tbody>
          {fields.map((f) => (
            <tr key={f.label}>
              <th style={{ width: '32%' }}>{f.label}</th>
              <td>{f.value || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-12 flex items-center justify-between text-[10px] text-slate-600">
        <div className="border-t border-slate-400 pt-1 px-8">Prepared By</div>
        <div className="border-t border-slate-400 pt-1 px-8">Verified / Registrar</div>
      </div>
    </div>
  );
};
