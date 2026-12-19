import React from 'react';

const requirements = [
  { number: '01', title: 'Dataset para classificação', status: 'Atendido', description: 'Base pública da UCI com os rótulos evasão e conclusão. O estudo usa 3.630 trajetórias com desfecho conhecido.', evidence: 'Notebook: contexto e população · data/data.csv' },
  { number: '02', title: 'Treinamento e comparação', status: 'Atendido', description: 'Carga pela URL, holdout estratificado 80/20 e quatro algoritmos comparados na escala original, padronizada e normalizada. O notebook apresenta os boxplots antes do Grid Search e após o ajuste. A busca de hiperparâmetros usa pipelines e validação aninhada, com tabela, boxplots e exportação do pipeline.', evidence: 'Notebook: preparação, validação e exportação · ml/train.py · artifacts/' },
  { number: '03', title: 'Notebook como relatório', status: 'Atendido', description: 'Python e Scikit-Learn, células de texto, análise dos resultados e conclusão. A versão final acompanha o projeto e inclui as comparações verificadas localmente. O atalho da aplicação abre a versão final compartilhada no Colab.', evidence: 'notebooks/aluno_em_foco_final.ipynb · atalho Notebook e download na lateral' },
  { number: '04', title: 'Aplicação full stack', status: 'Atendido', description: 'O React recebe os dados e mostra a classe prevista. O FastAPI carrega o pipeline salvo e realiza a predição. A aplicação também registra o acompanhamento no SQLite. ReactDOM faz a renderização; Vite é usado apenas no desenvolvimento e na compilação.', evidence: 'frontend/src/ · backend/app/main.py · Avaliações e Histórico' },
  { number: '05', title: 'Teste de desempenho com PyTest', status: 'Atendido', description: 'O teste carrega o modelo utilizado pela API e recalcula as métricas. Exige F1 macro mínimo de 0,80, recall de evasão de 0,80 e precisão de evasão de 0,75. A construção da imagem é interrompida se houver reprovação.', evidence: 'backend/tests/test_model.py · artifacts/thresholds.json · menu Testes e validação', action: 'tests' },
  { number: '06', title: 'Segurança e privacidade', status: 'Atendido', description: 'O trabalho discute pseudonimização, minimização de dados, reidentificação, vieses e supervisão humana. O backend valida entradas e usa SQL parametrizado. A demonstração é local; autenticação e outros controles são necessários para uso institucional.', evidence: 'Notebook e README: segurança · Como funciona: segurança e limites', action: 'system' },
];
export function youtubeLink(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname) ? url.href : ''; }
  catch { return ''; }
}
export default function ProjectRequirements({ onNavigate }) {
  return <div className="guide requirements-page">
    <div className="guide-intro"><p className="eyebrow">REQUISITOS DA SPRINT</p><p>Os seis requisitos do MVP foram atendidos. Consulte as evidências de cada requisito e os arquivos correspondentes.</p></div>
    <div className="requirements-grid">{requirements.map(item => <section className="panel guide-section requirement-card" key={item.number}><div className="requirement-head"><span className="requirement-number">REQUISITO {item.number}</span><span className="requirement-status test-pass">{item.status}</span></div><h2>{item.title}</h2><p>{item.description}</p><div className="requirement-evidence"><strong>Onde conferir</strong><br/>{item.evidence}</div>{item.action && <button className="text-button" onClick={() => onNavigate(item.action)}>{item.action === 'tests' ? 'Consultar os testes →' : 'Ver como funciona →'}</button>}</section>)}</div>
    <section className="panel guide-section"><h2>Critérios de avaliação do MVP</h2><div className="table-scroll"><table><thead><tr><th scope="col">Critério</th><th scope="col">Valor</th><th scope="col">Evidência no projeto</th></tr></thead><tbody>{[
      ['Notebook executando no Colab', '1,0 ponto', 'Notebook final compartilhado no Colab e disponível para download na aplicação.'],
      ['Processo de criação e documentação', '2,0 pontos', 'Etapas, decisões, comparação dos quatro modelos e exportação no notebook.'],
      ['Análise de resultados', '1,0 ponto', 'Métricas, comparação visual, interpretação e conclusão.'],
      ['Integração full stack', '2,0 pontos', 'Formulário → API → modelo → classe na tela.'],
      ['Teste automatizado do modelo', '1,0 ponto', 'PyTest com métricas e limites; relatório na interface.'],
      ['Código limpo e qualidade', '1,0 ponto', 'Organização por componentes e funções; avaliação qualitativa do professor.'],
    ].map(([title,score,evidence])=><tr key={title}><td>{title}</td><td>{score}</td><td>{evidence}</td></tr>)}</tbody></table></div></section>
    <section className="panel guide-section"><h2>Escopo do MVP</h2><p>As métricas se referem ao estudo com dados portugueses. O projeto tem fins de pesquisa e aprendizagem; a aplicação no Brasil exige mais testes e validação local.</p></section>
  </div>;
}