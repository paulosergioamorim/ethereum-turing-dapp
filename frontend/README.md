# Frontend Turing

Duas páginas em React, React Router, TypeScript, Tailwind CSS e shadcn/ui, conectadas ao contrato `contracts/Turing.sol` com ethers v6.

- `/`: votação para usuários registrados e ranking dos alunos.
- `/admin`: votação, emissão de Turings e abertura/encerramento da votação. Acesso pela carteira retornada por `owner()` ou por `users("roberta")`.

## Executar

No diretório `frontend`:

```sh
pnpm install
cp .env.example .env
```

Preencha `.env` com o endereço do contrato já implantado e o ID da rede correspondente:

```dotenv
VITE_TURING_ADDRESS=0xSEU_ENDERECO_DO_CONTRATO
VITE_CHAIN_ID=31337
VITE_WS_RPC_URL=ws://127.0.0.1:8545
```

Substitua o endereço de exemplo por um endereço Ethereum válido. O ID `31337` e o RPC acima são exemplos para uma blockchain Hardhat local. Para outra rede, utilize os dados do seu deploy.

`VITE_WS_RPC_URL` conecta as leituras e assinaturas de eventos por WebSocket, inclusive sem carteira instalada. O endpoint deve aceitar `eth_subscribe`. `VITE_RPC_URL` também aceita um endereço `ws://` ou `wss://`; quando ambos são informados, `VITE_WS_RPC_URL` tem prioridade.

Sem WebSocket, `VITE_RPC_URL` com HTTP ou a carteira do navegador permitem a leitura inicial e atualizações manuais, ao voltar à aba ou após uma transação local, sem consultas periódicas. O ranking informa esse modo. Assinar eventos com `JsonRpcProvider`/`BrowserProvider` manteria polling interno no ethers, por isso esses provedores não recebem assinaturas.

Todas as variáveis `VITE_*` são públicas; não coloque chaves privadas nelas.

```sh
pnpm dev
```

Abra o endereço indicado pelo Vite e conecte uma carteira Ethereum, como a MetaMask. Para votar, use uma conta registrada; para emitir Turings, use a conta proprietária ou da professora. A carteira precisa ter saldo na moeda nativa para pagar o gás. Reinicie o servidor após alterar `.env`. Na publicação, configure as variáveis antes de gerar o build.

## Mapa do código

| Arquivo | Responsabilidade |
| --- | --- |
| [`app/root.tsx`](app/root.tsx) | Monta os providers, navbar, Select de contas, avisos persistentes, rotas e Toaster global. |
| [`app/components/EthereumContext.tsx`](app/components/EthereumContext.tsx) | Detecta a carteira, obtém contas autorizadas, seleciona o endereço ativo e acompanha mudanças de conta/rede. |
| [`app/components/TuringContext.tsx`](app/components/TuringContext.tsx) | Escolhe o provider de leitura, publica o estado React, deriva permissões e executa as quatro ações do contrato. |
| [`app/lib/turing-sync.ts`](app/lib/turing-sync.ts) | Instala a assinatura de logs, confirma sua aceitação, reúne pedidos de atualização e publica novas leituras. |
| [`app/lib/turing.ts`](app/lib/turing.ts) | Define configuração pública, ABI, descoberta de codinomes na cadeia, leitura do contrato, ordenação, quantidades e tradução dos erros. |
| [`app/components/dashboard.tsx`](app/components/dashboard.tsx) | Renderiza formulários, ranking, métricas, controles administrativos e guarda visual de acesso. |
| [`app/components/voting-status.tsx`](app/components/voting-status.tsx) | Mostra o estado da votação a partir do snapshot compartilhado. |
| [`app/routes/home.tsx`](app/routes/home.tsx), [`app/routes/admin.tsx`](app/routes/admin.tsx) | Compõem as páginas reutilizando os mesmos componentes e contextos. |
| [`app/components/ui/`](app/components/ui/) | Primitivos visuais shadcn/Base UI. O wrapper Sonner define aparência e posição dos toasts. |
| [`app/app.css`](app/app.css) | Define tema, tokens semânticos, layout compartilhado, avisos e destaques do ranking. |

`EthereumProvider` envolve `TuringProvider` porque a integração com o contrato consome a carteira. Ambos ficam acima de `<Outlet />`, compartilhando estado entre `/` e `/admin`. O projeto mantém SSR: APIs de navegador são acessadas em efeitos no cliente.

