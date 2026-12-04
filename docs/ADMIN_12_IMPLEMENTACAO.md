# ADMIN-12 — Usuários e permissões

## Consolidação final — 04/12/2026

ADMIN-12 concluída no escopo aprovado pelo responsável, incluindo homologação Expo e refinamentos visuais finais. Esta seção consolida as evidências existentes e substitui as pendências de validação das versões anteriores descritas abaixo. Nenhum teste ou acesso a banco foi realizado nesta correção documental.

| Campanha | Resultado efetivo |
| --- | --- |
| Roles — admin-role-management | 63/63 aprovados, exit code 0 |
| Bootstrap — totp-activation | 32/32 aprovados, exit code 0 |
| Bootstrap — admin-two-factor-login | 16/16 aprovados, exit code 0 |
| Total físico das três suítes | 111/111, zero falhas, skips, cancelamentos ou TODOs |
| Neon — qualificação da migration 0010 | APROVADA, dez migrations, 27 tabelas, 1.339 registros preservados |
| Frontend final — adminUsersPermissions | 17/17 aprovados, exit code 0; zero falhas, skips, cancelamentos ou TODOs |
| Expo | Aceite manual confirmado pelo responsável, sem atribuição de cenários ou contagens adicionais |

Fontes físicas em `%LOCALAPPDATA%/ArenaGO/qa-evidence/ADMIN_12_PHYSICAL/runs`: Roles em `roles/20261204-142333-29582f6ddb234e0ba842c58307908e3f`; Bootstrap em `bootstrap/20261204-143048-8c39fa4fd9b5441d8fa7e40232ae3eec`. Os três arquivos `*-result.json` registram as contagens acima; os três `*-comparison.json` confirmam `passed=true`, `preexistingRecordsPreserved=true` e `noResidues=true`. A primeira atualização Roles teve postflight inconclusivo por `Delta constraints`; a evidência final registra `JA_APLICADA_RECONCILIADA_VALIDADA`. Bootstrap registra `JA_APLICADA_VALIDADA`.

Fonte Neon: `%LOCALAPPDATA%/ArenaGO/qa-evidence/ADMIN_12_NEON/20261204-144151-39b576b67d14495b8e1c5f860257dcb6/migration-status.json`, banco `arenago_develop_test`, branch `develop-app-test-20261113`. A qualificação da migration não é uma suíte adicional de testes. A regressão visual final foi executada pelo Codex nesta conversa após a borda externa de Administradores, com o comando `node --test tests/adminUsersPermissions.test.cjs` em `app`. O aceite Expo é informado pelo responsável.

Não somar os 17 testes finais aos 238/238 frontend da R3: trata-se de subconjunto revalidado. Reexecuções da mesma suíte contam uma vez. Os 42/42 da R5, informados pelo responsável, são uma correção dirigida das suítes afetadas pelo journal; não equivalem a uma nova execução completa de 1.491/1.491. Os 111 casos físicos são apresentados separadamente dos simulados.

Os dois typechecks e o build passaram na R4 complementar, conforme `ADMIN_12_VALIDATION/20261204-R4-complementar/results.json`. O ESLint global mantém exit code 1 pelos oito erros históricos discriminados na seção R4; não há aprovação global de lint. Mantêm-se os requisitos de watchdog independente de 30 minutos e reconciliação manual após interrupção, além dos limites documentados para confirmação TOTP com resposta perdida. O aceite Expo não certifica todas as configurações de acessibilidade.

Visual final: cards individuais preservados dentro da borda externa de Administradores, incluindo título e quantidade, com o mesmo estilo de Fatores importantes e padding de 12 dp. Os dois avisos foram unificados em Fatores importantes, com um ícone e os textos aprovados. A regressão final 17/17 encerra a pendência de revalidação descrita nas rodadas históricas seguintes. Código funcional, testes, dependências e migration 0010 permanecem inalterados nesta correção.

## Avisos compactos — refinamento visual final

Unificados os cards Segurança da conta e Equipe Staff em Fatores importantes, com um único ícone de escudo e os dois textos aprovados. Reduzidos padding, espaçamento e tipografia do aviso para aproveitar a largura e limitar sua altura, sem altura fixa ou corte de texto. A altura efetiva com diferentes larguras e fontes ampliadas requer conferência visual. A regressão existente da lista foi atualizada para exigir o novo título e ambos os itens. Nenhuma lógica funcional foi alterada. Testes não executados nesta rodada; os 17/17 anteriormente aprovados antecedem esta mudança. Revalidação recomendada: `node --test tests/adminUsersPermissions.test.cjs`, em `app`, com Luna Medium selecionada.

## Base e auditoria

Implementação em `feature/admin-analytics`, a partir de `e85bd310544143f457d1a16daad21c0266e21b38`, com working tree e índice inicialmente limpos. A auditoria consultou o Panorama, a Arquitetura (§§27–28), a série T6.1 (especialmente B2 e D), os serviços de autenticação, papéis e TOTP e os componentes da Home, do Catálogo e do BI. A tela segue a estrutura do mockup com os componentes do ArenaGO.

