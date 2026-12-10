import React from 'react';
import { CARE_OPTIONS, decodeCare } from '../calculations/careLabel';

/**
 * Página pública da etiqueta (o QR Code abre aqui). Não abre o banco do app nem pede a senha:
 * mostra só o que veio no próprio link.
 */
export const CareLabelPage: React.FC<{ hash: string }> = ({ hash }) => {
  const query = hash.split('?')[1] ?? '';
  const data = decodeCare(new URLSearchParams(query).get('d'));
  return (
    <main className="care-page">
      <div className="care-sheet">
        {data ? (
          <>
            <p className="eyebrow">{data.a || 'Feito à mão'}</p>
            <h1>{data.n}</h1>
            {data.m && <p className="muted">Composição: {data.m}</p>}
            <h2>Como cuidar</h2>
            <ul className="care-list">
              {CARE_OPTIONS.filter(o => data.c.includes(o.id)).map(o => (
                <li key={o.id}>
                  <span aria-hidden="true">{o.icon}</span> {o.label}
                </li>
              ))}
            </ul>
            {data.r && <p className="care-note">{data.r}</p>}
            <p className="small muted">Peça de crochê feita à mão, ponto por ponto. Com esses cuidados ela dura muito.</p>
          </>
        ) : (
          <>
            <h1>Etiqueta não encontrada</h1>
            <p className="muted">O link está incompleto. Escaneie o QR Code da etiqueta de novo.</p>
          </>
        )}
      </div>
    </main>
  );
};