## Onde acontece a reatividade por eventos

```mermaid
flowchart TD
  A[Contrato emite um log] --> B[Nó envia eth_subscription por WebSocket]
  B --> C[provider.on com filtro pelo endereço]
  C --> D[onEvent solicita refresh com o bloco do log]
  D --> E[Fila reúne os pedidos de atualização]
  E --> F[readSnapshot consulta o contrato no mesmo bloco]
  F --> G[observer.snapshot entrega a nova leitura]
  G --> H[setSnapshot atualiza o contexto React]
  H --> I[Ranking, métricas, permissões, formulários e badge renderizam novamente]
```

1. Em `TuringContext.tsx`, o efeito dependente de `reader` cria `synchronizeTuring`. Assinaturas são habilitadas somente quando o reader é um `WebSocketProvider`.
2. Em `turing-sync.ts`, `start()` chama `provider.on(filter, onEvent)`. O filtro contém o endereço do contrato e recebe todos os logs emitidos por ele, incluindo `VotingChanged`, `TuringsEmitted` e `Transfer`.
3. `onDebug` observa o pedido e a resposta JSON-RPC de `eth_subscribe`. Só então `observer.connection(true)` ativa `realtime`. O evento técnico `debug` é usado para acompanhar esse handshake; não é um evento Solidity nem uma impressão no console. Há um prazo único de 10 segundos para a confirmação da assinatura.
4. Cada log recebido chama `onEvent`, que solicita `refresh(log.blockNumber)`. Se já houver leitura em andamento, o pedido fica pendente e eleva o bloco mínimo necessário. Não se abre uma leitura concorrente para cada evento recebido.
5. `readSnapshot` consulta novamente os dados reais: endereços cadastrados, proprietário, professora, saldos e histórico de `VotingChanged`. Todas as consultas dessa leitura ficam fixadas no mesmo `blockTag`, que inclui pelo menos o bloco que motivou a atualização.
6. `observer.snapshot(next)` chega ao callback de `TuringContext.tsx`, que executa **`setSnapshot(next)`**. Este é o ponto em que a atualização externa chega ao estado React. Os consumidores de `useTuring()` renderizam novamente com esse objeto, sem criar assinaturas próprias.

O evento funciona como aviso de que o estado deve ser relido. O frontend **não soma o valor do evento ao saldo local**. Isso mantém a leitura coerente quando uma transação emite vários logs, como uma emissão acompanhada de `Transfer`, ou um voto que concede bônus. Também evita duplicar valores quando o mesmo fato é observado por mais de um caminho.

`stop()` remove os listeners desta instância e bloqueia a publicação de respostas antigas. Chamadas RPC já enviadas podem terminar; o cancelamento é cooperativo. Falhas de leitura preservam o último snapshot válido e são apresentadas separadamente das falhas da assinatura.

## HTTP e WebSocket: por que ambos podem atualizar a tela

**HTTP não recebe espontaneamente os eventos do contrato.** Mesmo assim, uma ação do próprio app pode terminar em uma atualização automática, pois `execute()` aguarda `tx.wait()` e chama `refreshRef.current(receipt.blockNumber)`. Essa é uma consulta explícita motivada pelo recibo, não uma assinatura de logs.

| Gatilho | Reader HTTP | Reader WebSocket |
| --- | --- | --- |
| Leitura inicial | Consulta o estado. | Consulta o estado e instala a assinatura. |
| Transação enviada por este app | O recibo dispara uma nova consulta. | O recibo também dispara uma consulta, além dos logs recebidos. |
| Transação enviada por outra carteira/aba | Não atualiza espontaneamente; precisa de algum gatilho de leitura. | Um log do contrato dispara a consulta, enquanto a assinatura estiver funcionando. |
| Botão atualizar, volta à aba ou evento online | Solicita leitura ou recuperação da conexão. | Solicita leitura ou recuperação da conexão. |
| Intervalo periódico para buscar ranking/votação | Não há. | Não há. |

Assim, ver a própria mudança de `votingOn`/`votingOff` aparecer usando HTTP não demonstra que os eventos estejam sendo recebidos. A espera pelo recibo, gerenciada pelo ethers/carteira, é um fluxo separado da assinatura de logs. O indicador `realtime` confirma que o nó aceitou a assinatura; não comprova, sozinho, que uma determinada mudança já foi recebida e aplicada.

