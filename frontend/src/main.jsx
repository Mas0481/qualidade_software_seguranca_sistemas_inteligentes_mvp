import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import AlunoGuide from './AlunoGuide';
import ExecutionGuide from './ExecutionGuide';
import TestResults from './TestResults';
import AcademicProfile from './AcademicProfile';
import EvaluationIntro from './EvaluationIntro';
import ProjectRequirements, { youtubeLink } from './ProjectRequirements';
import projectLinks from './assets/project-links.json';

const labels = { Dropout: 'Evasão', Enrolled: 'Permanece matriculado', Graduate: 'Conclusão' };
const statuses = ['Pendente', 'Em acompanhamento', 'Concluído'];
const initialForm = { reference: '', enrolled: '', approved: '', grade: '', age: '', tuition_current: '', scholarship: '', daytime: '', debtor: '', evaluations: '', without_evaluations: '', credited: '' };
const profileLabels = { enrolled: 'Unidades matriculadas', approved: 'Unidades aprovadas', grade: 'Média das aprovadas (0 a 100)', age: 'Idade no ingresso', tuition_current: 'Mensalidades em dia', scholarship: 'Bolsista', daytime: 'Turno', debtor: 'Possui dívida com a instituição', evaluations: 'Avaliações realizadas', without_evaluations: 'Unidades sem avaliação', credited: 'Unidades creditadas' };

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const detail = payload.detail;
    const message = Array.isArray(detail) ? detail.map(item => item.msg.replace('Value error, ', '')).join(' ') : detail;
    throw new Error(message || `Não foi possível concluir a operação (${response.status}).`);
  }
  return response.status === 204 ? null : response.json();
}

function Badge({ prediction }) {
  return <span className={`badge ${prediction}`}>{labels[prediction]}</span>;
}

function displayProfileValue(key, value) {
  if (key === 'grade') return (value * 5).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  if (['tuition_current', 'scholarship', 'debtor'].includes(key)) return value ? 'Sim' : 'Não';
  if (key === 'daytime') return value ? 'Diurno' : 'Noturno';
  return value;
}