A T6.1-D já fornece `POST /api/v1/admin/roles/grant` e `POST /api/v1/admin/roles/revoke`, com `Idempotency-Key`, normalização de e-mail, autorização transacional, proteção contra duplicidade e do último Admin apto e auditoria na mesma transação. As mutações foram reutilizadas sem alterar DTO, lock, auditoria ou regra de negócio. A concessão exige uma conta existente, ativa e com e-mail verificado. Um TOTP ainda não configurado não impede a concessão, mas impede o uso da área Admin. Revogar retira apenas a concessão escolhida. A conta, a sessão e os demais papéis são preservados. O servidor consulta as permissões vigentes nas requisições seguintes.

## Backend

| Contrato novo | Entrada | Resposta |
| --- | --- | --- |
| `GET /api/v1/admin/roles/admins` | `cursor` opcional, UUID da última concessão da página anterior | `{ items, total, nextCursor }`. Até 20 concessões Admin globais vigentes por página, ordenadas pelo UUID da concessão. Inclui contas inativas ou sem verificação com os estados correspondentes. |
| `POST /api/v1/admin/roles/admins/lookup` | JSON estrito `{ email }`, normalizado pelo mesmo DTO de e-mail da concessão | `{ account }`. Conta exata ou `null`. A área não fornece consulta parcial nem lista geral de usuários. |

Os dois contratos exigem `SessionAuthGuard` e reutilizam a autorização da gestão de papéis: conta ativa com e-mail verificado, concessão Admin global vigente, sessão autenticada não revogada e 2FA verificado na sessão. A autorização usa os locks compartilhados existentes sobre conta, papel e sessão. O relógio da sessão é verificado novamente após a leitura. Os registros dos alvos são consultados sem locks de escrita. Listagem e contagem usam a mesma instrução SQL. A paginação é estável pelo UUID, mas cada página é uma leitura nova e pode observar alterações concorrentes.

Respostas de sucesso usam `Cache-Control: no-store`. A busca envia o e-mail no corpo, fora da URL. A projeção usa somente nome, e-mail e os booleanos de conta ativa, e-mail verificado e TOTP ativo. A lista acrescenta o identificador da concessão necessário à revogação e `isSelf`. A busca acrescenta `isAdmin`, sem retornar o UUID da conta. Nenhum contrato novo retorna credenciais, tokens, segredos ou outros papéis. A consulta por e-mail é informativa e a validação da concessão continua sendo feita na transação de escrita.

## Aplicativo

### Refinamento visual dos cards de usuários

O refinamento aprovado remove o card externo da lista e coloca a quantidade abaixo do título. Lista e resultado da busca usam cards individuais com fundo escuro e bordas discretas, sem avatar. Nome, indicação “Você” (pelo `isSelf` existente), e-mail e “Admin global” em roxo mantêm toda a identificação. Os status são linhas verticais com ícones de 16 dp, na ordem 2FA, situação da conta e verificação do e-mail, sem badges contornados. Gerenciar passa a ser uma linha de ação com chevron à direita e área de toque mínima de 44 dp. Textos podem quebrar linha e conservam a escala de fontes do sistema. Avisos, ações da busca, detalhes e condições de bloqueio permanecem intactos. Nenhuma alteração de estado, autorização, contratos ou backend. A regressão existente de listagem/paginação passa também a exigir nome, e-mail, situação da conta e identificação “Você” somente na própria concessão. Conferência estática: parsers JSX/JavaScript, UTF-8 e integridade do patch. Homologação visual no aparelho, incluindo nomes/e-mails longos e fontes ampliadas, permanece necessária.

O responsável escolheu preparar sem executar testes nesta rodada. Pendente somente a revalidação frontend diretamente afetada: em `app`, `node --test tests/adminUsersPermissions.test.cjs`. Os resultados anteriores não constituem validação desta versão visual.

A Home navega para a tela real Usuários e permissões. O cabeçalho, a saída de conta, a barra inferior, os cards e os estados reutilizam componentes administrativos. A tela oferece retorno à Home, busca explícita por e-mail, lista paginada com total, indicadores de conta, e-mail e 2FA, detalhes e avisos de segurança e da gestão de Staff por evento.

Concessão e revogação exigem confirmação explícita e de uso único. A tela relê a lista após as mutações e informa conflitos e falhas. O contexto de autenticação mantém em memória o comando que pode ser repetido, vinculado à conta, à sessão e ao cliente. Isso preserva corpo e chave na remontagem da tela após a renovação. O reenvio requer uma listagem autorizada e uma nova confirmação. Cada nova operação recebe outra chave.

