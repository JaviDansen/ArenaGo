# PARTICIPANTE-03.R3 — preparação da campanha PostgreSQL dirigida

Atualização de encerramento em 06/12/2026: o operador confirma ambas as campanhas físicas (auth e history) aprovadas, exit 0 e postflight aprovado; migration 0011 aplicada nos dois bancos locais dedicados com preservação dos registros. O typecheck das novas integrações foi executado pelo Codex com exit 0. Não houve execução física nesta consolidação; logs físicos e snapshots não foram disponibilizados em caminho verificável. Ver proveniência e limitações no [relatório final](PARTICIPANTE_03_IMPLEMENTACAO.md).

As seções seguintes preservam a preparação histórica e seus comandos; estados de autorização/execução pendentes descrevem aquela rodada, sendo superados pelo aceite declarado acima. Cada nova campanha continua exigindo autorização específica. Sol High é recomendado para investigação de eventual corrida, deadlock, autorização ou inconsistência transacional.

A versão funcional anteriormente aprovada de `qa-evidence/PARTICIPANTE_03-changes.diff` tem SHA-256 `DEDD263C238DAADC5714A6D0067458545AD21E0F093D7B2393C9A838F8A47F29`; a consolidação atual acrescenta documentação e preparação física sem editar código funcional. A preparação teve evidência separada, agora incorporada ao patch cumulativo único `qa-evidence/PARTICIPANTE_03-changes.diff` na consolidação final; o SHA aprovado identifica a versão histórica anterior.

## Bancos necessários e autorização pendente

| Etapa | Destino requerido | Guarda/fixture reutilizada | Restrição |
| --- | --- | --- | --- |
| `auth` | `127.0.0.1:55432/arenago_bootstrap_test` | `first-admin-bootstrap-db-guard.ts`, `fixture-lock-transaction.ts`, cenário temporal B2 já existente | Nenhuma linha de Admin global, inclusive revogado, pode existir; abortar em vez de apagar histórico. |
| `history` | `127.0.0.1:55432/arenago_events_test` | `test-db-guard.ts` via `event-closure-fixture.ts`, `evaluation-read-fixture.ts` | Preservar integralmente dados e Admins históricos. |

São requisitos locais identificados no código, **não bancos cuja existência, dedicação, disponibilidade ou topologia foi comprovada**. A separação evita ampliar allowlists ou adaptar fixtures a destinos diferentes. Não usar os scripts P02 diretamente: sua branch e seu escopo pertencem a outra campanha.

Antes de autorizar, o responsável deve identificar instância local dedicada e exclusiva durante toda a campanha, usuário de teste sem privilégios administrativos/membership, as três URLs idênticas, endereço e porta internos esperados, branch e HEAD esperados. A porta interna Docker pode ser 5432 mesmo com publicação local 55432: precisa de confirmação explícita, sem inferência. Bloquear qualquer túnel/publicação local que encaminhe para infraestrutura remota; URL loopback sozinha não comprova topologia. Sem os dois bancos adequados, interromper a respectiva etapa. Não criá-los, migrá-los ou apagar Admins nesta campanha.

## Cobertura preparada

| Arquivo/casos | Evidência esperada |
| --- | --- |
| `participante03-reset.integration.test.ts`: emissão | Conta ausente retorna neutro; hash persistido corresponde ao token; TTL SQL de 1800s; cooldown dentro/fora de 120s; emissão nova invalida anterior preservando linhas. |
| Janela móvel | Cinco emissões espaçadas via datas das fixtures; sexta recusada; registro fora de 3600s permite nova emissão. Cortes usados são 119/121s e 3601s; não representam prova de igualdade em um microssegundo exato. |
| Consumo/validação | Senha fraca não modifica estado; conta inativa e token expirado recusados; duas redefinições simultâneas com espera real observada têm exatamente um sucesso; replay recusado. |
| Validade após lock | Token de reset encurtado e persistido antes da contenção; verificação de validade inicial; bloqueio real observado; relógio PostgreSQL avança durante `pg_sleep`; tentativa rejeitada sem trocar senha. |
| Rollback (cinco fases) | Injeção após SQL real de senha, desafios, sessões, refresh e invalidação de tokens; fingerprint do estado integral igual ao inicial; token ainda utilizável no retry. A falha é injetada no adaptador, sem trigger/DDL remoto. |
| Reset versus login/refresh/nova emissão | Duas ordens controladas de transações, observadas em `pg_blocking_pids`. Reset primeiro impede credencial antiga; login/refresh primeiro produz estado depois revogado; emissão primeiro invalida token antigo; reset primeiro permite nova intenção de recuperação. |
| Reset versus bootstrap setup/confirm | Duas ordens; desafio invalidado pelo reset é rejeitado; ativação legítima concluída antes do reset é preservada; login posterior usa nova senha e exige fluxo 2FA correspondente. |
| Preservação | Papéis, identidade, credencial TOTP cifrada, backup codes e outra conta comparados integralmente por SHA-256; senha nova verificada por Argon2; senha anterior recusada. |
| `totp-activation.integration.test.ts` | Executar somente `B2 PostgreSQL desafio que expira aguardando conta não confirma`, com fixture R2 que persiste jti/titular/instantes válidos antes da espera e prova expiração temporal sem desaparecimento. Outros B2 ficam fora pelo filtro de nome. |
| `participante03-history.integration.test.ts` | Duas contas e dois eventos; titular/terceiro/ID ausente; repetições legítimas da experiência; desempate pelo UUID; microssegundos; exclusão de pending/absent/canceled; fingerprint anterior/posterior inalterado. Usa serviços reais de leitura com fixture SQL existente; não constitui homologação HTTP nem confirmação de atuação Staff em dispositivo. |

