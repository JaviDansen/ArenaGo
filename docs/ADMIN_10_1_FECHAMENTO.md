# ADMIN-10.1 — Fechamento tecnico e funcional

## 1. Identificacao

- Data: 02/12/2026.
- Branch: feature/admin-analytics.
- HEAD base: 6ef39da18336f0b1669c62f3c5922a0ecd5ca01b.
- Implementacao: Sol.
- Revisao independente: Luna.
- Homologacao: responsavel pelo produto.
- Parecer final da revisao estatica: A.

Documentos complementares:

- ADMIN_10_1_IMPLEMENTACAO.md.
- ADMIN_10_1_VALIDACAO.md.

## 2. Escopo entregue

- Registro da faixa etaria no snapshot de participacao.
- Calculo da idade civil no fuso do evento.
- Perfil agregado por faixa etaria, genero e jogos.
- Deduplicacao pela primeira entrada efetiva.
- Denominadores independentes por dimensao.
- Previa de ate tres comentarios atuais no historico.
- Exibicao de nota e data do primeiro envio.
- Preservacao dos indicadores administrativos existentes.
- Preservacao da autorizacao administrativa e TOTP.

Nao foram introduzidas migrations ou backfill.

## 3. Ajustes de homologacao visual

Foram removidos do resumo administrativo:

- Botao Atualizar resumo.
- Indicador ADMIN com escudo no cabecalho.

A logo ArenaGO, a navegacao, a atualizacao por gesto,
a recuperacao de erros e o comportamento compartilhado
do cabecalho foram preservados.

O hook do resumo atualiza na montagem e no foco.
Nao possui polling ou listener de foreground.
Seu comportamento existente foi preservado.

A engrenagem do Expo nao integra o aplicativo
e permaneceu fora do escopo.

Revalidacao frontend apos os ajustes visuais:

- Testes: 1005.
- Aprovados: 1005.
- Falhas: 0.
- Exit code: 0.

## 4. Revisao da politica de divulgacao

A homologacao inicial identificou que os limites
herdados da ADMIN-09 restringiam excessivamente
a utilidade do perfil agregado administrativo.

A politica foi revisada por decisao do responsavel
pelo produto.

Foram removidos:

- Populacao minima de 20 pessoas.
- Minimo de 10 pessoas por celula positiva.
- Minimo de 10 pessoas no complemento.
- Supressao integral decorrente desses limites.

Uma pessoa valida permite divulgacao da dimensao,
inclusive categorias unitarias, zeros e percentuais
de 100%, observadas as validacoes de integridade.

NO_HISTORY e INCOMPATIBLE_VERSION foram preservados.
INSUFFICIENT_SAMPLE permanece aceito por compatibilidade,
sem emissao motivada pelo tamanho da amostra
nas dimensoes alteradas.

Os dados continuam exclusivamente administrativos,
sem identificacao individual direta.

Nao houve alteracao nas consultas de ingresso,
snapshots historicos, indicadores A/B, ranking,
avaliacoes ou comentarios nesta revisao.

## 5. Revisao independente final

Luna Medium apresentou parecer A na revisao estatica
da nova politica.

Nao foram identificados defeitos concretos na
alteracao nem regressoes evidentes nas garantias
examinadas.

A aprovacao estatica foi complementada pelas
campanhas automatizadas posteriores.

## 6. Validacao automatizada definitiva

| Validacao | Resultado |
|---|---|
| Frontend direcionado | 131/131 |
| Frontend completo | Exit code 0 |
| Typecheck dos testes | Aprovado |
| Typecheck da aplicacao | Aprovado |
| Backend direcionado | 179/179 |
| Backend completo | 1364/1364 |
| PostgreSQL Admin Audience | 1/1 |
| PostgreSQL Participations Creation | 9/9, campanha anterior |
| Guarda SQL anterior e posterior | Aprovadas |
| Integridade Git | Aprovada |

Os testes com contagens confirmadas nao apresentaram
falhas, cancelamentos ou casos ignorados.

A integracao Participations Creation nao foi repetida
apos a revisao da politica, pois o fluxo de ingresso
e criacao de snapshots permaneceu inalterado.

A primeira tentativa da ultima integracao PostgreSQL
foi interrompida por falha de autenticacao no preflight.
A segunda tentativa foi aprovada integralmente.

As integracoes foram executadas no PostgreSQL local
dedicado arenago_roles_test, porta 55432.

Nao foram utilizadas integracoes automatizadas
contra o Neon.

A guarda SQL posterior nao constitui prova isolada
da limpeza individual de todas as fixtures.

## 7. Homologacao funcional

Ambiente: Expo Go, backend real e Neon de testes.

| Cenario | Resultado informado pelo responsavel |
|---|---|
| H01 — BI do evento | 8/8 |
| H02 — Resumo do historico | 8/8 |
| H03 — Ingresso do participante | 7/7 |
| Total | 23/23 |