A R1 verifica a sessão de origem antes de aceitar qualquer resposta. Uma negação definitiva na sessão atual limpa imediatamente lista, busca, seleção, diálogo e tentativa pendente, inclusive se o ticket da leitura tiver sido substituído. Respostas de outra sessão são descartadas. `ACCESS_TOKEN_EXPIRED` aciona a renovação existente, que também confirma a identidade em `/auth/me`. A renovação jamais reenvia uma mutação. Sessão encerrada e perda do papel bloqueiam a tela e reconciliam a identidade. Isso também se aplica quando a resposta da autorrevogação se perde e a releitura devolve `ADMIN_REQUIRED`.

## Limite de TOTP e operação

O fluxo B2 de emissão e cadastramento exige a proveniência do bootstrap do primeiro Admin. A tela avisa na busca e na confirmação que promover uma conta sem TOTP pode interromper os acessos autenticados existentes, inclusive Staff e Participante. A concessão preserva esses papéis. A presença do papel Admin faz a autenticação exigir segundo fator e impede que uma sessão comum sem 2FA continue operando. A ADMIN-12.B fornece o caminho de cadastramento ao titular promovido.

O mínimo operacional de dois administradores aptos antes de evento real continua distinto da proteção transacional do último apto. A etapa A e sua R1 dispensaram alterações de schema.

## ADMIN-12.B — Cadastramento TOTP de administradores promovidos

Implementação sobre o patch A/R1 `7CCAC4A679FBC03AFD2DAF24C4047F08B3EA6706768609D0934132B020760370`. O fluxo é concessão global → envio explícito do convite em Gerenciar → login do titular com senha → configuração e prova do fator → exibição única dos dez códigos → novo login por TOTP → `/auth/me` → área administrativa real.

| Contrato | Entrada e efeito |
| --- | --- |
| `POST /api/v1/admin/roles/totp-invitation` | Sessão Admin com 2FA e fator confirmado. JSON estrito `{ grantId, reissue }`. Retorna `202 { accepted: true, expiresAt }` quando o provedor aceita o envio ao e-mail verificado. Convite vigente exige reemissão explícita. A emissão é limitada a uma por minuto e cinco por hora por titular, inclusive se a entrega falhar. |
| `POST /api/v1/auth/login` | Mantém a resposta de Staff/Participante. O desafio Admin inclui `twoFactorFlow` com `bootstrap`, `enrollment` ou `verify`, além do campo anterior `isTotpConfigured`. O desafio continua limitado a cinco minutos e sem tokens de sessão. |
| `POST /api/v1/auth/2fa/enrollment/setup` | `{ tempToken, activationToken }`. Valida o desafio persistido e o convite, vincula a autorização ao primeiro desafio aceito e retorna `{ secret, qrRows }`. Repetições com o mesmo par reutilizam o segredo cifrado pendente. |
| `POST /api/v1/auth/2fa/enrollment/confirm` | Mesmo par acrescido de `code`. Confirmação bem-sucedida retorna somente `{ activated: true, recoveryCodes }` após o commit. |
| `POST /api/v1/auth/2fa/verify` e `GET /api/v1/auth/me` | O novo login usa a sessão de 2FA já existente. Para abrir a cifra, a T6.1-C valida a autorização consumida e a auditoria correspondentes à origem do fator. A procedência histórica do bootstrap conserva suas verificações. |

A migration `0010_admin_totp_enrollment.sql` acrescenta `purpose` a `totp_activation_tokens`, com default `bootstrap` para os registros históricos, mais as referências opcionais `admin_grant_id` e `challenge_jti`. As duas FKs referenciam a concessão e o desafio. O CHECK separa as finalidades e exige desafio para uma autorização de onboarding consumida. O índice único parcial limita a uma autorização pendente de onboarding por titular. A aplicação exige a 0010 antes de disponibilizar a API atualizada. O histórico 0001–0009, as credenciais e as autorizações anteriores são preservados.

A emissão usa o mutex transacional da T6.1-D, os locks compartilhados de conta, concessão e sessão do ator, e então os locks exclusivos da conta e concessão do titular. A configuração e a confirmação adquirem conta → concessão → desafio → credencial → autorização. O lock da conta serializa operações mesmo antes da criação da credencial. A revogação usa esse mesmo lock da conta do alvo e a concessão exata. A autorização associada a uma concessão revogada deixa de ser utilizável imediatamente. Uma nova concessão tem outro UUID. Se a confirmação comitar primeiro, uma revogação posterior conserva o fator já confirmado. No login TOTP, o histórico ainda aponta para a concessão e o desafio originais.

O convite de 30 minutos é entregue em texto pelo transporte Resend existente, sem token em URL. O banco recebe o SHA-256 da autorização. A reemissão invalida a pendência anterior e descarta exclusivamente a credencial pendente. O commit da emissão precede a entrega. Aceite pelo provedor indica aceitação do pedido de envio. Falha ou resposta inconclusiva devolve 503 e a autorização continua sujeita à expiração ou reemissão. A tela apresenta a opção de reenvio após emissão aceita ou resposta que indique pendência. A limitação de destinatário da configuração de teste do Resend é preservada.