Contagem nominal preparada: 20 casos novos de reset, 1 de histórico e 1 B2 existente selecionado. Confirmar contagens reais nos logs, inclusive skips pelo filtro; não declarar aprovação com base na contagem estática. Não repetir suítes completas ou somar campanhas sobrepostas. Cenários novos não foram executados nem typechecked nesta preparação.

## Executor e proteções

`backend/scripts/participante03-postgres-campaign.cjs` aceita exclusivamente etapas `auth`/`history` e fases `preflight`/`execute`/`postflight`. Antes de conectar, exige autorização explícita, `NODE_ENV=test`, diretório backend, branch/HEAD confirmados, URLs idênticas com credenciais explícitas e destino exato sem query/fragmento, ausência de redirecionadores PG/NODE_OPTIONS, evidências externas ao repositório e SHA-256 do patch aprovado.

O preflight conecta com `default_transaction_read_only=on`, valida `current_database()`, host/porta/usuário efetivos, ausência de privilégios elevados/membership/recovery e serializa campanhas deste executor com advisory lock de sessão. Verifica os 11 hashes/timestamps do journal Drizzle já aplicados, sem executar migrations. Obtém snapshot consistente de contagens/fingerprints de **todas as tabelas públicas**; não salva linhas, senhas, códigos ou URLs em evidências. Uma sessão concorrente fora deste executor também pode alterar snapshots: exigir exclusividade operacional, não atribuir automaticamente a divergência ao produto.

A fase `execute` repete preflight próprio, cria ambiente filho por allowlist sem dotenv real/credenciais Resend/Render/Neon, desabilita scheduler e push, define os quatro TTLs em 60s e chaves JWT/TOTP sintéticas. Não importa `AppModule` no preflight. Nos testes de reset instancia serviços diretamente, sem mailer. A fixture histórica importa AppModule com mailer indisponível e scheduler desabilitado. Nenhuma rota de envio de e-mail é chamada.

Após o processo filho, compara estado público integral e hashes do working tree. Loga exit code/sinal original em `*-exit.json`, antes da comparação; divergência pós-validação torna a campanha falha sem ocultar o código do runner. Uma conexão perdida ou falha de snapshot pode impedir confirmação posterior: registrar como pós-validação inconclusiva e não repetir testes. A fase separada `postflight` lê o baseline da mesma campanha e só consulta/compara. Não limpar manualmente linhas após divergência.

Limpeza das fixtures novas limita-se aos UUIDs registrados pela própria execução e usa `withFixtureLockTransaction`; fixtures históricas/B2 mantêm suas limpezas existentes. Falha/interrupção abrupta pode deixar fixtures: preservar evidências/IDs e investigar antes de qualquer remoção. O executor não cria tabelas, triggers, bancos, migrations ou seeds; não executa DDL, DROP, TRUNCATE ou resets.

## Comandos preparados — NÃO EXECUTADOS

Executar somente após autorização específica dos dois destinos e confirmação manual de Luna Medium. Diretório: `C:\DoJob\ProgramacaoMobile\backend`. Não usar `npm run test:integration` (varre outras suítes). Atribuições abaixo não autorizam execução por si mesmas.

Antes da campanha física, Luna Medium deve executar o typecheck dos testes preparados: `node node_modules/typescript/bin/tsc --project tsconfig.test.json` (pendente, não executado nesta preparação). Esse comando não importa módulos em runtime nem conecta ao banco. Erros novos impedem iniciar a campanha; diagnósticos históricos devem ser separados e relatados, sem alterar expectativas para obter aprovação.