As verificacoes foram confirmadas pelo responsavel
durante a homologacao manual.

Nao foram identificados novos problemas no
escopo homologado.

## 8. Confirmacao de persistencia etaria

Banco Neon: arenago_develop_test.

A consulta inicial identificou 37 snapshots
sem faixa etaria.

Apos novos ingressos com duas contas de teste:

| Indicador | Antes | Depois |
|---|---:|---:|
| Total de snapshots | 37 | 39 |
| Com faixa etaria | 0 | 2 |
| Sem faixa etaria | 37 | 37 |

Ultima captura:

2026-12-02 04:32:04.722127+00

Correspondente a 01:32:04 no horario UTC-3.

O resultado agregado confirma dois novos snapshots
com faixa etaria preenchida e quantidade inalterada
de snapshots anteriores sem faixa etaria.

A consulta nao verificou individualmente o valor
etario de cada registro nem a imutabilidade
integral do conteudo dos snapshots antigos.

A correcao do calculo e a imutabilidade foram
avaliadas nas campanhas automatizadas pertinentes.

Nao houve backfill.

## 9. Integridade da evidencia de implementacao

Patch:

qa-evidence/ADMIN_10_1-changes.diff

SHA-256 definitivo:

043148AFF4F57CDB33662A6C1E864BCB7A3F19165B3B3858A032ABF62F7ABA6D

A revisao independente conferiu correspondencia
entre patch e working tree, aplicacao isolada,
blobs e reversao.

As campanhas posteriores preservaram o hash.

O presente documento foi criado posteriormente
e nao integra o patch revisado.

O relatorio historico de validacao foi preservado.

## 10. Limitacoes documentais

O TAP da ultima suite frontend completa nao foi
gerado. A aprovacao foi confirmada pelo exit code,
sem contagem final recuperada.

A campanha frontend anterior possui contagem
confirmada de 1005/1005.

A diferenca de um teste entre a primeira campanha
backend da Luna e a primeira campanha local
permanece sem identificacao documental.

Essas limitacoes nao constituem falhas conhecidas
da implementacao.

## 11. Privacidade e governanca

A nova politica aumenta a possibilidade de
identificacao indireta em eventos pequenos,
inclusive envolvendo menores.

Controle de acesso e TOTP nao tornam os dados
necessariamente anonimos.

Permanecem pendentes para utilizacao real:

- Finalidade e base legal.
- Transparencia e tratamento de dados de menores.
- Retencao, exclusao e direitos dos titulares.
- Governanca de comentarios e textos livres.
- Avaliacao dos riscos de identificacao indireta.

Nao se declara anonimato garantido, conformidade
juridica integral ou prontidao de producao.

## 12. Parecer de fechamento

ADMIN-10.1: APROVADA TECNICA E FUNCIONALMENTE
NO AMBIENTE DE TESTES.

Nao existem defeitos conhecidos pendentes
no escopo homologado.

O fechamento tecnico nao equivale a homologacao
de producao ou teste de carga.

Commit, merge e push dependem de autorizacao.

ADMIN-11 permanece fora do escopo desta entrega.

## 13. Evidencias TAP arquivadas

Os relatorios disponiveis foram copiados para
arquivo local permanente, fora do repositorio,
com verificacao SHA-256 das copias.

| Arquivo | Bytes | SHA-256 |
|---|---:|---|
| ADMIN_10_1-backend-final.tap | 289569 | 656F4AFD73DBA554A00D47A80DCCA234A38F8B5E65219F4A461AD925C0FB9F43 |
| ADMIN_10_1-audience-integration.tap | 380 | B534BC3ADD6A0A3C8328FD945D2AFF7156C7EE1441D07D4918251AE54F3ED119 |
| ADMIN_10_1-participations-integration.tap | 2165 | 6E7E4AF74831C4F3D736529C3316F744F0499FFFF00029E2CFC7192A7256547E |
| ADMIN_10_1-policy-frontend-focused.tap | 168728 | 37B2875574DAC3BF6F0F40BA932F3F1FEEB4246BA0129C8B08ADEF3173948F7B |
| ADMIN_10_1-policy-backend-focused.tap | 40462 | 46E8FA786369DCEDA8728391EAC9DDEB5ADF865F37DE4092041D89FA86F36E61 |
| ADMIN_10_1-policy-backend-full.tap | 289713 | 34008D065EA5916632D8151C23C5B73E2497023BE5DBEFD5189A7C30A4CAB098 |
| ADMIN_10_1-policy-audience-integration.tap | 379 | 0AA50FC85A2C4CEFBF6FED20989B7D3538FFAF18322B92EE97FA20DFC294FCBB |

Relatorios arquivados: 7 de 7.