O relógio PostgreSQL é conferido depois das esperas e antes da conclusão. A confirmação persiste atomicamente credencial verificada, contador aceito, consumo do convite e do desafio, dez hashes de recuperação e auditoria. Cada titular tem limites persistidos de cinco setups e cinco códigos rejeitados em 15 minutos. A tentativa inválida é auditada e comitada antes do 400. A proteção contra substituição inclui credencial confirmada, códigos existentes e histórico de ativação. Auditoria registra ação e identificadores internos. O QR é codificado localmente no backend com `qrcode-generator` e renderizado no Expo a partir da matriz, sem serviço externo de imagem. A interface mantém autorização, QR, chave e códigos em memória e limpa a configuração ao sair do fluxo. O código de recuperação também pode ser usado na verificação de um login posterior.

Se o desafio aceito expirar ou for substituído depois do setup, o titular precisa de um convite novo e de um novo login. Se a confirmação for comitada e a resposta se perder, o titular pode entrar com o autenticador já configurado. Os códigos da primeira resposta permanecem indisponíveis para nova exibição. O reset e a recuperação administrativa de fatores exigem política própria.

### Evidências e revalidação da 12.B

- A jornada PostgreSQL em `admin-role-management.integration.test.ts` inclui conta Staff/Participante antes da promoção, convite com entrega simulada, configuração repetível, dupla confirmação, recuperação de uso único, novo login TOTP com `/auth/me` e listagem Admin. Cobre também reemissão concorrente, falha de entrega, desafio substituído, uso entre titulares, revogação/reconcessão e expiração ou revogação observadas durante espera física.
- As suítes T6.1-B2 e C exercitam a compatibilidade histórica. A B2 agora verifica os estados explícitos de bootstrap e verificação. `totp-enrollment-service.test.ts` verifica rollback simulado após consumo do desafio. `totp-enrollment-http.test.ts` verifica autenticação e DTO, projeções sem cache, geração de QR e entrega simulada.
- `auth.test.cjs` cobre a jornada temporária, a exibição única e a perda de resposta. `adminUsersPermissions.test.cjs` cobre envio e reenvio com confirmação explícita e aviso de falha.
- Com Luna Medium selecionada, validar os dois typechecks, as suítes unitárias T6.1-B2/C/D e ADMIN-12.B, e em `app` rodar `node --test tests/auth.test.cjs tests/authNavigation.test.cjs tests/adminUsersPermissions.test.cjs tests/roleRoutingIntegration.test.cjs`. O backend usa ambientes sintéticos e dependências do lockfile. A integração física exige autorização específica, schema com a 0010, guarda T6.1-D em `arenago_roles_test` e guarda T6.1-B1 para as suítes B2/C em `arenago_bootstrap_test`. Confirmar no Expo a leitura do QR em outro aparelho, a chave manual e a entrada com um código de recuperação. Um convite real depende da configuração Resend e de autorização operacional própria.

## Arquivos

### R5 — Compatibilidade das guardas com o checkout 0010

Entrada: patch `2E57A5DF984720A57A2B09009F1285FDA139B3E7B6A237E44BFAA994013C79F3`. Evidências manuais consultadas em `%TEMP%/ArenaGO/qa-evidence/ADMIN_12_UNIT_20261204-124733`: 1491 testes, 1464 aprovados e 27 falhas. Não houve repetição nesta rodada. As 25 falhas em admin-event-operations-db-guard e uma em cada fixture Staff decorriam de uma rejeição antecipada do checkout: listas locais fixas de nove tags eram comparadas ao journal que agora contém dez. Por isso, diversas assertions de encerramento nem alcançavam o pool simulado.

As três implementações agora distinguem o checkout completo do perfil físico da campanha. Validam as dez tags locais, índices, timestamps inteiros e crescentes, arquivos/hashes e o sufixo exato `0010_admin_totp_enrollment`, timestamp `1796385600000`, SHA-256 `3F542CDD876994D500B8F8D99FDBF1F915286D855FF9311C66E47C12F1B1242F`. Retornam exclusivamente o prefixo 0001–0009 para os consumidores históricos. A comparação SQL continua exigindo exatamente nove entradas com todos os timestamps e hashes correspondentes: oito, dez, duplicações e divergências permanecem bloqueados. Nenhum destino, role, opt-in ou controle estrutural foi alterado. Um banco já atualizado com a 0010 exige campanha/perfil específico; este ajuste não o admite silenciosamente nesses utilitários nem aplica migrations.

Atualizada a fixture simulada ADMIN-07 para representar esse prefixo e preparada uma recusa explícita do sufixo físico 0010. As duas regressões Staff mantêm a expectativa de nove migrations e agora também recusam a décima. Corrigida a restauração da nona entrada após a prova de migration ausente (antes restauravam incorretamente a oitava), permitindo que as assertions posteriores realmente alcancem os controles estruturais.