## Variáveis e estados principais

### Carteira: `EthereumContext.tsx`

| Nome | Significado |
| --- | --- |
| `wallet.accounts` | Lista autorizada pelo provider para este site; alimenta o Select. |
| `wallet.address` | Endereço ativo escolhido pelo app, utilizado para obter o signer. |
| `wallet.chainId` | Rede atual da carteira; `null` enquanto desconhecida. |
| `wallet.provider` | `BrowserProvider` que adapta a carteira para o ethers. Não é necessariamente o reader público. |
| `hasWallet` / `connecting` | Extensão detectada / pedido de conexão ou permissão em andamento. |
| `selectedAddress` | Ref com a preferência de conta, preservada enquanto a carteira é sincronizada. |
| `version` / `current` | Contadores que descartam respostas de consultas anteriores à última mudança de conta/rede. |
| `active` | Impede atualizações depois da limpeza do efeito. |

O `localStorage` guarda somente o endereço público escolhido. Esse valor não concede autorização: ele só volta a ser usado se estiver presente na lista retornada por `eth_accounts`. Selecionar uma conta altera o endereço usado pelo app, sem trocar programaticamente a seleção visual dentro da extensão da carteira.

### Contrato e interface: `TuringContext.tsx`

| Nome | Significado |
| --- | --- |
| `rpc` / `reader` | Provider público configurado / provider efetivamente escolhido para ler. A preferência é WS, HTTP e, na ausência de RPC, a carteira na rede correta. |
| `snapshot` | Última leitura completa e válida, compartilhada entre os componentes. `null` não significa saldo zero nem votação encerrada. |
| `snapshot.block` / `updatedAt` | Bloco consultado / horário local em que a leitura terminou. |
| `loading` / `refreshing` | Carga inicial / consulta em andamento, inclusive depois da carga inicial. |
| `realtime` | A assinatura de logs foi confirmada pelo nó. |
| `connectionError` / `error` | Falha de transporte/assinatura / falha ao ler o contrato. Uma leitura bem-sucedida não apaga uma falha de assinatura. |
| `connectionVersion` | Contador que faz o efeito recriar a conexão após uma falha. |
| `username` / `isRegistered` / `isAdmin` | Codinome da conta ativa / cadastro reconhecido / proprietário ou professora. São valores derivados da carteira e do snapshot. |
| `readyToWrite` | Há carteira, provider, leitura do contrato e rede compatível. Cada ação ainda tem validações próprias. |
| `busy` / `inTransaction` | Estado React que desabilita controles / trava síncrona que evita dois envios antes da próxima renderização. |
| `session` / `currentSession` | Versão atual da carteira e versão capturada no início da operação; evitam aplicar o resultado da conta anterior à nova sessão. |
| `transaction` | Registro local da última ação, fase, mensagem e hash; não é um histórico de transações. |
| `refreshRef` | Função de leitura da instância atual do sincronizador, usada por recibos e pedidos de atualização. |
| `toastId` | Identifica o mesmo toast durante assinatura, espera, sucesso ou erro. |

### Fila de sincronização: `turing-sync.ts`

| Nome | Significado |
| --- | --- |
| `filter` | Endereço cujos logs devem provocar uma leitura. |
| `subscriptionRequests` | IDs das requisições JSON-RPC de assinatura ainda aguardando resposta. |
| `active` | A instância pode publicar resultados; passa para `false` em `stop()`. |
| `pending` | Existe pelo menos um pedido de leitura a atender. Vários pedidos podem ser reunidos. |
| `minimumBlock` | Maior bloco exigido pelos eventos ou recibos já observados. |
| `running` | Promise da leitura/fila em execução, compartilhada com novos pedidos. |
| `subscriptionTimer` | Prazo de confirmação da assinatura; não busca dados periodicamente. |

## Fluxo de uma transação

