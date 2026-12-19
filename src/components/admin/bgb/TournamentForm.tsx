'use client';

import { useState } from 'react';
import ImagePicker from '@/components/admin/ImagePicker';
import { bgbApi } from '@/lib/bgbAdmin';
import { BGB_STATUS_LABEL, type BgbStatus, type BgbTournament } from '@/lib/bgbTypes';

type Props = { t: BgbTournament; onSaved: () => void; onDeleted: () => void };

// Основные данные турнира: название, дата, игра, взнос, описание, баннер, статус, видимость.
export default function TournamentForm({ t, onSaved, onDeleted }: Props) {
  const [title, setTitle] = useState(t.title);
  const [game, setGame] = useState(t.game ?? '');
  const [date, setDate] = useState(t.start_date ?? '');
  const [fee, setFee] = useState(t.entry_fee ?? '');
  const [prize, setPrize] = useState(t.prize_pool ?? '');
  const [status, setStatus] = useState<BgbStatus>(t.status);
  const [published, setPublished] = useState(t.is_published);
  const [banner, setBanner] = useState<string | null>(t.banner_url);
  const [description, setDescription] = useState(t.description ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    const data = await bgbApi('tournaments', 'PATCH', {
      id: t.id,
      title,
      game,
      start_date: date,
      entry_fee: fee,
      prize_pool: prize,
      status,
      is_published: published,
      banner_url: banner,
      description,
    });
    setMessage(data.ok ? { text: 'Сохранено', error: false } : { text: data.error ?? 'Не удалось сохранить', error: true });
    if (data.ok) onSaved();
    setBusy(false);
  }

  async function remove() {
    if (!confirm(`Удалить турнир «${t.title}» вместе с командами, составами и сеткой? Это необратимо.`)) return;
    const data = await bgbApi('tournaments', 'DELETE', { id: t.id });
    if (data.ok) onDeleted();
    else setMessage({ text: data.error ?? 'Не удалось удалить', error: true });
  }

  return (
    <div className="card stack">
      <h2 style={{ fontSize: 20 }}>Основное</h2>
      <input placeholder="Название турнира" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <input placeholder="Игра" value={game} onChange={(e) => setGame(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
        <input type="date" aria-label="Дата" value={date} onChange={(e) => setDate(e.target.value)} />
        <select aria-label="Статус" value={status} onChange={(e) => setStatus(e.target.value as BgbStatus)}>
          {(Object.keys(BGB_STATUS_LABEL) as BgbStatus[]).map((s) => (
            <option key={s} value={s}>{BGB_STATUS_LABEL[s]}</option>
          ))}
        </select>
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <input placeholder="Взнос (например: 100 грн с человека)" value={fee} onChange={(e) => setFee(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
        <input placeholder="Призовой фонд (необязательно)" value={prize} onChange={(e) => setPrize(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
      </div>
      <textarea rows={5} placeholder="Описание турнира: формат, правила, как всё прошло…" value={description} onChange={(e) => setDescription(e.target.value)} />
      <ImagePicker label="Баннер (необязательно)" value={banner} onChange={setBanner} />
      <label className="row" style={{ gap: 8 }}>
        <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} style={{ width: 'auto' }} />
        Показывать на сайте
      </label>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button disabled={busy || !title.trim()} onClick={save}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
        <button className="danger" onClick={remove}>Удалить турнир</button>
        {message && <span className={message.error ? 'error-text' : 'muted'}>{message.text}</span>}
      </div>
    </div>
  );
}