A auditoria de scripts e guardas encontrou outra incompatibilidade latente na integração do BI Geral: lia as dez migrations locais e em seguida exigia nove. Ela reutiliza agora a validação do checkout já existente na guarda de operações, retornando o mesmo prefixo histórico de nove. Sua guarda física de identidade e hashes permanece inalterada. Os testes unitários de hash/identidade do BI Geral continuam pertinentes. As guardas T6.1 de gestão de papéis/ADMIN-12 recebem o histórico completo do checkout e não foram reduzidas a nove; o onboarding necessita da 0010. Outras suítes que usam o histórico completo continuam exigindo atualização prévia autorizada dos respectivos destinos. Não se conclui que todos os bancos existentes devam receber a 0010. A referência de nove migrations no README é histórica e não foi alterada nesta correção delimitada.

Arquivos desta rodada: os dois scripts `prepare-staff-homologation.cjs` e `prepare-staff-a4-homologation.cjs`; `admin-event-operations-db-guard.ts`; `admin-general-bi.integration.test.ts`; os três unitários apontados na campanha; este relatório e o patch. Revalidação recomendada: três unitários afetados, unitário admin-general-bi, typecheck dos testes e lint direcionado; posteriormente suíte unitária completa em ambiente sintético funcional. Integrações físicas e utilitários de provisionamento não devem ser executados sem autorização própria e preflight de seus destinos.

Conferências desta rodada: parsers TypeScript/JavaScript, UTF-8, inventário, correspondência dos blobs, whitespace e aplicação/reversão em modo check. Sem testes, acesso a bancos, instalações ou operações Git mutantes. Código funcional, frontend, dependências e migration 0010 preservados.

### R4.1 — Aquisição e fechamento no teardown

Entrada: patch `E4983F982C78CAC3C88490CF7F235ED1872AAC6A751A83E8AF9B2BBC273C8B26`. Alterados somente a suíte `admin-role-management.integration.test.ts`, este relatório e o patch cumulativo. A aquisição em `cleanupOwnedFixtures` ocorre dentro do try: falha de `pool.connect()` passa pelo mesmo catch da limpeza, aciona `blockCleanup`, registra os resíduos sintéticos e propaga a causa original. O bloqueio impede novas provas e limpezas. Rollback e release só são tentados quando a conexão foi efetivamente adquirida; rollback também depende de transação iniciada. O fechamento do pool mantém sua mensagem e preserva a exceção original em `cause`. Limites, drenagem e demais proteções da R4 permanecem vigentes.

O watchdog externo é requisito obrigatório da futura campanha física: supervisor independente do processo testado; teto absoluto de 30 minutos; encerramento exclusivamente do processo dedicado e dos subprocessos comprovadamente pertencentes à campanha; preservação de stdout, stderr e identificação da execução. Expiração significa campanha bloqueada, sem limpeza, repetição ou recuperação automática. É obrigatória a reconciliação manual dos registros, objetos e operações remanescentes antes de nova campanha. O temporizador interno não substitui esse supervisor independente. O watchdog externo não foi implementado nesta rodada.

Código de produção, frontend, unitários, dependências e migration 0010 preservados. SHA-256 da migration: `3F542CDD876994D500B8F8D99FDBF1F915286D855FF9311C66E47C12F1B1242F`. Conferências desta rodada exclusivamente estáticas: sintaxe TypeScript, UTF-8, inventário, correspondência dos blobs, whitespace e aplicação/reversão em modo check. Nenhum teste ou banco executado; a prova física do teardown continua condicionada à autorização específica e ao supervisor externo.

### R4 — Encerramento seguro e correções de lint

Entrada: patch R3 `1D037AABE8C2AEFB771C2AF2027095E7C80E4BCC9CED4A7FF68398BC7373C263`. Alterados somente `totp-enrollment.controller.ts`, `admin-role-management.integration.test.ts`, este relatório e o patch. Esta seção substitui a política de término de backends descrita historicamente na R3.

**Drenagem e encerramento.** Removida integralmente a chamada automática de término de backends. HTTP conserva resposta de 35s/deadline de 40s; SQL conserva lock_timeout=20s, statement_timeout=25s e idle_in_transaction_session_timeout=30s; barreiras observadas por pg_blocking_pids conservam 8s. A conexão de controle tem conexão de 5s e instrução/lock de 2s. O prazo de drenagem de 35s exige simultaneamente zero handlers ativos e zero operações/transações SQL em curso, observadas somente na mesma role e nos nomes únicos desta execução. A consulta final pode consumir seu próprio limite SQL. Timeout de transporte não comprova encerramento SQL.

Falha de drenagem, consulta de controle, rollback ou limpeza registra um bloqueio irreversível para a execução. beforeEach impede novas provas; toda entrada da limpeza de registros verifica a drenagem, inclusive a chamada direta histórica. A retirada dos objetos da prova de rollback também exige drenagem prévia: trigger e função próprios são removidos sequencialmente, somente após a confirmação. Falha bloqueia qualquer nova limpeza. UUIDs de fixtures e nomes de objetos são registrados no stderr para reconciliação, sem segredos. Os conjuntos só são esvaziados depois do commit da limpeza. Falhas da prova e do rollback são preservadas em AggregateError, sem throw dentro de finally. Falha de rollback descarta a conexão própria.

