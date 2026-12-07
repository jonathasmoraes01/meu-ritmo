import { useState } from 'react';
import { Droplets } from 'lucide-react';
import { useStored } from './store';
import { dayKey, sameDay } from './model';
import type { WaterEntry } from './model';
import { PageTitle, Panel } from './ui';

export default function Hydration() {
  const [water, setWater] = useStored<WaterEntry[]>('water', []);
  const [reference, setReference] = useStored('waterReference', 0);
  const [range, setRange] = useState(1);
  const [selected, setSelected] = useState(dayKey());
  const [editing, setEditing] = useState<string>();
  const [quantity, setQuantity] = useState('');
  const [editTime, setEditTime] = useState('');
  const [removed, setRemoved] = useState<WaterEntry>();
  const [feedback, setFeedback] = useState('');
  const localTime = (at: string) => new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const start = new Date(selected + 'T00:00');
  start.setDate(start.getDate() - range + 1);
  const entries = water.filter(entry => dayKey(new Date(entry.at)) >= dayKey(start) && dayKey(new Date(entry.at)) <= selected).sort((a,b) => +new Date(b.at)-+new Date(a.at));
  const total = water.filter(entry => sameDay(entry.at, selected)).reduce((sum, item) => sum + item.ml, 0);
  function log(ml: number) {
    if (!Number.isInteger(ml) || ml < 1 || ml > 10000) return;
    const at = new Date(`${selected}T${selected === dayKey() ? localTime(new Date().toISOString()) : '12:00'}`).toISOString();
    setWater(current => [...current, { id: crypto.randomUUID(), at, ml }]);
    setFeedback(`${ml} ml registrados.`);
    setRemoved(undefined);
  }
  function remove(entry: WaterEntry) {
    setWater(current => current.filter(item => item.id !== entry.id));
    setRemoved(entry);
    setEditing(undefined);
    setFeedback('Registro removido.');
  }
  return <>
    <PageTitle title="Hidratação" description="Registre água e acompanhe seu histórico." />
    <div className="grid">
      <Panel className="water-card">
        <div className="row section-title"><span className="metric-icon water"><Droplets size={22}/></span><div><h2>Registrar água</h2><p>Escolha o volume</p></div></div>
        <div className="water-total">{total.toLocaleString('pt-BR')} <span>ml</span></div>
        {reference > 0 && <progress aria-label="Referência de hidratação" max={reference} value={Math.min(reference,total)}/>}
        <div className="row">{[150,200,250,300,500,750,1000].map(ml => <button className="water-button" onClick={() => log(ml)} key={ml}>+ {ml === 1000 ? '1 litro' : `${ml} ml`}</button>)}</div>
        <form className="row margin-top" onSubmit={event => { event.preventDefault(); log(Number(quantity)); setQuantity(''); }}>
          <label>Quantidade personalizada (ml)<input type="number" min="1" max="10000" required value={quantity} onChange={event => setQuantity(event.target.value)}/></label>
          <button>Registrar</button>
        </form>
      </Panel>
      <Panel title="Referência diária">
        <label>Volume de referência (ml)<input type="number" min="0" max="10000" value={reference || ''} onChange={event => setReference(Math.min(10000, Math.max(0, Number(event.target.value))))}/></label>
        <p className="muted">Campo opcional. Defina seu volume de referência, se desejar.</p>
      </Panel>
    </div>
    <Panel title="Histórico" className="margin-top">
      <div className="row"><label>Data final<input type="date" required value={selected} onChange={event => { if (event.target.value) setSelected(event.target.value); }}/></label><label>Período<select value={range} onChange={event => setRange(Number(event.target.value))}><option value="1">Diário</option><option value="7">Semanal</option><option value="30">Mensal</option></select></label>{entries[0] && <button className="secondary" onClick={() => remove(entries[0])}>Desfazer último registro</button>}</div>
      <p role="status">{feedback} {removed && <button className="secondary" onClick={() => { setWater(current => [...current, removed]); setRemoved(undefined); setFeedback('Registro restaurado.'); }}>Restaurar</button>}</p>
      {entries.length === 0 && <p className="muted">Nenhum registro neste período.</p>}
      {entries.map(entry => editing === entry.id ? <form className="row timeline-row" key={entry.id} onSubmit={event => {
        event.preventDefault();
        const updated = new Date(`${dayKey(new Date(entry.at))}T${editTime}`).toISOString();
        setWater(current => current.map(item => item.id === entry.id ? { ...item, ml: Number(quantity), at: updated } : item));
        setEditing(undefined); setQuantity(''); setFeedback('Registro atualizado.');
      }}><label>Volume (ml)<input type="number" required min="1" max="10000" value={quantity} onChange={event => setQuantity(event.target.value)}/></label><label>Horário<input type="time" required value={editTime} onChange={event => setEditTime(event.target.value)}/></label><button>Salvar</button><button type="button" className="secondary" onClick={() => { setEditing(undefined); setQuantity(''); }}>Cancelar</button></form> :
        <div className="row timeline-row" key={entry.id}><strong>{entry.ml} ml</strong><span>{new Date(entry.at).toLocaleDateString('pt-BR')} · {localTime(entry.at)}</span><button className="secondary push" onClick={() => {setEditing(entry.id);setQuantity(String(entry.ml));setEditTime(localTime(entry.at));}}>Editar</button><button className="secondary" onClick={() => remove(entry)}>Excluir</button></div>)}
    </Panel>
  </>;
}
