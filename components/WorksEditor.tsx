'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import type { Work } from '@/lib/types';

type Labels = Record<string, string>;

export function WorksEditor({ initial, labels }: { initial: Work[]; labels: Labels }) {
  const router = useRouter();
  const [works, setWorks] = useState<Work[]>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  function setLocal(id: string, field: keyof Work, value: string | number | null) {
    setWorks((prev) => prev.map((w) => (w.id === id ? { ...w, [field]: value } : w)));
  }

  async function saveField(work: Work) {
    const missing: string[] = [];
    if (!work.title.trim()) missing.push(labels.title);
    if (!work.year) missing.push(labels.year);
    if (!work.medium.trim()) missing.push(labels.medium);
    if (!work.width_cm || !work.height_cm) missing.push(labels.size);
    setErrors((prev) => ({ ...prev, [work.id]: missing.length ? `${labels.missing}: ${missing.join(', ')}` : '' }));

    await fetch(`/api/works/${work.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(work),
    });
  }

  async function addWork() {
    if (works.length >= 25) {
      setNotice(labels.limit);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/works', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '', medium: '', price_currency: 'RUB' }),
      });
      const data = (await res.json()) as { work?: Work; error?: string };
      if (!res.ok || !data.work) {
        setNotice(data.error || labels.error);
        return;
      }
      setWorks((prev) => [...prev, data.work as Work]);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function removeWork(id: string) {
    if (!confirm(labels.deleteConfirm)) return;
    await fetch(`/api/works/${id}`, { method: 'DELETE' });
    setWorks((prev) => prev.filter((w) => w.id !== id));
    router.refresh();
  }

  async function upload(workId: string, file: File) {
    setNotice(null);
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: form });
    const data = (await res.json()) as {
      image?: { id: string; width: number; height: number };
      warning?: string;
      error?: string;
      code?: string;
    };
    if (!res.ok || !data.image) {
      setNotice(data.code === 'storage_limit' ? labels.uploadLimit : data.error || labels.uploadNotJpeg);
      return;
    }
    if (data.warning === 'low_resolution') setNotice(labels.uploadLowres);
    await fetch(`/api/works/${workId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_id: data.image.id }),
    });
    setWorks((prev) => prev.map((w) => (w.id === workId ? { ...w, image_id: data.image!.id } : w)));
    router.refresh();
  }

  return (
    <div className="stack stack-5">
      <div className="row-between">
        <div>
          <h1>{labels.title}</h1>
          <p className="caption" style={{ marginTop: 6 }}>
            {works.length} {labels.of} 25 · {labels.limit}
          </p>
        </div>
        <button className="btn btn-primary" onClick={addWork} disabled={busy}>
          <Plus size={18} /> {labels.add}
        </button>
      </div>

      {notice && (
        <div className="alert alert-warning" role="status">
          {notice}
        </div>
      )}

      {works.length === 0 ? (
        <div className="empty">
          <ImagePlus size={32} />
          <h3>{labels.empty}</h3>
          <p className="small muted" style={{ marginTop: 8 }}>
            {labels.emptyText}
          </p>
          <button className="btn btn-accent" style={{ marginTop: 24 }} onClick={addWork}>
            {labels.add}
          </button>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{labels.image}</th>
                <th>{labels.titleField}</th>
                <th>{labels.year}</th>
                <th>{labels.medium}</th>
                <th>{labels.size}</th>
                <th>{labels.price}</th>
                <th>{labels.collection}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {works.map((work) => (
                <tr key={work.id}>
                  <td>
                    <div className="stack stack-2">
                      {work.image_id ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="thumb" src={`/api/images/${work.image_id}`} alt={work.title} />
                      ) : (
                        <button
                          type="button"
                          className="dropzone"
                          style={{ width: 88, padding: 8, fontSize: 11 }}
                          onClick={() => fileInputs.current[work.id]?.click()}
                        >
                          JPEG
                        </button>
                      )}
                      <input
                        ref={(el) => {
                          fileInputs.current[work.id] = el;
                        }}
                        type="file"
                        accept="image/jpeg"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void upload(work.id, file);
                          e.target.value = '';
                        }}
                      />
                      {work.image_id && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => fileInputs.current[work.id]?.click()}
                        >
                          {labels.replace}
                        </button>
                      )}
                    </div>
                  </td>
                  <td style={{ minWidth: 160 }}>
                    <input
                      className="input"
                      value={work.title}
                      onChange={(e) => setLocal(work.id, 'title', e.target.value)}
                      onBlur={() => saveField(work)}
                      aria-invalid={!work.title.trim()}
                    />
                  </td>
                  <td style={{ width: 90 }}>
                    <input
                      className="input cell-num"
                      inputMode="numeric"
                      value={work.year ?? ''}
                      onChange={(e) => setLocal(work.id, 'year', e.target.value ? Number(e.target.value) : null)}
                      onBlur={() => saveField(work)}
                    />
                  </td>
                  <td style={{ minWidth: 130 }}>
                    <input
                      className="input"
                      value={work.medium}
                      onChange={(e) => setLocal(work.id, 'medium', e.target.value)}
                      onBlur={() => saveField(work)}
                      aria-invalid={!work.medium.trim()}
                    />
                  </td>
                  <td style={{ width: 150 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <input
                        className="input cell-num"
                        inputMode="numeric"
                        value={work.width_cm ?? ''}
                        onChange={(e) => setLocal(work.id, 'width_cm', e.target.value ? Number(e.target.value) : null)}
                        onBlur={() => saveField(work)}
                        placeholder="Ш"
                      />
                      <span className="muted">×</span>
                      <input
                        className="input cell-num"
                        inputMode="numeric"
                        value={work.height_cm ?? ''}
                        onChange={(e) => setLocal(work.id, 'height_cm', e.target.value ? Number(e.target.value) : null)}
                        onBlur={() => saveField(work)}
                        placeholder="В"
                      />
                    </div>
                  </td>
                  <td style={{ width: 130 }}>
                    <div className="stack stack-2">
                      <input
                        className="input cell-num"
                        inputMode="numeric"
                        value={work.price ?? ''}
                        onChange={(e) => setLocal(work.id, 'price', e.target.value ? Number(e.target.value) : null)}
                        onBlur={() => saveField(work)}
                        disabled={!!work.price_on_request}
                      />
                      <label className="caption" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          type="checkbox"
                          checked={!!work.price_on_request}
                          onChange={(e) => {
                            const next = { ...work, price_on_request: e.target.checked ? 1 : 0 };
                            setLocal(work.id, 'price_on_request', next.price_on_request);
                            void saveField(next);
                          }}
                        />
                        {labels.onRequest}
                      </label>
                    </div>
                  </td>
                  <td style={{ minWidth: 140 }}>
                    <input
                      className="input"
                      value={work.collection}
                      onChange={(e) => setLocal(work.id, 'collection', e.target.value)}
                      onBlur={() => saveField(work)}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => removeWork(work.id)}
                      aria-label={labels.delete}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {works.length > 0 && (
        <div className="stack stack-2">
          {works.map((work) =>
            errors[work.id] ? (
              <p className="error-text" key={`err-${work.id}`}>
                {work.title || '—'}: {errors[work.id]}
              </p>
            ) : null,
          )}
        </div>
      )}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <a className="btn btn-accent" href="/pack/new">
          {labels.toPack}
        </a>
      </div>
    </div>
  );
}