function App() {
  const [records, setRecords] = useState([]);
  const [metadata, setMetadata] = useState(null);
  const [examples, setExamples] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [selected, setSelected] = useState(null);
  const [followUp, setFollowUp] = useState({ status: 'Pendente', notes: '', next_contact: '' });
  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('recent');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState('evaluations');
  const pageTitles = { requirements: ['Requisitos do trabalho', 'O que foi solicitado e onde cada item é atendido.'], evaluations: ['Avaliações', 'Um ponto de partida para agir, acolher e acompanhar.'], history: ['Histórico e acompanhamento', 'Consulte as avaliações e retome os contatos com os estudantes.'], academic: ['Sobre o aluno', 'Conheça o aluno, a instituição e o curso deste trabalho.'], tests: ['Testes e validação', 'Veja o que foi testado e quais critérios o modelo precisa atender.'], execution: ['Como executar', 'Instale e inicie a aplicação com Docker ou diretamente no Windows.'], overview: ['Nova avaliação', 'Preencha os dados do primeiro semestre para consultar a classificação.'], model: ['Sobre a avaliação', 'Conheça o alcance e os resultados do modelo.'], instructions: ['Instruções de uso', 'Um passo a passo para avaliar, interpretar e acompanhar.'], system: ['Como funciona o sistema', 'Entenda os dados, o modelo e os resultados do projeto.'] };
  function navigate(next) { setView(next); setNotice(''); window.scrollTo({ top: 0, behavior: 'instant' }); }
  const binary = metadata?.task === 'binary_dropout_vs_graduation';
  const hasNoApprovedUnits = form.approved !== '' && Number(form.approved) === 0;
  const gradeMinimum = hasNoApprovedUnits ? 0 : 50;
  const gradeMaximum = hasNoApprovedUnits ? 0 : 100;
  const visibleLabels = Object.fromEntries(Object.entries(labels).filter(([key]) =>
    (metadata?.classes || ['Dropout', 'Graduate']).includes(key) || records.some(record => record.prediction === key)
  ));
  let thirdMetricLabel = 'Modelo atual';
  let thirdMetricValue = metadata?.algorithm;
  if (metadata?.nested_cv && !binary) {
    thirdMetricLabel = 'F1 · permanece matriculado';
    thirdMetricValue = metadata.metrics.enrolled_f1.toFixed(3);
  }
  if (binary) {
    thirdMetricLabel = 'Precisão de evasão';
    thirdMetricValue = metadata.metrics.dropout_precision.toFixed(3);
  }

  async function refresh() {
    setError('');
    setLoading(true);
    try {
      const [list, info, samples] = await Promise.all([api('/evaluations'), api('/model'), api('/examples')]);
      setRecords(list);
      setMetadata(info);
      setExamples(samples);
    } catch (failure) {
      setError(`Não foi possível carregar os dados. ${failure.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  function openRecord(record) {
    setSelected(record);
    setFollowUp({ status: record.status, notes: record.notes, next_contact: record.next_contact || '' });
    setView('overview');
    setError('');
    setNotice('');
  }

  function newEvaluation() {
    setSelected(null);
    setView('overview');
    setForm(initialForm);
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  async function evaluate(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const activeFields = ['reference', ...(metadata?.features || [])];
      const payload = Object.fromEntries(activeFields.map(key => {
        const inputName = key === 'grade' ? 'grade_100' : key;
        const value = key === 'reference' ? form[key].trim() : Number(form[key]);
        return [inputName, value];
      }));
      const record = await api('/evaluations', { method: 'POST', body: JSON.stringify(payload) });
      setRecords(current => [record, ...current]);
      openRecord(record);
      setForm(initialForm);
      setNotice('Avaliação registrada. O acompanhamento já pode ser iniciado.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveFollowUp(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await api(`/evaluations/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...followUp, next_contact: followUp.next_contact || null, version: selected.version }),
      });
      setRecords(current => current.map(record => record.id === updated.id ? updated : record));
      setSelected(updated);
      setNotice('Acompanhamento salvo.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeRecord() {
    if (!window.confirm(`Excluir a avaliação de ${selected.reference} e seu acompanhamento?`)) return;
    setBusy(true);
    setError('');
    try {
      await api(`/evaluations/${selected.id}`, { method: 'DELETE' });
      setRecords(current => current.filter(record => record.id !== selected.id));
      setSelected(null);
      setNotice('Avaliação excluída.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function fillExample(index) {
    const { target, ...profile } = examples[index];
    setForm({ ...initialForm, ...profile, grade: profile.grade * 5, reference: `DEMO-${index + 1}` });
  }

  const pending = records.filter(record => record.prediction === 'Dropout' && record.status === 'Pendente').length;
  const active = records.filter(record => record.status === 'Em acompanhamento').length;
  const completed = records.filter(record => record.status === 'Concluído').length;
  const filtered = records.filter(record =>
    record.reference.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    (!classFilter || record.prediction === classFilter) &&
    (!statusFilter || record.status === statusFilter)
  ).sort((a, b) => sortOrder === 'oldest' ? a.id - b.id : b.id - a.id);
  const indicatorFields = metadata?.features || Object.keys(initialForm).slice(1, 9);
  const filledIndicators = indicatorFields.filter(key => form[key] !== '' && form[key] !== undefined && form[key] !== null).length;
  const hasFilters = Boolean(query || classFilter || statusFilter);

  function clearFilters() { setQuery(''); setClassFilter(''); setStatusFilter(''); }

  function exportHistory() {
    const safe = value => {
      let text = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const rows = [['Identificação', 'Classe prevista', 'Situação', 'Data da avaliação', 'Próximo contato', 'Versão do modelo'], ...filtered.map(record => [record.reference, labels[record.prediction], record.status, record.created_at, record.next_contact || '', record.model_version])];
    const csv = '\uFEFF' + rows.map(row => row.map(safe).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'aluno-em-foco-historico.csv';
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(`${filtered.length} avaliações exportadas. O arquivo contém os registros exibidos pelos filtros atuais.`);
  }

  function numberField(key, min, max, step = 1) {
    let label = profileLabels[key];
    if (key === 'grade') label = max === 0 ? 'Média das aprovadas (0 sem aprovações)' : 'Média das aprovadas (50 a 100)';
    return <label key={key}>{label}
      <input type="number" required min={min} max={max} step={step} value={form[key]}
        onChange={event => setForm({ ...form, [key]: event.target.value })} />
    </label>;
  }

  function selectField(key, options) {
    return <label key={key}>{profileLabels[key]}
      <select required value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })}>
        <option value="">Selecione</option>
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>;
  }

  return <div className="shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={event => { event.preventDefault(); navigate('evaluations'); }}>
        <span className="brand-mark">af</span><span>Aluno<br /><strong>em Foco</strong></span>
      </a>
      <p className="sidebar-caption">Acompanhamento acadêmico</p>
      <nav className="app-nav" aria-label="Navegação principal">
        <div className="primary-navigation direct-navigation">
          <button className={['evaluations', 'overview'].includes(view) ? 'nav-item active' : 'nav-item'} aria-current={view === 'evaluations' ? 'page' : undefined} onClick={() => navigate('evaluations')}>Avaliações</button>
          <button className={view === 'history' ? 'nav-item active' : 'nav-item'} aria-current={view === 'history' ? 'page' : undefined} onClick={() => navigate('history')} disabled={busy}>Histórico e acompanhamento</button>
        </div>
        <p className="nav-caption">SAIBA MAIS</p>
        <details className={`nav-group ${['instructions', 'system'].includes(view) ? 'group-current' : ''}`}>
          <summary>Ajuda <span className="nav-chevron" aria-hidden="true">⌄</span></summary>
          <div className="nav-group-items">
            <button className={view === 'instructions' ? 'nav-item active' : 'nav-item'} aria-current={view === 'instructions' ? 'page' : undefined} onClick={() => navigate('instructions')}>Instruções de uso</button>
            <button className={view === 'system' ? 'nav-item active' : 'nav-item'} aria-current={view === 'system' ? 'page' : undefined} onClick={() => navigate('system')}>Como funciona</button>
          </div>
        </details>
        <details className={`nav-group ${['execution', 'tests'].includes(view) ? 'group-current' : ''}`}>
          <summary>Documentação técnica <span className="nav-chevron" aria-hidden="true">⌄</span></summary>
          <div className="nav-group-items">
            <button className={view === 'tests' ? 'nav-item active' : 'nav-item'} aria-current={view === 'tests' ? 'page' : undefined} onClick={() => navigate('tests')}>Testes e validação</button>
            <button className={view === 'execution' ? 'nav-item active' : 'nav-item'} aria-current={view === 'execution' ? 'page' : undefined} onClick={() => navigate('execution')}>Como executar</button>
            <a className="nav-item" href="/docs" target="_blank" rel="noopener noreferrer" aria-label="Swagger — abrir em nova aba">Swagger · API <span aria-hidden="true">↗</span></a>
            <a className="nav-item" href="https://colab.research.google.com/drive/1H88naAi1p4cUqZg2FG2u36aMFuWmF_Y_" target="_blank" rel="noopener noreferrer" aria-label="Notebook no Colab — abrir em nova aba">Notebook · Colab <span aria-hidden="true">↗</span></a>
            <a className="nav-item" href="https://archive.ics.uci.edu/dataset/697/predict+students+dropout+and+academic+success" target="_blank" rel="noopener noreferrer" aria-label="Dataset na UCI — abrir em nova aba">Dataset · UCI <span aria-hidden="true">↗</span></a>
            <a className="nav-item" href="/api/notebook" download>Baixar notebook <span aria-hidden="true">↓</span></a>
          </div>
        </details>
        <details className={`nav-group nav-about ${['model', 'academic', 'requirements'].includes(view) ? 'group-current' : ''}`}>
          <summary>Sobre o trabalho <span className="nav-chevron" aria-hidden="true">⌄</span></summary>
          <div className="nav-group-items">
            <button className={view === 'model' ? 'nav-item active' : 'nav-item'} aria-current={view === 'model' ? 'page' : undefined} onClick={() => navigate('model')}>Sobre a avaliação</button>
            <button className={view === 'requirements' ? 'nav-item active' : 'nav-item'} aria-current={view === 'requirements' ? 'page' : undefined} onClick={() => navigate('requirements')}>Requisitos do trabalho</button>
            <a className="nav-item" href={projectLinks.githubUrl} target="_blank" rel="noopener noreferrer">GitHub <span aria-hidden="true">↗</span></a>
            {youtubeLink(projectLinks.youtubeUrl) ? <a className="nav-item" href={youtubeLink(projectLinks.youtubeUrl)} target="_blank" rel="noopener noreferrer">YouTube <span aria-hidden="true">↗</span></a> : null}
            <button className={view === 'academic' ? 'nav-item active' : 'nav-item'} aria-current={view === 'academic' ? 'page' : undefined} onClick={() => navigate('academic')}>Sobre o aluno</button>
          </div>
        </details>
      </nav>
      <div className="sidebar-footer"><span className="status-dot" /> Protótipo acadêmico<p>Uma previsão para iniciar<br />uma conversa de apoio.</p></div>
    </aside>

    <main>
      <header className="topbar"><a className="sprint-link" href="https://pucrio.grupoa.education/plataforma/course/3385978" target="_blank" rel="noopener noreferrer">MVP da Sprint: Qualidade de Software, Segurança e Sistemas Inteligentes</a><span className="local-tag"><span aria-hidden="true" />Ambiente local</span></header>
      <div className="content">
        <div className={`page-heading ${['evaluations', 'history'].includes(view) ? 'evaluation-heading' : ''} ${view === 'history' ? 'history-heading' : ''}`}><div><p className="eyebrow">{view === 'overview' ? 'PRIMEIRO SEMESTRE' : view === 'history' ? 'ACOMPANHAMENTO' : view === 'evaluations' ? 'ALUNO EM FOCO' : 'CONHEÇA O PROJETO'}</p><h1>{view === 'overview' && selected ? 'Resultado e acompanhamento' : pageTitles[view][0]}</h1><p className="subtitle">{view === 'overview' && selected ? 'Confira a classificação e registre os próximos passos.' : pageTitles[view][1]}</p></div>
          {(view === 'evaluations' || view === 'history' || (view === 'overview' && selected)) && <button className="primary" disabled={busy} onClick={newEvaluation}>+ Nova avaliação</button>}
        </div>
        {error && <div className="feedback error" role="alert">{error} <button disabled={loading || busy} onClick={refresh}>Recarregar dados</button></div>}
        {notice && <div className="feedback success" role="status">{notice}</div>}
        {view === 'requirements' ? <ProjectRequirements onNavigate={navigate} /> : view === 'evaluations' ? <EvaluationIntro onNew={newEvaluation} onHistory={() => navigate('history')} /> : view === 'academic' ? <AcademicProfile /> : view === 'tests' ? <TestResults /> : view === 'execution' ? <ExecutionGuide /> : ['instructions', 'system'].includes(view) ? <AlunoGuide view={view} metadata={metadata} onEvaluate={() => { newEvaluation(); window.scrollTo({ top: 0, behavior: 'instant' }); }} /> : view === 'model' ? <section className="panel model-panel">
          <h2>Uma estimativa para apoiar o acompanhamento</h2>
          <p>O modelo utiliza {metadata?.features?.length || 8} indicadores para estimar o desfecho histórico mais compatível com o perfil informado. {binary ? 'A classificação binária compara evasão e conclusão entre trajetórias com desfecho conhecido.' : 'As classes representam evasão, permanência matriculado e conclusão ao final da duração normal do curso.'}</p>
          {binary && <p>A base binária reúne {metadata.train_rows + metadata.test_rows} estudantes. Os {metadata.excluded_rows} casos que ainda estavam matriculados foram excluídos deste experimento. A avaliação em estudantes que estão cursando continua pendente.</p>}
          <p>Este projeto foi desenvolvido para pesquisa e aprendizagem. O modelo usa dados portugueses, com notas de 0 a 20. Na tela, as notas vão de 0 a 100 para facilitar a leitura: 60, por exemplo, é convertido para 12 antes da previsão. A conta preserva a escala original, mas não adapta as regras de aprovação ao Brasil. Para aplicar o sistema aqui, ainda será preciso fazer mais testes com dados e critérios locais.</p>
          <p>A equipe deve confirmar a situação com o estudante antes de definir qualquer atendimento. A previsão pode conter erros. Priorize o diálogo e o acesso ao apoio.</p>
          {metadata && <>
            <div className="metrics model-metrics">
              <article>
                <span>{metadata.nested_cv ? 'F1 macro · validação aninhada' : 'F1 macro · holdout histórico'}</span>
                <strong>{metadata.metrics.f1_macro.toFixed(3)}</strong>
              </article>
              <article><span>Recall de evasão</span><strong>{metadata.metrics.dropout_recall.toFixed(3)}</strong></article>
              <article><span>{thirdMetricLabel}</span><strong>{thirdMetricValue}</strong></article>
            </div>
            <p>Modelo {metadata.algorithm} · versão {metadata.version}. F1 macro dá o mesmo peso a cada classe. Recall de evasão mede a proporção de evasões identificadas. {binary && 'Precisão de evasão mede quantos casos classificados como evasão pertencem a essa classe.'}</p>
          </>}
          {metadata?.nested_cv && <><h3>Estabilidade da avaliação</h3><p>Cada divisão externa avalia uma seleção realizada apenas nos dados internos. As métricas acima reúnem essas previsões externas do processo de seleção. A tabela mostra a variação entre as cinco divisões.</p><div className="table-scroll"><table><thead><tr><th>Divisão</th><th>F1 macro</th><th>Recall de evasão</th><th>{binary ? 'Precisão de evasão' : 'F1 matriculado'}</th></tr></thead><tbody>{metadata.nested_cv.fold_metrics.map(fold => <tr key={fold.fold}><td>{fold.fold}</td><td>{fold.f1_macro.toFixed(3)}</td><td>{fold.dropout_recall.toFixed(3)}</td><td>{(binary ? fold.dropout_precision : fold.enrolled_f1).toFixed(3)}</td></tr>)}</tbody></table></div><p>O holdout {binary ? 'binário de desenvolvimento' : 'histórico'} contém {metadata.test_rows} registros e apresenta F1 macro de {metadata.historical_holdout.f1_macro.toFixed(3)}. Uma avaliação externa com outra turma ou instituição ainda é necessária.</p>{binary && <p>Os mínimos definidos antes do treinamento foram F1 macro de {metadata.requirements.f1_macro_min.toFixed(2)}, recall de evasão de {metadata.requirements.dropout_recall_min.toFixed(2)} e precisão de evasão de {metadata.requirements.dropout_precision_min.toFixed(2)}.</p>}</>}
          <p>Use um código para identificar o registro e anote apenas o que for necessário para o acompanhamento. Nesta demonstração local, utilize dados fictícios.</p>
          <a href="https://archive.ics.uci.edu/dataset/697/predict+students+dropout+and+academic+success" target="_blank" rel="noreferrer">Consultar a origem dos dados ↗</a>
        </section> : <>
          {view === 'overview' && <div className="workspace assessment-workspace">
            <section className="panel assessment">
              {selected ? <>
                <div className="section-heading"><div><p className="eyebrow">AVALIAÇÃO REGISTRADA · #{selected.id}</p><h2>{selected.reference}</h2></div><button className="text-button" onClick={newEvaluation} disabled={busy}>Nova análise</button></div>
                <div className={`result ${selected.prediction}`}><span>CLASSIFICAÇÃO DO PERFIL</span><h3>{selected.label}</h3><p>{selected.prediction === 'Dropout' ? 'Priorize uma conversa para entender dificuldades e oferecer apoio.' : 'Considere a previsão junto do histórico e do diálogo com o estudante.'}</p></div>
                <details className="profile-details"><summary>Ver dados utilizados</summary><dl>{Object.entries(selected.profile).map(([key, value]) => <div key={key}><dt>{profileLabels[key]}</dt><dd>{displayProfileValue(key, value)}</dd></div>)}</dl><small>Modelo {selected.model_version} · {new Date(selected.created_at).toLocaleString('pt-BR')}</small></details>
                <form onSubmit={saveFollowUp}>
                  <h3 className="form-heading">Próximos passos</h3>
                  <div className="form-grid"><label>Situação<select value={followUp.status} onChange={event => setFollowUp({ ...followUp, status: event.target.value })}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>
                    <label>Próximo contato<input type="date" value={followUp.next_contact} onChange={event => setFollowUp({ ...followUp, next_contact: event.target.value })} /></label></div>
                  <label>Anotações do acompanhamento<textarea rows="3" maxLength="3000" value={followUp.notes} placeholder="Registre o contato e o apoio combinado." onChange={event => setFollowUp({ ...followUp, notes: event.target.value })} /></label>
                  <div className="form-actions"><button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar acompanhamento'}</button><button className="text-button danger" type="button" disabled={busy} onClick={removeRecord}>Excluir avaliação</button></div>
                </form>
              </> : <>
                <div className="section-heading"><div><p className="eyebrow">DADOS ACADÊMICOS</p><h2>Nova avaliação</h2></div><span className="subtle">{metadata?.features?.length || 8} indicadores</span></div>
                <div className="form-progress"><div><span>Indicadores preenchidos</span><strong>{filledIndicators} de {indicatorFields.length}</strong></div><progress aria-label="Indicadores preenchidos" max={indicatorFields.length} value={filledIndicators} /></div>
                <p className="form-description">Use os dados do primeiro semestre. Identifique o estudante por um código interno. {binary && 'O modelo compara os desfechos evasão e conclusão.'}</p>
                <form onSubmit={evaluate}>
                  <label>Identificação interna<input required maxLength="80" value={form.reference} placeholder="Ex.: ALUNO-015" onChange={event => setForm({ ...form, reference: event.target.value })} /></label>
                  <div className="form-grid">
                    {numberField('enrolled', 0, 40)}{numberField('approved', 0, 40)}
                    {numberField('grade', gradeMinimum, gradeMaximum, 'any')}{numberField('age', 16, 100)}
                    {selectField('tuition_current', [[1, 'Sim'], [0, 'Não']])}
                    {selectField('debtor', [[1, 'Sim'], [0, 'Não']])}
                    {selectField('scholarship', [[1, 'Sim'], [0, 'Não']])}
                    {selectField('daytime', [[1, 'Diurno'], [0, 'Noturno']])}
                    {metadata?.features?.includes('evaluations') && numberField('evaluations', 0, 100)}
                    {metadata?.features?.includes('without_evaluations') && numberField('without_evaluations', 0, 40)}
                    {metadata?.features?.includes('credited') && numberField('credited', 0, 40)}
                  </div>
                  <p className="field-help">Com unidades aprovadas, informe média de 50 a 100, inclusive. Sem unidades aprovadas, informe 0. A média é dividida por 5 para o modelo, de modo que 50 equivale a 10 na escala portuguesa.</p>
                  <details className="assessment-help"><summary>Sobre as notas e os dados informados</summary><p className="field-help">A escala de 0 a 100 facilita o entendimento. Projeto de pesquisa e aprendizagem; o uso no Brasil exige mais testes e validação local. Mensalidades em dia e existência de dívida são indicadores distintos.</p></details>
                  {metadata?.features?.includes('evaluations') && <p className="field-help">Avaliações realizadas incluem os atos de avaliação do semestre e podem superar a quantidade de unidades. Unidades creditadas são as reconhecidas por equivalência.</p>}
                  <button className="primary full-width" disabled={busy || loading || !metadata}>{busy ? 'Avaliando…' : 'Avaliar e registrar →'}</button>
                </form>
                {examples.length > 0 && <div className="demo"><span>Experimentar com dados da base</span><div>{examples.map((sample, index) => <button key={index} type="button" disabled={busy} onClick={() => fillExample(index)}>Exemplo {index + 1}</button>)}</div></div>}
              </>}
            </section>

            <aside className="insights">
              <section className="panel"><p className="eyebrow">DISTRIBUIÇÃO DAS PREVISÕES</p><h2>Trajetórias avaliadas</h2><p className="form-description">Uma mesma identificação pode ter mais de uma avaliação.</p>
                {Object.entries(visibleLabels).map(([key, label]) => { const count = records.filter(record => record.prediction === key).length; return <div className="distribution" key={key}><div><span>{label}</span><strong>{count}</strong></div><div className="bar-track"><div className={`bar ${key}`} style={{ width: `${records.length ? count / records.length * 100 : 0}%` }} /></div></div>; })}
              </section>
              <section className="support-note"><span className="note-icon">↗</span><h2>O apoio começa<br />com uma conversa.</h2><p>A previsão é uma estimativa. Confirme a situação do estudante e registre as ações combinadas.</p><button className="text-button" onClick={() => navigate('history')}>Consultar histórico →</button></section>
            </aside>
          </div>}

          {view === 'history' && <>
          <section className="metrics summary-metrics" aria-label="Resumo do acompanhamento">
            <article><span>Avaliações registradas</span><strong>{records.length}</strong><small>Histórico de análises</small></article>
            <article className="attention"><span>Aguardam primeiro contato</span><strong>{pending}</strong><small>Previsão de evasão e status pendente</small></article>
            <article><span>Em acompanhamento</span><strong>{active}</strong><small>Atendimento em andamento</small></article>
            <article><span>Acompanhamentos concluídos</span><strong>{completed}</strong><small>Registros finalizados pela equipe</small></article>
          </section>

          <section className="panel history"><div className="section-heading"><div><p className="eyebrow">SEUS REGISTROS</p><h2>Histórico de avaliações</h2></div><div className="history-actions"><button className="evaluation-secondary" disabled={loading || busy || !filtered.length} onClick={exportHistory}>Exportar CSV <span aria-hidden="true">↓</span></button><button className="text-button" disabled={loading || busy} onClick={refresh}>Atualizar</button></div></div>
            <p className="field-help">Os registros antigos preservam as médias e classificações originais. A versão do modelo aparece nos detalhes de cada avaliação.</p>
            <div className="history-toolbar"><div className="filter-tabs" role="group" aria-label="Filtrar por acompanhamento">{[['', 'Todas'], ...statuses.map(status => [status, status === 'Concluído' ? 'Concluídos' : status === 'Pendente' ? 'Pendentes' : status])].map(([value, label]) => <button key={value} className={statusFilter === value ? 'filter-tab selected' : 'filter-tab'} aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)}>{label}</button>)}</div>{hasFilters && <button className="text-button" onClick={clearFilters}>Limpar filtros</button>}</div>
            <div className="filters"><label>Buscar identificação<input type="search" placeholder="Buscar aluno…" value={query} onChange={event => setQuery(event.target.value)} /></label><label>Previsão<select value={classFilter} onChange={event => setClassFilter(event.target.value)}><option value="">Todas as previsões</option>{Object.entries(visibleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Situação<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">Todas as situações</option>{statuses.map(status => <option key={status}>{status}</option>)}</select></label><label>Ordenar por<select aria-label="Ordenar por" value={sortOrder} onChange={event => setSortOrder(event.target.value)}><option value="recent">Mais recentes</option><option value="oldest">Mais antigas</option></select></label></div><p className="history-count" role="status">{loading ? 'Carregando registros…' : `${filtered.length} ${filtered.length === 1 ? 'avaliação encontrada' : 'avaliações encontradas'}`}</p>
            {loading ? <p role="status" className="empty">Carregando avaliações…</p> : filtered.length === 0 ? <div className="empty"><h3>{records.length ? 'Nenhuma avaliação com esses filtros.' : 'O acompanhamento começa aqui.'}</h3><p>{records.length ? 'Ajuste os filtros para consultar o histórico.' : 'Preencha a primeira avaliação ou utilize um exemplo para conhecer o fluxo.'}</p></div> : <div className="table-scroll"><table><thead><tr><th>Identificação</th><th>Desfecho previsto</th><th>Situação</th><th>Próximo contato</th><th><span className="sr-only">Ações</span></th></tr></thead><tbody>{filtered.map(record => <tr key={record.id}><td><strong>{record.reference}</strong><small>{new Date(record.created_at).toLocaleDateString('pt-BR')} · #{record.id}</small></td><td><Badge prediction={record.prediction} /></td><td>{record.status}</td><td>{record.next_contact ? record.next_contact.split('-').reverse().join('/') : 'A definir'}</td><td><button className="text-button" disabled={busy} onClick={() => { openRecord(record); window.scrollTo({ top: 150, behavior: 'smooth' }); }}>Abrir <span className="sr-only">{record.reference}</span> ↗</button></td></tr>)}</tbody></table></div>}
          </section>
          </>}
        </>}
        <footer className="page-footer">Aluno em Foco · Protótipo acadêmico <span>Pesquisa e aprendizagem · base portuguesa · notas de 0 a 100</span></footer>
      </div>
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