O responsável deve fornecer no processo, sem abrir `.env` ou imprimir credenciais, `P03_AUTH_DATABASE_URL` e `P03_HISTORY_DATABASE_URL`, além de `P03_EXPECTED_SERVER_ADDRESS`, `P03_EXPECTED_SERVER_PORT` e `P03_EXPECTED_ROLE` de cada etapa. O executor recusa campos ausentes. Preencher branch/HEAD após confirmar o working tree autorizado; os valores da preparação foram `develop` e `b4826a3d6cb91b125335ba85e2bd1b8ccca367a2`.

```powershell
Set-Location C:\DoJob\ProgramacaoMobile\backend
$env:NODE_ENV = 'test'
$env:P03_POSTGRES_CAMPAIGN = 'authorized-local' # somente após autorização específica
$env:P03_EXPECTED_BRANCH = 'develop'
$env:P03_EXPECTED_HEAD = 'b4826a3d6cb91b125335ba85e2bd1b8ccca367a2'
# Confirmar os três P03_EXPECTED_* de host/porta/role; não inferir defaults.
# Resolver/remover redirecionadores PG* e NODE_OPTIONS somente no processo filho dedicado.

$lane = 'auth' # depois, repetir preparação/execução/pós-validação para 'history'
$dbUrl = if ($lane -eq 'auth') { $env:P03_AUTH_DATABASE_URL } else { $env:P03_HISTORY_DATABASE_URL }
if (-not $dbUrl) { throw 'URL dedicada não fornecida pelo responsável' }
$env:DATABASE_URL = $dbUrl
$env:DATABASE_DIRECT_URL = $dbUrl
$env:EVENTS_TEST_DATABASE_URL = $dbUrl
$campaignRoot = Join-Path ([IO.Path]::GetTempPath()) ('arenago-p03r3-pg-' + [guid]::NewGuid().ToString('N'))
$env:P03_EVIDENCE_DIR = Join-Path $campaignRoot ($lane + '-inspection')
# Preflight físico SOMENTE após autorização; não executa testes:
node scripts/participante03-postgres-campaign.cjs "--lane=$lane" --phase=preflight
$preflightExit = $LASTEXITCODE
if ($preflightExit -ne 0) { throw "Preflight recusado: $preflightExit" }

# Diretório novo: execute refaz o preflight e mantém baseline próprio da campanha.
$env:P03_EVIDENCE_DIR = Join-Path $campaignRoot ($lane + '-execution')
node scripts/participante03-postgres-campaign.cjs "--lane=$lane" --phase=execute
$campaignExit = $LASTEXITCODE
# Mesmo em falha, conferir o estado sem repetir testes; manter o mesmo diretório:
node scripts/participante03-postgres-campaign.cjs "--lane=$lane" --phase=postflight
$postflightExit = $LASTEXITCODE
[pscustomobject]@{ Lane=$lane; CampaignExit=$campaignExit; PostflightExit=$postflightExit; Evidence=$env:P03_EVIDENCE_DIR }
```

Os logs internos `*-command.json`, `*.stdout.log`, `*.stderr.log`, `*-exit.json`, `*-baseline.json` e `*-postflight.json` registram comando, saída completa spec, código/sinal e fingerprints. Registrar também stdout/stderr e exit de cada invocação de preflight/campanha/postflight no mecanismo externo de captura do executor, sem transcript do provisionamento de segredos. Contar pass/fail/cancelled/skipped/todo do resumo spec por etapa e explicar qualquer caso selecionado que não tenha sido alcançado. Bloqueio do host TSX é falha ambiental, não resultado funcional: não aplicar automaticamente preloads de outra campanha nem repetir sem diagnóstico.

## Estado das validações

Nesta preparação: somente leitura de código e inspeção estática de sintaxe/whitespace/patch. Nenhum acesso a banco, Neon ou Render, nenhum teste ou build, nenhuma migration ou alteração funcional. Nenhuma escrita no Git. As aprovações frontend 9/9 e Nest exit 0 pertencem às campanhas anteriores e não constituem validação PostgreSQL. As três fases acima continuam pendentes de autorização e execução.

Parsing estático: `node --check backend/scripts/participante03-postgres-campaign.cjs` e AST TypeScript dos dois arquivos novos, sem importar/executar os módulos: exit 0, sem erros de sintaxe. `git diff --check`: exit 0. A evidência própria deve passar em `git apply --reverse --check --whitespace=error-all` e, após reversão em cópia temporária externa dos quatro arquivos, aplicação direta e comparação byte a byte; são verificações de patch, sem alterar índice real ou working tree. SHA-256 informado na entrega para evitar autorreferência.
