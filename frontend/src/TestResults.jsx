import React, { useEffect, useState } from 'react';

const titles = {
  test_exported_binary_pipeline_meets_fixed_requirements: 'Desempenho do modelo exportado: F1, recall e precisão',
  test_enrolled_is_excluded_and_external_predictions_are_traceable: 'Separação das amostras e rastreabilidade da avaliação',
  test_four_algorithms_and_feature_variants_are_compared: 'Comparação dos quatro algoritmos com oito e onze indicadores',
  test_backend_refuses_model_with_insufficient_dropout_precision: 'Bloqueio de modelo abaixo do mínimo de precisão',
  test_evaluation_persists_and_follow_up_prevents_lost_updates: 'Persistência e proteção contra edições concorrentes',
  test_invalid_academic_record_is_rejected: 'Rejeição de dados acadêmicos inconsistentes',
  test_missing_expanded_fields_are_not_silently_replaced_with_zero: 'Validação dos campos exigidos pelo contrato',
  test_legacy_profile_remains_readable_and_editable_with_expanded_contract: 'Compatibilidade de leitura e edição de registros',
  test_grade_scale_conversion_preserves_prediction_and_canonical_storage: 'Conversão de notas preserva predição e armazenamento',
  test_invalid_or_ambiguous_grade_scales_are_rejected: 'Rejeição de médias inválidas ou escalas ambíguas',
  test_frontend_examples_respect_original_grade_equivalence: 'Exemplos do formulário respeitam a equivalência de notas',
  test_report_reads_passed_cases_without_exposing_internal_messages: 'Relatório representa os resultados e limita dados expostos',
  test_report_does_not_approve_failed_skipped_or_empty_suites: 'Relatório distingue falha, erro, teste ignorado e execução vazia',
};
const statusLabels = { passed: 'Passou', failed: 'Falhou', error: 'Erro', skipped: 'Ignorado' };
const fmt = n => Number.isFinite(n) ? n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) : '—';
export default function TestResults() {
  const [report, setReport] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  async function refresh() {
    setLoading(true);setError('');
    try {
      const response = await fetch('/api/tests', { cache: 'no-store' });
      if (!response.ok) throw new Error('Não foi possível consultar o relatório. Confira se o backend está disponível.');
      setReport(await response.json());
    } catch (failure) { setError(failure.message); } finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);
  const metrics = [['F1 macro', 'f1_macro'], ['Recall de evasão', 'dropout_recall'], ['Precisão de evasão', 'dropout_precision']];
  const ready = report?.available && report?.matches_current_artifacts;
  return <div className="guide tests-guide">
    <div className="guide-intro"><p className="eyebrow">RESULTADOS DOS TESTES</p><p>Aqui você encontra o resultado de uma execução do PyTest. Os testes conferem o desempenho do modelo e o funcionamento da aplicação. Abrir ou atualizar esta página apenas consulta o relatório salvo.</p><button className="primary" onClick={refresh} disabled={loading}>{loading ? 'Consultando…' : 'Atualizar relatório'}</button></div>
    {error && <p className="feedback error" role="alert">{error}</p>}
    {!loading && report && !report.available && <section className="panel guide-section"><h2>Relatório ainda não disponível</h2><p>O relatório aparece depois de executar a preparação local ou construir a imagem Docker. Enquanto isso, não há resultados para mostrar.</p></section>}
    {report?.available && <>
      <section className="panel guide-section"><h2>Resultado da execução</h2>
        {!ready && <p className="feedback error" role="alert">Alguns arquivos mudaram desde a execução registrada. Rode os testes novamente para verificar a versão atual.</p>}
        <div className={`test-outcome ${ready && report.summary.passed_all ? 'test-pass' : 'test-attention'}`}><strong>{ready ? (report.summary.passed_all ? 'Todos os testes passaram' : 'Alguns testes não passaram') : 'Relatório desatualizado'}</strong><p>{report.summary.passed} passaram · {report.summary.failed} falharam · {report.summary.error} com erro · {report.summary.skipped} ignorados · {report.summary.total} no total</p></div>
        <p>Execução concluída em <strong>{new Date(report.executed_at).toLocaleString('pt-BR')}</strong> (horário do navegador). Modelo verificado: <strong>{report.model_version}</strong>. A correspondência entre arquivos atuais e relatório é {ready ? 'confirmada' : 'não confirmada'}.</p>
        <p>Alguns testes são repetidos com notas e entradas diferentes. Cada cenário conta como um caso. O relatório mostra aquela execução; ele não acompanha o sistema continuamente nem certifica seu uso em uma instituição.</p>
      </section>
      <section className="panel guide-section"><h2>Requisito de desempenho do modelo</h2><p>Os limites foram definidos para o estudo acadêmico. O teste carrega o pipeline utilizado pela API, faz predições no holdout e recalcula as métricas. Também confere as predições externas da validação aninhada.</p><div className="table-scroll"><table><thead><tr><th scope="col">Métrica</th><th scope="col">Mínimo</th><th scope="col">Validação aninhada</th><th scope="col">Holdout</th><th scope="col">Critério numérico</th></tr></thead><tbody>{metrics.map(([label,key]) => {
        const limit=report.thresholds[`${key}_min`]; const passed=report.metrics[key]>=limit && report.holdout[key]>=limit;
        return <tr key={key}><td>{label}</td><td>≥ {fmt(limit)}</td><td>{fmt(report.metrics[key])}</td><td>{fmt(report.holdout[key])}</td><td><span className={`test-badge ${passed ? 'test-pass' : 'test-attention'}`}>{passed ? 'Atendido' : 'Não atendido'}</span></td></tr>;
      })}</tbody></table></div><p>Os três critérios devem ser atendidos. Além deles, o modelo precisa superar a referência majoritária. Valores próximos de 1 indicam melhor desempenho; F1 macro não representa percentual de acertos.</p></section>
      <section className="panel guide-section"><h2>Verificações executadas</h2><p>A lista mostra o que foi verificado, se o teste passou e quanto tempo levou.</p><div className="table-scroll"><table><thead><tr><th scope="col">Verificação</th><th scope="col">Resultado</th><th scope="col">Tempo</th></tr></thead><tbody>{report.cases.map((item,i)=>{
        const base=item.name.split('[')[0]; const scenario=item.name.includes('[') ? item.name.slice(item.name.indexOf('[')) : '';
        return <tr key={`${item.name}-${i}`}><td>{titles[base] || 'Verificação automatizada'} {scenario && <small>Cenário {scenario}</small>}<details><summary>Identificador técnico</summary><code>{item.name}</code></details></td><td><span className={`test-badge ${item.status==='passed'?'test-pass':'test-attention'}`}>{statusLabels[item.status] || item.status}</span></td><td>{fmt(item.duration_seconds)} s</td></tr>;
      })}</tbody></table></div></section>
    </>}
    <section className="panel guide-section"><h2>Como reproduzir os testes</h2><p><strong>Com Docker:</strong> a construção executa os testes e só produz a imagem final se todos passarem. Para forçar uma nova execução completa, use na pasta do projeto:</p><pre className="test-command"><code>{'docker compose build --no-cache app\ndocker compose up -d --wait'}</code></pre><p><strong>Sem Docker, no PowerShell:</strong> após preparar o ambiente, execute os comandos em sequência. Se houver falhas ou erros, eles também aparecem no relatório.</p><pre className="test-command"><code>{String.raw`.\.venv\Scripts\python.exe -m pytest -q --junitxml=reports/test-results.xml
.\.venv\Scripts\python.exe backend/test_report.py reports/test-results.xml reports/test-report.json`}</code></pre><p>O script preparar.ps1 também gera esse relatório. Após uma nova execução, use Atualizar relatório nesta página.</p><p>Os testes automatizados ajudam a evitar a substituição por um modelo abaixo dos limites. Para aplicar no sistema brasileiro, ainda são necessários mais testes e validação com dados e critérios locais.</p></section>
  </div>;
}