Um temporizador local de 15s é armado ao bloquear a execução e ao iniciar o fechamento da aplicação/pools. Se o fechamento não terminar, encerra exclusivamente o processo dedicado de testes com exit 1; não envia comandos de término/cancelamento ao PostgreSQL. Em sucesso, fecha aplicação/pools, restaura PGOPTIONS/PGAPPNAME e cancela o temporizador. Fechar o processo pode desconectar seus sockets, mas não atesta o estado SQL posterior. Resíduos e evidências são preservados para inspeção manual. Para travamentos anteriores aos hooks ou do event loop, o runner físico deve impor também um watchdog externo ao processo dedicado (teto de 30 minutos), preservar stdout/stderr e classificar expiração como bloqueio, sem limpeza ou repetição automática. Não foi criada infraestrutura adicional nesta rodada.

**Lint e QR local.** A importação TypeScript via require foi substituída por namespace ES, normalizando o default para o CommonJS emitido pelo tsconfig atual e o carregador TypeScript dos testes. Inspecionadas a declaração oficial export = qrcode e a exportação module.exports da versão 2.0.4. Geração, contratos e dependência preservados. A barreira de enrollment acumula e propaga as causas originais após rollback, liberação/descartes e conclusão das requisições, eliminando o throw em finally sem supressões ESLint.

**Débito preexistente.** Os seis arquivos abaixo possuem blobs idênticos à base `e85bd310544143f457d1a16daad21c0266e21b38`. Os oito diagnósticos são da execução R3; não houve nova execução de lint nesta rodada.

| Arquivo (backend/) | Linha | Regra |
| --- | --- | --- |
| src/events/admin-configuration.dto.ts | 95 | @typescript-eslint/no-unused-vars (templateId) |
| src/events/admin-experience-templates.dto.ts | 9 | no-control-regex |
| src/events/admin-experience-templates.dto.ts | 32 | no-control-regex |
| src/events/admin-general-bi.export.ts | 72 | no-control-regex |
| test/integration/admin-experience-templates.integration.test.ts | 52 | preserve-caught-error |
| test/integration/fixture-lock-transaction.ts | 38 | no-unsafe-finally |
| test/integration/fixture-lock-transaction.ts | 39 | no-unsafe-finally |
| test/integration/participations-creation.integration.test.ts | 150 | preserve-caught-error |

**Evidências e limites.** Preservado o diretório `%TEMP%/ArenaGO/qa-evidence/ADMIN_12_VALIDATION/20261204-121210`. R3 aprovou frontend dirigido 238/238 (zero falhas, skips, cancelamentos e TODOs), ambos os typechecks e build. Backend unitário não iniciou por uv_os_get_passwd/ENOMEM no tsx; lint retornou dez erros, dois tratados aqui. Não houve investigação ou contorno ambiental. Todos os arquivos app/ do inventário R3 permanecem byte a byte idênticos; todos os demais arquivos backend também, exceto os dois explicitamente alterados. Manifestos, lockfiles e migrations preservados. O frontend aprovado é reaproveitável; typechecks/build e os dois arquivos de lint precisam de revalidação após a R4. Unitários continuam pendentes de execução em ambiente funcional. Não somar testes repetidos.

Migration 0010 preservada: SHA-256 `3F542CDD876994D500B8F8D99FDBF1F915286D855FF9311C66E47C12F1B1242F`. Conferências desta rodada: inspeção estática, parser TypeScript, UTF-8 estrito, correspondência dos blobs, whitespace e aplicação/reversão em modo check. Nenhum teste, lint, typecheck, build ou banco executado. A efetividade física do teardown e do watchdog exige campanha autorizada em processo dedicado.

### R3 — Encerramento das provas e seleção de concessão

A rodada parte do patch `89256144E247AD40041549F80E3BE6FCA2D1A83383235FCE25B6E587771115FA`. A migration 0010 conserva o SHA-256 `3F542CDD876994D500B8F8D99FDBF1F915286D855FF9311C66E47C12F1B1242F`.

A suíte de gestão de papéis usa um wrapper único para os GETs e POSTs Supertest, com 35 segundos para resposta e deadline de 40 segundos, que aborta o transporte ao expirar. No processo da suíte, `PGOPTIONS` fixa os limites do servidor em 20 segundos de espera por lock, 25 segundos por instrução SQL e 30 segundos para transação ociosa. Eles alcançam as conexões das fixtures e os pools reais do Nest. A observação de cada barreira continua limitada a oito segundos, incluindo as provas de expiração e revogação do enrollment. A prova ordenada histórica tem duas observações sucessivas, ainda dentro da espera por lock configurada. Os valores anteriores de `PGOPTIONS` e `PGAPPNAME` são restaurados ao encerrar.

