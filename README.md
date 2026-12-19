# Aluno em Foco

O Aluno em Foco é um projeto acadêmico que usa dados do primeiro semestre para classificar perfis de estudantes em duas classes: evasão e conclusão. Na aplicação, a equipe preenche oito indicadores, consulta o resultado e registra o acompanhamento. O sistema foi desenvolvido com React, FastAPI e SQLite.

## Demonstração e materiais de entrega

- [Notebook final incluído no repositório](notebooks/aluno_em_foco_final.ipynb)
- [Cópia compartilhada do Colab](https://colab.research.google.com/drive/1H88naAi1p4cUqZg2FG2u36aMFuWmF_Y_)
- [Apresentação no YouTube](https://www.youtube.com/watch?v=5ewi_dTQiY0)

O notebook no repositório e o download na aplicação incluem as comparações de escala desta entrega. O atalho Colab abre a cópia final compartilhada. Alterações no arquivo local precisam ser enviadas ao Drive separadamente.

## Executar com Docker

Instale e abra o [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) usando containers Linux. Não é necessário instalar Python ou Node.js no computador para esta opção. A primeira construção precisa de internet e pode levar alguns minutos.

Na pasta do projeto, execute:

```powershell
docker compose up --build -d --wait
```

No Windows, também pode usar `.\iniciar-docker.ps1`. Abra **http://127.0.0.1:8003**; a documentação da API está em **http://127.0.0.1:8003/docs**. A porta 8003 permite manter a execução local na 8002. Para personalizar, copie `.env.example` para `.env` e ajuste `ALUNO_PORT`.

A imagem compila o React e instala as dependências Python. O estágio de validação executa o PyTest antes de produzir a imagem final. O backend carrega o modelo já exportado, sem novo treinamento. O processo roda com usuário sem privilégios de administrador e possui verificação de saúde em `/api/health`.

```powershell
docker compose ps
docker compose logs -f app
docker compose down
```

`down` encerra o container e mantém o volume nomeado `alunos-data`. Para iniciar novamente, use `docker compose up -d --wait`. Após alterações no código ou no modelo, use `docker compose up --build -d --wait`.

O SQLite do container fica no volume em `/app/runtime/alunos.sqlite3`. O banco local em `runtime/alunos.sqlite3` não é copiado para a imagem: a primeira execução Docker começa com seu próprio histórico vazio. Não use `docker compose down -v` se quiser preservar o histórico, pois essa opção remove o volume e seus registros.

Verificação da instalação em 16/12/2026 no Docker Desktop com containers Linux: imagem construída, 24 testes passando durante a construção, container saudável, frontend e predição acessíveis, registro e acompanhamento persistidos após reinício. Menus, gráfico e tabelas conferidos em telas de computador e celular. A imagem foi construída localmente, sem publicação em registry.

## Executar sem Docker

Requer Node.js 20.19+ ou 22.12+. No Windows, execute na pasta do projeto.

```powershell
.\preparar.ps1
.\iniciar.ps1
```

O preparo baixa um Python 3.12 isolado, instala dependências, gera o frontend e executa os testes. Requer internet. Os artefatos treinados já acompanham a entrega. O início da aplicação carrega o pipeline local, sem treinar.

Abra [a aplicação](http://127.0.0.1:8002) ou [o Swagger](http://127.0.0.1:8002/docs). O SQLite fica em `runtime/alunos.sqlite3`. O script de início atende somente em loopback. Para desenvolvimento do React, execute `npm --prefix frontend run dev`, que atende na porta 5174 e encaminha `/api` para 8002.

Com um Python já instalado, também é possível criar `.venv` com `py -3.12 -m venv .venv`, instalar `requirements.txt` com pip, executar `npm --prefix frontend ci`, `npm --prefix frontend run build` e iniciar pelo mesmo script.

## Problema e população

A fonte original tem 4.424 estudantes. O experimento binário utiliza 3.630 trajetórias com desfecho conhecido, sendo 1.421 de evasão (`Dropout`) e 2.209 de conclusão (`Graduate`). Os 794 ainda matriculados (`Enrolled`) foram excluídos antes da separação. Eles não foram transformados em exemplos de conclusão.

A proposta é ajudar a organizar uma conversa de apoio. A avaliação do modelo considera estudantes com desfecho conhecido. Antes de utilizá-lo com quem ainda está cursando, será necessário testar seu desempenho nessa população.

## Modelo e avaliação

O modelo 3.0.0 é um SVM RBF, C=8, normalização MinMax e pesos 1,5 para evasão e 1 para conclusão. A seleção interna favoreceu os oito indicadores, mantendo o formulário compacto. Foram comparados também onze campos, com avaliações realizadas, unidades sem avaliação e unidades creditadas do primeiro semestre.

| Métrica | Validação aninhada | Holdout binário | Mínimo fixo |
| --- | --- | --- | --- |
| F1 macro | 0,867 | 0,881 | 0,80 |
| Recall de evasão | 0,809 | 0,824 | 0,80 |
| Precisão de evasão | 0,863 | 0,883 | 0,75 |

A média de F1 macro entre os cinco folds externos foi 0,867, com desvio-padrão de 0,008. A referência majoritária teve F1 macro de aproximadamente 0,378. A validação aninhada avalia o processo completo de seleção, que pode escolher configurações diferentes em cada fold. O holdout avalia o pipeline final. Os dois conjuntos atenderam aos critérios definidos antes deste experimento.

Os resultados se referem à base portuguesa deste estudo. Para uso institucional, falta avaliar o modelo com outro grupo de estudantes e com os dados locais. Também há uma limitação na fonte: não é possível confirmar com precisão quando os indicadores financeiros foram coletados.

## Notebook independente e reprodução

Abra `notebooks/aluno_em_foco_final.ipynb` pelo menu Arquivo → Fazer upload de notebook no Google Colab e execute todas as células. No Colab, a instalação respeita as restrições das bibliotecas do ambiente e mantém Scikit-Learn 1.7.2; fora dele, utiliza as versões locais fixadas. Baixa a fonte por URL e funciona independentemente da aplicação.

O notebook compara KNN, Árvore de Decisão, Naive Bayes e SVM. A apresentação segue esta ordem.

1. **Escala original.** Boxplot dos quatro algoritmos com parâmetros padrão.
2. **Três tratamentos antes da busca.** Boxplot com escala original, padronização (StandardScaler) e normalização (MinMaxScaler), mantendo os parâmetros padrão.
3. **Grid Search.** Nova comparação após ajustar hiperparâmetros em três divisões internas de cada rodada. Os cinco folds externos medem o F1 macro fora da busca interna. A codificação de categorias e o tratamento de escala ficam no pipeline, ajustados com o treino de cada divisão.
4. **Seleção e avaliação final.** O protocolo do modelo servido também considera recall e precisão de evasão. Os 20% do holdout ficam reservados para esse teste.

Os primeiros três passos usam os oito indicadores do formulário no conjunto de desenvolvimento. Após o Grid Search, o SVM na escala original ficou com o maior F1 macro médio nessa análise, **0,871**. O pipeline atualmente servido foi selecionado pelo protocolo principal e usa normalização MinMax.

[Boxplot original](entrega/comparacao_escala_original.png) · [Antes do Grid Search](entrega/comparacao_antes_grid.png) · [Após o Grid Search](entrega/comparacao_tratamentos.png)

O desenvolvimento tem 2.904 registros e o holdout 726. Todo pré-processamento é ajustado dentro dos folds. A escolha de campos e hiperparâmetros usa as avaliações internas. Os limites são gravados antes do treinamento e não são reduzidos em função dos resultados.

Com o ambiente preparado pelo script, o treinamento local pode ser repetido com os comandos abaixo.

```powershell
.\.tools\uv.exe pip install --python .\.venv\Scripts\python.exe -r requirements-ml.txt
.\.venv\Scripts\python.exe ml/train.py
```

O script salva o estudo em `experiments/binary`. Somente uma candidata aprovada recebe `model.joblib` e `metadata.json` nessa pasta. O notebook copia o pacote aprovado para `artifacts`, usado pelo backend. Ao substituir o modelo, atualize também os metadados, o protocolo, os limites e os dados de avaliação daquela execução. Os hashes ajudam a conferir se os arquivos correspondem entre si; não são uma assinatura digital de origem.

Os relatórios incluem `comparison.csv`, `nested_folds.csv`, `nested_oof.csv`, `internal_selection.json`, `evaluation.json`, `protocol.json`, `thresholds.json`, a matriz de confusão e o boxplot `model_comparison.png`.

Na revisão final de 14/12/2026, as 11 células de código do notebook foram executadas integralmente em um kernel Jupyter local, em pasta isolada, com download por URL e sem erros. As métricas foram reproduzidas exatamente. Em 16/12/2026, o acesso público e a saída salva da instalação corrigida foram conferidos em uma cópia anterior no Colab: Scikit-Learn 1.7.2, pandas 2.2.3, NumPy 2.4.6, SciPy 1.16.3, Joblib 1.6.0 e Matplotlib 3.10.0, sem a mensagem anterior de conflito. Essa conferência confirma a instalação; não certifica a execução integral das demais células hospedadas. As versões locais e do Docker permanecem as mesmas.

## Testes

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Os testes carregam o mesmo arquivo de modelo utilizado pela API, conferem hash, classes e contrato e exigem os três mínimos fixos no holdout e nas predições externas aninhadas. Também verificam exclusão de `Enrolled`, distribuição e separação das amostras, comparação dos quatro algoritmos e desempenho acima da referência majoritária.

O backend recusa uma versão com precisão publicada abaixo do mínimo. Os testes de fluxo abrangem classificação, persistência, edição com controle de versão, validação acadêmica, campos obrigatórios em contrato ampliado e leitura e edição de registros legados de três classes.

## Entradas e histórico

O projeto foi desenvolvido para pesquisa e aprendizagem. Como a base portuguesa usa notas de 0 a 20, a interface faz uma conversão para 0 a 100 para facilitar a leitura. Por exemplo, 60 é dividido por 5 e chega ao modelo como 12. A conta mantém o significado da nota original, mas não adapta os critérios de aprovação ao Brasil. Para isso, serão necessários mais testes com dados e regras locais.

As oito entradas são unidades matriculadas, unidades aprovadas, média das aprovadas, idade no ingresso, mensalidades em dia, bolsista, turno e existência de dívida. Mensalidades em dia e dívida são indicadores distintos. O modelo usa dados e critérios portugueses, com notas de 0 a 20. A interface exibe as notas de 0 a 100 e o backend divide a média por 5 antes de executar o modelo. Sem aprovações, informe média zero.

A API aceita exatamente uma das alternativas, `grade_100` entre 0 e 100, usada pelo frontend, ou `grade` entre 0 e 20, mantida para os consumidores existentes. A validação rejeita valores fora do intervalo, ausência da média e envio simultâneo das duas escalas. No banco, a média é armazenada em 0 a 20. A interface multiplica por 5 ao preencher exemplos e exibir os registros, incluindo os antigos, evitando migração ou conversão duplicada dos dados.

O formulário aceita médias de 50 a 100, inclusive, quando há unidades aprovadas, equivalentes a 10 a 20 na escala portuguesa. Sem unidades aprovadas, a média deve ser zero. O mínimo 50 preserva a equivalência do critério de aprovação da instituição de origem. A validação em instituições brasileiras continua pendente e depende dos critérios e dados locais. As métricas do modelo permanecem referidas à população portuguesa do estudo. [Critério de aprovação de Portalegre](https://www.ipportalegre.pt/media/filer_public/73/0c/730c6f45-2492-4265-bb7c-b085332e8cc0/despacho29.pdf).

O backend aplica o mesmo limite canônico às duas formas de entrada, mínimo 10 em `grade` ou 50 em `grade_100`, quando há aprovações. Os exemplos exibidos na interface são selecionados entre registros reais da amostra pública compatíveis com essa validação, sem alterar suas notas. Registros antigos continuam disponíveis com suas médias originais.

No recorte binário, foi observado um registro com unidades aprovadas e média 9,8 na escala original. Ele é preservado nos dados de treinamento e avaliação como recebido, mas fica fora dos exemplos do formulário pelo mínimo nominal 10. Essa inconsistência deve ser investigada antes de uso institucional. A interface não corrige automaticamente os dados da fonte.

A API valida até 40 unidades, idade de 16 a 100 anos e coerência entre aprovações e matrículas. Esses limites são validações do formulário, sem garantir representatividade de todos os valores na base. A variante ampliada aceita até 100 avaliações e 40 unidades creditadas ou sem avaliação, quando exigidas pelo contrato.

Novas avaliações usam somente evasão ou conclusão e registram a versão 3.0.0. Registros antigos preservam sua classe, dados e versão. Se um registro antigo tiver previsão de permanece matriculado, a interface permite consultá-lo e filtrá-lo. O acompanhamento pode ser atualizado sem reclassificar o estudante. Os dados do banco não são substituídos na atualização do modelo.

## Segurança e privacidade

Esta é uma demonstração local sem autenticação. Utilize dados fictícios. Uso institucional com dados reais exige autenticação, autorização por função, HTTPS, política de retenção, proteção do armazenamento e auditoria de acesso. A equipe deve confirmar a situação com o estudante antes de definir o atendimento.

O formulário solicita código interno em lugar de nome ou documento. Anotações devem conter apenas o necessário para acompanhamento. Pseudonimização não equivale a anonimização. A combinação de indicadores educacionais e financeiros pode permitir reidentificação. O banco local fica fora do Git e a exclusão remove o registro e suas anotações.

O backend valida entradas, limita anotações e utiliza SQL parametrizado. A edição exige a versão atual para evitar sobrescrita concorrente. A aplicação carrega apenas seu artefato local de modelo e não aceita upload de Joblib/Pickle. Nunca carregar arquivos serializados de origem desconhecida.

Avaliar disparidades e efeitos dos atributos financeiros e da idade. As previsões devem orientar oferta de apoio e manter supervisão humana e possibilidade de corrigir os dados. A exclusão de trajetórias em aberto limita a generalização para alunos ativos, e os resultados não demonstram causalidade.

## Origem e entrega acadêmica

[Predict Students' Dropout and Academic Success — UCI](https://archive.ics.uci.edu/dataset/697/predict+students+dropout+and+academic+success), de Realinho, Vieira Martins, Machado e Baptista (2021), DOI 10.24432/C5MC89. Licença CC BY 4.0. A cópia em `data/data.csv` corresponde à fonte cujo SHA-256 consta nos metadados. O notebook utiliza a URL pública da UCI.

O MVP atende aos requisitos da sprint. As evidências estão nos materiais abaixo e na página **Requisitos do trabalho** da aplicação.

| Requisito | Evidência |
| --- | --- |
| Dataset para classificação | Base pública da UCI e recorte binário documentado no notebook |
| Treinamento e comparação | Quatro algoritmos, três tratamentos de escala, boxplots, Grid Search e holdout |
| Notebook como relatório | Notebook final no repositório e cópia compartilhada no Colab |
| Aplicação full stack | React, FastAPI e SQLite integrados no fluxo de avaliação e acompanhamento |
| Testes de desempenho | PyTest aplicado ao pipeline exportado e relatório disponível no sistema |
| Segurança e privacidade | Validação das entradas, SQL parametrizado e limites do protótipo documentados |



## Navegação e layout atual

A aplicação abre em **Avaliações**, com a finalidade do projeto e o botão **Nova avaliação** à direita do título. O histórico tem o mesmo botão; não há opção separada de criação na lateral. A disposição se ajusta ao celular, mantendo os blocos principais na largura disponível e as tabelas roláveis.

| Acesso na lateral | Conteúdo |
| --- | --- |
| Avaliações | Finalidade do projeto e início de nova avaliação |
| Histórico e acompanhamento | Busca, filtros, ordenação, exportação e acompanhamento |
| Ajuda | Instruções de uso e Como funciona |
| Documentação técnica | Testes e validação, Como executar, Swagger, Colab, dataset UCI e download do notebook |
| Sobre o trabalho | Sobre a avaliação, Requisitos do trabalho e Sobre o aluno |

Os dois primeiros acessos são diretos; os demais ficam em grupos recolhíveis. A interface utiliza React/ReactDOM, CSS próprio e Fetch nativo. Vite serve ao desenvolvimento e à compilação. Não há biblioteca de componentes, gráficos ou roteamento.

O Swagger abre `/docs`; Baixar notebook usa `/api/notebook` e entrega o arquivo desta instalação. Notebook · Colab abre a cópia pública do Drive em outra aba. As cópias são separadas: atualizar o Docker não altera o Drive e executar o Colab não substitui o modelo da aplicação. Para instalar outro modelo, valide o pacote completo de artefatos. Alterações no frontend ou no notebook local exigem reconstruir a imagem com `docker compose up --build -d --wait`.

## Relatório de testes na interface

No menu **Testes e validação**, é possível consultar o relatório salvo pelo PyTest: data, versão do modelo, testes que passaram ou falharam e comparação das métricas com os limites. A página consulta `/api/tests` e avisa quando os arquivos mudaram desde a execução. Abrir o relatório não executa os testes novamente.

O Docker gera o relatório durante a construção. Para forçar nova execução, use `docker compose build --no-cache app` e depois `docker compose up -d --wait`. O preparo local também o gera. Para gerar manualmente no PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pytest -q --junitxml=reports/test-results.xml
.\.venv\Scripts\python.exe backend/test_report.py reports/test-results.xml reports/test-report.json
```

Os arquivos de execução ficam em `reports/`, fora do Git. O relatório público omite mensagens internas de falha e rastros de execução. A API de consulta não executa comandos.

## Recursos da interface

O histórico possui busca por identificação, filtros por classe e situação, atalhos Todas/Pendentes/Em acompanhamento/Concluídos, ordenação por mais recentes ou mais antigas, Limpar filtros e exportação CSV somente dos registros exibidos, na ordem selecionada. O CSV usa UTF-8 e ponto e vírgula e contém identificação, classe prevista, situação, data da avaliação, próximo contato e versão do modelo. Não inclui os indicadores acadêmicos e financeiros. Concluído é o status do atendimento e não significa conclusão do curso. O arquivo não inclui anotações; as células são escapadas para reduzir execução de fórmulas ao abrir em planilhas. O formulário mostra o progresso de preenchimento dos indicadores, sem substituir a validação das entradas.

O grupo Sobre o trabalho inclui o mapa dos requisitos da sprint.

## Dependências no Google Colab

A primeira célula respeita as restrições de NumPy e pandas das bibliotecas do ambiente hospedado e fixa Scikit-Learn 1.7.2. As versões utilizadas são registradas nos metadados. Fora do Colab, o notebook preserva as versões locais isoladas.

Se uma execução anterior instalou pandas ou NumPy incompatíveis, use **Ambiente de execução → Desconectar e excluir ambiente de execução**, reconecte e execute a versão atualizada do notebook. Reiniciar apenas as células não restaura os pacotes originais do Colab. A cópia pública atual já contém essa correção. Alterações futuras no arquivo local não são sincronizadas automaticamente com o Drive.

## Registro da revisão

Veja [a revisão de documentação e testes de 16/12/2026](entrega/revisao_documentacao_e_testes.md) para o escopo e as evidências verificadas naquela revisão.

Nesta revisão, os 24 testes passaram tanto no Docker quanto no ambiente local restaurado após a mudança de pasta. O React compilou, a inicialização sem Docker foi conferida e os fluxos de interface foram verificados em computador e celular. O relatório na aplicação corresponde aos artefatos atuais.
