// Preencher a equipe por planilha: baixar o modelo, subir e conferir antes de gravar no cadastro.
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { UNIDADES } from '../config/unidades';
import { importarLinhas, linhasDoCadastro, type Linha } from '../domain/planilhaPessoas';
import type { ScheduleConfig } from '../domain/types';
import { plural } from '../../lib/plural';

/** O que o card "Equipe por planilha" pediu: baixar o modelo ou ler o arquivo escolhido. */
export type PedidoPlanilha = { baixar: true } | { arquivo: File };

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function Lista({ titulo, itens, classe }: { titulo: string; itens: string[]; classe?: string }) {
  if (!itens.length) return null;
  return (
    <div className={classe}>
      <h4>{titulo}</h4>
      <ul>{itens.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}

export function PlanilhaPessoas({ config, unitId, update, onSeguir, rotuloSeguir, pedido, onAtendido }: {
  /** Ação já escolhida no card das escalas: é feita uma vez, ao abrir. */
  pedido?: PedidoPlanilha | null;
  onAtendido?: () => void;
  config: ScheduleConfig;
  unitId: string;
  update: (fn: (c: ScheduleConfig) => void) => void;
  /** Sai do cadastro para criar ou voltar à escala. */
  onSeguir: () => void;
  rotuloSeguir: string;
}) {
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [tirar, setTirar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const previa = useMemo(() => (linhas ? importarLinhas(config, linhas, { tirarAusentes: tirar }) : null), [linhas, config, tirar]);

  const baixar = async () => {
    setErro(null);
    setOcupado(true);
    try {
      const { montarModelo } = await import('../export/planilhaPessoasXlsx');
      const unidade = UNIDADES.find((u) => u.id === unitId)?.nome ?? '';
      const url = URL.createObjectURL(new Blob([await montarModelo(linhasDoCadastro(config), unidade)], { type: XLSX }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `equipe-${unitId}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setErro('Não consegui montar a planilha. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  };

  const ler = async (arquivo: File) => {
    setErro(null);
    setFeito(null);
    setLinhas(null);
    setTirar(false);
    if (arquivo.size > 2_000_000) return setErro('Arquivo grande demais: use o modelo do Atlas.');
    setOcupado(true);
    try {
      const { lerPlanilha } = await import('../export/planilhaPessoasXlsx');
      setLinhas(await lerPlanilha(await arquivo.arrayBuffer()));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui ler a planilha.');
    } finally {
      setOcupado(false);
    }
  };

  const subir = (ev: ChangeEvent<HTMLInputElement>) => {
    const arquivo = ev.target.files?.[0];
    ev.target.value = '';
    if (arquivo) void ler(arquivo);
  };

  const atendido = useRef(false);
  useEffect(() => {
    if (!pedido || atendido.current) return;
    atendido.current = true;
    if ('arquivo' in pedido) void ler(pedido.arquivo);
    else void baixar();
    onAtendido?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  const confirmar = () => {
    const novo = previa?.config;
    if (!novo) return;
    update((c) => { c.departments = structuredClone(novo.departments); });
    setFeito(`Cadastro atualizado: ${plural(previa.entram.length, 'pessoa nova', 'pessoas novas')} e ${plural(previa.mudam.length, 'alterada', 'alteradas')}.`);
    setLinhas(null);
  };

  return (
    <div className="planilha-pessoas stack">
      <p className="field-hint">Prefere preencher no Excel? Baixe o modelo, complete e suba aqui. Nada muda antes de você confirmar.</p>
      <div className="person-actions">
        <button type="button" className="btn ghost small" disabled={ocupado} onClick={() => void baixar()}>Baixar modelo (Excel)</button>
        <button type="button" className="btn ghost small" disabled={ocupado} onClick={() => input.current?.click()}>Subir planilha preenchida</button>
        <input ref={input} type="file" accept=".xlsx" hidden aria-label="Planilha da equipe" onChange={subir} />
      </div>
      {erro && <div className="banner danger left" role="alert">{erro}</div>}
      {feito && (
        <div className="banner left" role="status">
          {feito} <button type="button" className="link" onClick={onSeguir}>{rotuloSeguir}</button>
        </div>
      )}
      {previa && (
        <section className="card stack" aria-label="Conferência da planilha">
          <h3>Confira antes de gravar</h3>
          <Lista titulo="Corrija na planilha e suba de novo" itens={previa.erros} classe="banner danger left" />
          {!previa.erros.length && (
            <>
              <Lista titulo={`Entram (${previa.entram.length})`} itens={previa.entram} />
              <Lista titulo={`Mudam (${previa.mudam.length})`} itens={previa.mudam} />
              {!previa.entram.length && !previa.mudam.length && !(tirar && previa.ausentes.length) && <p className="muted">Nada muda: a planilha está igual ao cadastro.</p>}
              <Lista titulo="O Atlas ajustou" itens={previa.avisos} />
              {previa.ausentes.length > 0 && (
                <>
                  <Lista titulo={`Não estão na planilha (${previa.ausentes.length})`} itens={previa.ausentes} />
                  <label className="check">
                    <input type="checkbox" checked={tirar} onChange={(e) => setTirar(e.target.checked)} />
                    {' '}Tirar do cadastro quem não está na planilha (só nos departamentos que ela traz)
                  </label>
                </>
              )}
              <Lista titulo="Ainda falta para gerar a escala" itens={previa.pendencias} classe="banner left" />
            </>
          )}
          <div className="person-actions">
            <button type="button" className="btn primary" disabled={!previa.config} onClick={confirmar}>Gravar no cadastro</button>
            <button type="button" className="btn ghost" onClick={() => setLinhas(null)}>Cancelar</button>
          </div>
        </section>
      )}
    </div>
  );
}