1. `TuringForm` ou `VotingControls` chama `execute(action, name?, amount?)`.
2. A função confere conexão, rede, permissões e, quando aplicável, aluno e quantidade. Ações administrativas não recebem aluno/quantidade.
3. A trava síncrona é ativada, `busy` desabilita os controles e o Sonner solicita a confirmação na carteira.
4. Antes de assinar, o app consulta novamente `eth_accounts` e `eth_chainId`. A conta selecionada precisa continuar autorizada, mas pode estar em qualquer posição da lista.
5. `getSigner(wallet.address)` obtém o signer da conta escolhida. A chamada ao contrato retorna um hash de envio e o toast passa a aguardar confirmação.
6. Somente um recibo com `status === 1` produz sucesso. Não se alteram saldos ou votação antecipadamente por atualização otimista.
7. A interface solicita uma leitura que inclua o bloco do recibo. Os logs recebidos pelo WebSocket também alimentam a mesma fila.
8. Recusas e erros passam por `explainError` e substituem o toast em andamento. O formulário só é limpo quando `execute` retorna sucesso na sessão atual.

Se a carteira mudar durante a espera, a transação já enviada não é cancelada. Seu toast ainda pode informar o resultado, mas o app evita aplicar o registro local à sessão nova. Por isso `execute` também pode retornar `false` por troca de sessão, sem significar que a transação anterior reverteu.

## Decisões de projeto

| Decisão | Motivo |
| --- | --- |
| Separar carteira, contrato e sincronizador. | Isola permissões/assinaturas, estado React e ciclo dos eventos. As páginas ficam responsáveis pela composição visual. |
| Usar um reader público independente da carteira. | Permite consultar dados sem conectar uma conta e evita recriar a assinatura ao trocar somente o endereço ativo. |
| Reler o contrato após eventos, em vez de manter saldos por deltas. | `balanceOf` continua sendo a fonte de verdade, inclusive para bônus e transferências. |
| Fixar todas as consultas no mesmo bloco. | Evita comparar saldos e estado da votação obtidos de momentos diferentes. |
| Usar `bigint` e manter o campo de quantidade como texto. | Preserva os inteiros de `uint256`; Turings têm `decimals() = 0`. |
| Descobrir os codinomes em `validUsernames` e consultar seus endereços em `users`. | A lista vem da blockchain, sem depender de nomes ou quantidade de alunos fixados no frontend. |
| Derivar permissões para a UI, com validação também no contrato. | Esconder um botão não impede uma chamada direta. Os guards Solidity definem a autorização efetiva. |
| Compartilhar um snapshot entre ranking, métricas e status. | Todos acompanham a mesma leitura e a mesma atualização React. |
| Usar Sonner para operações e avisos persistentes para conexão/configuração. | Confirmações podem desaparecer; problemas que exigem ação devem continuar visíveis. |
| Mostrar último estado conhecido quando há falha. | Um problema de conexão não deve ser apresentado como saldo zero ou votação encerrada. |

## Comportamento

