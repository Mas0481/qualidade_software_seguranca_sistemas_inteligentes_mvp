# Revisão de documentação e verificação — 16/12/2026

A revisão acompanha o layout atual do Aluno em Foco e o novo notebook público. O modelo servido continua na versão 3.0.0; não houve novo treinamento nem troca dos artefatos.

## Documentação revisada

- README: execução, dependências do Colab, mapa da navegação, histórico e exportação.
- Instruções de uso e Como funciona: fluxo atual, CSV, cópias do notebook e limites da conferência no Colab.
- Como executar: passos para executar o notebook e recuperar uma sessão com bibliotecas incompatíveis.
- Requisitos do trabalho: situação da instalação no Colab e pendências reais de entrega.
- Notebook local: seção documental sobre a aplicação, navegação e reprodução. Código de treinamento e saídas preservados.

## Verificações realizadas

| Verificação | Resultado |
| --- | --- |
| Construção Docker, incluindo React e PyTest | Aprovada; 24 testes passaram |
| Saúde do container e GET /api/health | Saudável; status ok |
| Relatório GET /api/tests | 24 aprovados; corresponde aos artefatos atuais |
| Avaliação e acompanhamento no navegador | Criação, classificação, edição e consulta aprovadas |
| Histórico | Busca, situação, ordenação, limpeza de filtros e CSV aprovados |
| Exportação CSV | Respeita os filtros; não exporta anotações; tratamento de célula iniciada por fórmula conferido |
| Navegação e requisitos | Seis requisitos exibidos; guias atualizados acessíveis |
| Telas menores | Fluxo principal em 390 e 320 px; largura dos blocos e botões em 1920 e 390 px sem sobreposição |
| Guias atualizados | Conferidos em 1440 e 390 px, sem transbordamento horizontal da página |
| JavaScript no navegador | Nenhum erro nas verificações realizadas |
| Swagger, modelo, saúde, relatório e download | Respostas HTTP bem-sucedidas |
| Download do notebook | Contém a seção documental atualizada |
| Notebook local | JSON válido; 11 células de código com sintaxe válida; nenhum erro salvo nas saídas |
| Compilação local React | Aprovada; mesmas versões de React/ReactDOM e CSS próprio |
| PyTest local, sem Docker | 24 testes passaram; relatório regenerado e correspondente aos artefatos |
| Dependências locais | 31 pacotes conferidos; todos compatíveis |
| Inicialização sem Docker | Servidor temporário na porta 8004: saúde, frontend e relatório responderam corretamente; encerrado após a verificação |

Os testes de navegador criaram registros fictícios temporários e removeram apenas esses registros ao terminar. O histórico existente não foi apagado. Os testes PyTest e o navegador verificam aspectos diferentes: a quantidade de 24 refere-se à suíte PyTest, não inclui as verificações de interface.

## Ambiente local e avisos

A mudança da pasta do projeto deixou referências antigas e arquivos de dependências incompletos no ambiente virtual. O ambiente .venv foi recriado com o Python 3.12.16 disponível na pasta atual e todas as dependências foram reinstaladas sem reutilizar o cache movido. O código, o modelo e os bancos não foram substituídos. As 24 verificações passaram depois da restauração, tanto localmente quanto no Docker.

O PyTest emitiu um aviso de descontinuação do alias BlockingPortal usado internamente por Starlette/AnyIO. Não houve falhas nem testes ignorados. O aviso não altera o resultado da suíte; uma atualização futura das dependências deve ser validada antes de substituir as versões.

## Colab e alcance da verificação

[Notebook final no Colab](https://colab.research.google.com/drive/1H88naAi1p4cUqZg2FG2u36aMFuWmF_Y_).

O acesso sem login e a saída salva da instalação foram conferidos em uma cópia anterior: Scikit-Learn 1.7.2, pandas 2.2.3, NumPy 2.4.6, SciPy 1.16.3, Joblib 1.6.0 e Matplotlib 3.10.0, sem a mensagem anterior de conflito. Essa inspeção não comprova execução integral das demais células hospedadas. A execução integral local das 11 células e a simulação local das restrições do Colab já haviam sido validadas; nesta revisão documental não foi repetido o treinamento completo.

O notebook local e a cópia no Drive são mantidos separadamente. O modelo da aplicação muda ao instalar um pacote de artefatos validado e reconstruir a imagem.

## Escopo de uso

O projeto permanece voltado à pesquisa e aprendizagem. A conversão proporcional de notas facilita a leitura, mas não valida o uso em instituições brasileiras. Os resultados e limites metodológicos continuam os mesmos.