Os handlers são acompanhados até a finalização do Observable Nest. Antes da limpeza de fixtures, a suíte aguarda simultaneamente a conclusão dos handlers e a ausência de instruções ou transações em curso. Uma conexão de controle separada tem limites SQL de dois segundos e conexão de cinco segundos. Se a drenagem exceder 35 segundos, solicita término somente dos backends da mesma role identificados pelos nomes únicos desta execução, confirma o encerramento por até mais cinco segundos e reprova a campanha com os PIDs afetados. Caso a confirmação falhe ou ainda existam handlers, a limpeza de fixtures fica bloqueada. Uma falha de HTTP isolada, portanto, exige também a conclusão ou o encerramento SQL antes do teardown.

Os locks de barreira são liberados em finally. Falha de rollback descarta a conexão em vez de devolvê-la ao pool. As promises concorrentes HTTP têm limites de transporte, e a espera de conclusões preserva a observação das duas operações por `pg_blocking_pids`. A conexão de controle é encerrada junto aos pools das fixtures e do Nest. Em falha de drenagem, as conexões HTTP abertas são fechadas antes do encerramento da aplicação. Nenhum limite de produção foi alterado.

A seleção Gerenciar passou a guardar o UUID da concessão. Cada releitura renderiza seus detalhes a partir do novo objeto retornado, preservando o estado de convite enviado e a ação de reenvio. A seleção é encerrada quando uma leitura concluída deixa de conter a concessão. Limpeza por perda de autorização ou troca de sessão segue vigente. A regressão devolve objetos novos e nomes diferentes em cada GET, exige Gerenciar aberto após envio inconclusivo e reenvio aceito, verifica nova confirmação e fecha os detalhes quando a concessão desaparece.

A prova de cooldown usa auditoria sintética com dez segundos de idade e uma margem de cinquenta segundos para exigir bloqueio. Para comprovar a liberação, posiciona exclusivamente suas próprias auditorias a dois minutos. Isso remove a dependência da margem anterior de um segundo sem alterar o minuto de cooldown da produção.

Arquivos alterados nesta rodada são `admin-role-management.integration.test.ts`, `AdminUsersPermissionsScreen.js`, `adminUsersPermissions.test.cjs`, este relatório e o patch. Sintaxe e integridade são conferidas estaticamente. A execução das regressões e a confirmação dos limites em PostgreSQL continuam pendentes da campanha autorizada. Aplicam-se os comandos consolidados registrados na R2.

### R2 — Correções da revisão consolidada

Base da rodada no patch `4C8A384B184239BF23973C4FF305DBE6D4253FD97323DBD02887A930A8A692B5`. A migration 0010 conserva SHA-256 `3F542CDD876994D500B8F8D99FDBF1F915286D855FF9311C66E47C12F1B1242F`.

- P2.1. O vínculo de permissões registra comando, corpo congelado, chave e estado `sending` antes do POST. A conclusão usa o protocolo `canSettle` já existente para conferir conta, sessão, geração e cliente, além da identidade do registro. Ela atualiza o vínculo mesmo após a desmontagem. O componente remontado assina o registro e relê a lista autorizada. Estados `succeeded`, `refused` e `unknown` distinguem conclusão, recusa e incerteza. Uma operação em trânsito bloqueia outra escrita. A repetição de concessão/revogação usa o comando original e exige nova confirmação após a leitura. O contrato de convite continua sem chave idempotente ou repetição automática.
- P2.2. As duas provas concorrentes usam a barreira física existente, com `pg_blocking_pids` exigindo duas requisições em espera. A dupla confirmação bloqueia a linha do titular. As reemissões bloqueiam o mutex da gestão de papéis. A execução prepara um resultado único e verifica as invariantes persistidas depois da liberação.
- P2.2. As provas dos limites fazem emissões, setups e rejeições reais pelos endpoints. Conferem a quinta operação permitida e a seguinte bloqueada, a persistência após nova instância do serviço e a impossibilidade de contornar o limite mediante convite novo. O cooldown de emissão é conferido imediatamente após a emissão e com auditoria própria posicionada em 59 segundos e 61 segundos. As janelas de hora e 15 minutos são encerradas por ajuste exclusivo dos instantes das auditorias sintéticas da própria fixture. O relógio da aplicação e as regras de produção são preservados.
- P2.2. A prova de rollback cria uma função e um trigger exclusivos da execução no banco dedicado. O trigger falha no INSERT da auditoria de confirmação, depois das atualizações de credencial, autorização, desafio, contador e recuperação. Uma consulta JSONB compara integralmente todos esses registros e a auditoria antes e depois do erro. O teardown remove o trigger e a função próprios em finally. Uma nova tentativa confirma o fator após a retirada da falha.
- P2.2. A jornada de preservação confirma o fator, revoga e concede novamente o papel, entra com o TOTP pessoal existente e exige sucesso em `/auth/me` e na listagem administrativa. O contador e os códigos de recuperação continuam protegidos contra replay. O convite consumido permanece incapaz de iniciar outro setup.
- P3.1. O desafio anterior à reconcessão é inspecionado antes da tentativa e deve estar vigente, sem consumo e sem invalidação, com criação anterior à nova concessão. Ele é apresentado junto ao convite novo. O controle positivo usa esse mesmo convite com um desafio novo e conclui a confirmação.