- O frontend assina os logs do endereço do contrato via WebSocket, incluindo `VotingChanged`, `TuringsEmitted` e `Transfer`. O indicador de tempo real só é ativado após o nó confirmar `eth_subscribe`; uma recusa ou ausência de confirmação gera um aviso de conexão. Não há polling do ranking nem do estado da votação.
- Um badge ao lado do logo informa “Votação ativa” ou “Votação encerrada” nas duas páginas. Ele usa o mesmo estado sincronizado pelos eventos do contrato; antes da leitura informa que está consultando e, se perder a sincronização, identifica o valor como última leitura.
- Após a leitura inicial, eventos de qualquer carteira atualizam o ranking e o estado da votação, incluindo o bônus por 10 votos e transferências ERC-20. Eventos recebidos durante uma leitura ficam pendentes para outra leitura, sem perder o bloco mais recente.
- Há atualização manual e ao voltar à aba. Se o WebSocket desconectar, a interface informa o erro; “Tentar novamente”, voltar à aba ou recuperar a conexão de rede reconectam e recuperam o estado atual.
- O fechamento do WebSocket durante F5/navegação não gera aviso de falha: `pagehide` marca a saída e cancela o aviso pendente. Uma tolerância de 300 ms cobre o fechamento que antecede esse evento; desconexões reais continuam sendo informadas. Se a página voltar pelo cache de navegação (`pageshow.persisted`), o provider é recriado para reinstalar a assinatura.
- As leituras de uma atualização utilizam o mesmo bloco. Os valores são `bigint`, sem conversão para ponto flutuante.
- A ordenação é por saldo decrescente; empates recebem a mesma posição e são ordenados pelo codinome. O ranking e os totais consideram somente alunos.
- Os codinomes são consultados pela função explícita `validUsernames()`, que retorna `string[]` em uma única chamada no mesmo bloco usado para os demais dados. `readValidUsernames` remove duplicatas, sem enumerar índices nem depender de uma falha para descobrir o fim da lista. Um array vazio é aceito; falhas de consulta são propagadas para os avisos. Os endereços são obtidos de `users(username)`, inclusive após `updateUser`. Não há lista fixa de alunos no frontend.
- Voto e emissão usam o mesmo Select customizado shadcn/Base UI das contas da carteira, com navegação por teclado, indicação do item selecionado e exibição do codinome/endereço. A escolha é revalidada quando a conta ou a lista de alunos muda.
- A professora é excluída de ambos os seletores. O formulário de voto também exclui a carteira do próprio aluno.
- No voto, dois botões permitem escolher **1 TURING** ou **2 TURING**, com destaque e indicação acessível da opção selecionada; 1 é o padrão. A escolha da quantidade não envia a transação: o usuário ainda usa “Confirmar voto”. Na emissão, o campo de quantidade livre aceita inteiros positivos até o limite de `uint256`. O contrato tem `decimals() = 0`, portanto não se aplica `parseEther`.
- O badge da carteira contém um Select com todas as contas retornadas por `eth_accounts`. A seleção define o endereço ativo do app e o signer das transações; o cadastro, o saldo e as permissões acompanham essa escolha. A escolha é preservada ao recarregar enquanto a conta continuar autorizada pelo provider. Use “Reconectar” para solicitar acesso a mais contas na carteira.
- A troca de conta ou rede atualiza o cadastro e as permissões. Se o provider retirar a autorização da conta selecionada, o app passa para a primeira conta ainda disponível. Transações exibem solicitação de assinatura, espera de confirmação, hash e resultado; operações simultâneas ficam bloqueadas.
- Votos, emissões e abertura/encerramento da votação usam um único toast do Sonner por transação, no canto inferior direito, atualizado da assinatura até a confirmação na rede. Recusas da carteira, erros de validação e erros do contrato aparecem em toasts de erro. Os avisos dessas ações não são repetidos no topo da página; configuração, conexão e rede incorreta continuam com avisos persistentes. O estado atual da votação permanece visível no painel administrativo.
- Votos duplicados são tratados a partir da recusa do contrato, pois esse dado é privado e não possui getter. O formulário de voto é desabilitado quando a votação está encerrada; emissões continuam disponíveis para superusuários.
- Os controles administrativos de abertura e encerramento dependem da carteira, da rede, das permissões carregadas e de não haver uma transação em andamento. Uma falha de atualização ou o último estado exibido não bloqueiam esses controles. Após cada transação do app, uma leitura consulta pelo menos o bloco confirmado no recibo, inclusive com WebSocket ativo, para que a tela não dependa exclusivamente da entrega do evento.

## Particularidades do contrato atual

O deploy configurado precisa conter a função `validUsernames() view returns (string[])`, que retorna o array inteiro sem parâmetros: alterar apenas o arquivo Solidity não modifica um contrato já implantado. O antigo getter por índice de um array público possui uma assinatura diferente e não é usado como fallback. O único codinome reservado no frontend é `TEACHER_NAME = "roberta"`, correspondente à regra de administração do próprio contrato, para identificar a professora e excluí-la dos destinatários.

`voting` é privado e não possui getter. A interface recupera o último `VotingChanged` até o bloco consultado e acompanha os novos eventos. Sem eventos anteriores, considera o estado aberto definido pelo construtor. O endpoint deve permitir consultar o histórico de eventos do contrato.

`issueToken`, `votingOn` e `votingOff` usam `adminGuard`: somente o proprietário e a professora podem executá-los.

Ser proprietário não implica estar registrado. Uma carteira proprietária sem codinome pode emitir Turings e abrir e encerrar a votação; para votar, precisa estar cadastrada. O cadastro é feito previamente no contrato, fora destas duas páginas. `updateUser` não emite eventos; alterações isoladas no cadastro aparecem na próxima atualização manual ou em outro evento observado.

## Comandos de verificação

```sh
pnpm typecheck
pnpm build
```

Os comandos verificam os tipos e geram o build. As transações com carteira devem ser validadas na rede do seu deploy.