Regressões frontend adicionais cobrem renovação externa durante POST, navegação, remontagem antes da resposta, sucesso e incerteza recebidos após desmontagem, corpo/chave preservados na repetição e troca de conta com uma operação da nova sessão. O renderizador React e o contexto de autenticação reais do harness continuam em uso. A limpeza da suíte T6.1-C passa a remover autorizações próprias antes dos desafios. Na gestão de papéis, essa ordem já era autorizações → concessões → desafios.

Arquivos alterados na R2 incluem `AdminUsersPermissionsScreen.js`, `adminPermissionsService.js`, `adminUsersPermissions.test.cjs`, `admin-role-management.integration.test.ts`, `admin-two-factor-login.integration.test.ts`, este relatório e o patch cumulativo.

Inspeção estática e parsers são as verificações desta rodada. As provas preparadas precisam da campanha autorizada em `arenago_roles_test` e, para a compatibilidade T6.1-C, `arenago_bootstrap_test`, com suas guardas originais e a 0010 previamente aplicada pelo responsável. Os testes físicos de falha usam somente objetos e UUIDs sintéticos da própria campanha. Uma interrupção abrupta pode exigir inspeção dos objetos de teste remanescentes antes de outra campanha.

Para validação consolidada com Luna Medium, executar em `app` `node --test tests/adminUsersPermissions.test.cjs tests/auth.test.cjs tests/adminNavigation.test.cjs tests/adminRealEvents.test.cjs`. Em `backend`, executar os dois typechecks e os unitários `admin-role-management.test.ts`, `admin-role-management-http.test.ts`, `admin-role-management-service.test.ts`, `totp-enrollment-http.test.ts` e `totp-enrollment-service.test.ts` sob ambiente sintético. A integração dirigida de gestão de papéis e a suíte T6.1-C exigem autorizações físicas separadas. Nenhuma dessas campanhas foi executada nesta rodada.

- Backend: `admin-role-management.controller.ts`, `admin-role-management.dto.ts` e `admin-role-management.service.ts`.
- App: `AdminHomeScreen.js`, `AdminDemoNavigator.js`, `AdminUsersPermissionsScreen.js`, `adminPermissionsService.js` e `AuthContext.js`.
- Regressões: `adminNavigation.test.cjs`, `adminRealEvents.test.cjs`, `adminUsersPermissions.test.cjs`, `admin-role-management-http.test.ts`, `admin-role-management-service.test.ts` e `admin-role-management.integration.test.ts`.
- ADMIN-12.B: `totp-enrollment.controller.ts`, `totp-enrollment.service.ts`, `totp-activation.service.ts`, `auth.module.ts`, `auth.service.ts`, `auth.types.ts`, `admin-role-management.problem.ts`, `email-verification-mailer.ts`, `access.schema.ts`, migration 0010 e metadados, manifestos npm do backend, `LoginScreen.js`, `AdminTotpEnrollment.js`, `authService.js` e as regressões descritas acima.

## Evidências e validação recomendada

Inspeção de fluxo, contratos, sessão, projeções e comandos de validação. Preparadas regressões de endpoint e serviço para autenticação, papel, 2FA, paginação, busca exata e o contrato mínimo. A integração preparada usa as fixtures e a guarda existentes de `arenago_roles_test` e cobre leitura com papéis acumulados, atualização após concessão/revogação e preservação do papel de participante. A suíte histórica já cobre concorrência, replay, duplicidade, proteção do último Admin e auditoria.

A regressão da tela usa o renderizador React existente em `qa/regression` para exercitar a remontagem e o vínculo real do contexto de autenticação, com transporte simulado. A R1 cobre o 403 após edição do e-mail, renovação e sessão encerrada, autorrevogação com resposta perdida e sucesso ou negação de uma leitura antiga depois de a lista do novo Admin estar carregada. UUIDs determinísticos distintos provam que o retry preserva corpo e chave e que uma nova operação recebe outra chave. A regressão de concessão também verifica o aviso sobre Staff e Participante.

Com Luna Medium selecionada, recomenda-se a seguinte validação direcionada em ambiente de testes isolado:

- Em `app`: `node --test tests/adminUsersPermissions.test.cjs tests/adminNavigation.test.cjs tests/adminRealEvents.test.cjs`.
- Em `backend`: `npm.cmd run typecheck:test`, `node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json` e `node --import tsx --test test/unit/admin-role-management.test.ts test/unit/admin-role-management-http.test.ts test/unit/admin-role-management-service.test.ts`, com ambiente sintético e TTL Admin configurado conforme T6.1-D.
- Em campanha física autorizada separadamente: `test/integration/admin-role-management.integration.test.ts`, conforme guardas e procedimento da T6.1-D. A homologação visual no Expo também permanece pendente.

Nenhum teste, build, acesso ao banco ou migration foi executado nesta etapa.
