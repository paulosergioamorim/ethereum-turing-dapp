# Frontend Turing

Duas páginas de uma SPA em React, Vite, React Router (modo biblioteca), TypeScript, Tailwind CSS e shadcn/ui, conectadas ao contrato `contracts/Turing.sol` com ethers v6.

- `/`: votação para usuários registrados e ranking dos alunos.
- `/admin`: votação, emissão de Turings e abertura/encerramento da votação. A interface reconhece a carteira retornada por `owner()` ou pelo endereço associado ao codinome retornado por `teacher()`.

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

O endereço deve apontar para um deploy que exponha `teacher() view returns (string)` e `validUsernames() view returns (string[])`, além do getter `voting() view returns (bool)` e dos eventos sem argumentos `VotingChanged()` e `VoteCast()`, conforme a ABI do frontend.

`VITE_WS_RPC_URL` conecta as leituras e assinaturas de eventos por WebSocket, inclusive sem carteira instalada. O endpoint deve aceitar `eth_subscribe`. `VITE_RPC_URL` também aceita um endereço `ws://` ou `wss://`; quando ambos são informados, `VITE_WS_RPC_URL` tem prioridade.

Sem WebSocket, `VITE_RPC_URL` com HTTP ou a carteira do navegador permitem a leitura inicial e atualizações manuais, ao voltar à aba ou após uma transação local, sem consultas periódicas. O ranking informa esse modo. Assinar eventos com `JsonRpcProvider`/`BrowserProvider` manteria polling interno no ethers, por isso esses provedores não recebem assinaturas.

Todas as variáveis `VITE_*` são públicas; não coloque chaves privadas nelas.

```sh
pnpm dev
```

Para gerar o build estático use `pnpm build` (saída em `dist/`) e `pnpm preview` para conferi-lo. Na publicação, configure as variáveis antes do build e use um host estático com fallback para `index.html`, senão recarregar `/admin` retorna 404. Para hospedar em subcaminho, defina `base` em `vite.config.ts`.

Abra o endereço indicado pelo Vite e conecte uma carteira Ethereum, como a MetaMask. Para votar, use uma conta registrada; para emitir Turings, use a conta proprietária ou da professora. A carteira precisa ter saldo na moeda nativa para pagar o gás. Reinicie o servidor após alterar `.env`.

## Mapa do código

| Arquivo                                                                                      | Responsabilidade                                                                                                                       |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [`index.html`](index.html), [`app/main.tsx`](app/main.tsx)                                   | Entrada da SPA: monta `createBrowserRouter` com as rotas `/`, `/admin` e o 404.                                                        |
| [`app/root.tsx`](app/root.tsx)                                                               | Monta os providers, navbar, Select de contas, avisos persistentes, `<Outlet />`, Toaster global e telas de erro/404.                   |
| [`app/components/EthereumContext.tsx`](app/components/EthereumContext.tsx)                   | Detecta a carteira, obtém contas autorizadas, seleciona o endereço ativo e acompanha mudanças de conta/rede.                           |
| [`app/components/TuringContext.tsx`](app/components/TuringContext.tsx)                       | Escolhe o provider de leitura, publica o estado React, deriva permissões e executa as quatro ações do contrato.                        |
| [`app/lib/turing-sync.ts`](app/lib/turing-sync.ts)                                           | Instala a assinatura de logs, confirma sua aceitação, reúne pedidos de atualização e publica novas leituras.                           |
| [`app/lib/turing.ts`](app/lib/turing.ts)                                                     | Define configuração pública, ABI, descoberta de codinomes na cadeia, leitura do contrato, ordenação, quantidades e tradução dos erros. |
| [`app/components/dashboard.tsx`](app/components/dashboard.tsx)                               | Renderiza formulários, ranking, métricas, controles administrativos e guarda visual de acesso.                                         |
| [`app/components/voting-status.tsx`](app/components/voting-status.tsx)                       | Mostra o estado da votação a partir do snapshot compartilhado.                                                                         |
| [`app/routes/home.tsx`](app/routes/home.tsx), [`app/routes/admin.tsx`](app/routes/admin.tsx) | Compõem as páginas reutilizando os mesmos componentes e contextos.                                                                     |
| [`app/components/ui/`](app/components/ui/)                                                   | Primitivos visuais shadcn/Base UI. O wrapper Sonner define aparência e posição dos toasts.                                             |
| [`app/app.css`](app/app.css)                                                                 | Define tema, tokens semânticos, layout compartilhado, avisos e destaques do ranking.                                                   |

`EthereumProvider` envolve `TuringProvider` porque a integração com o contrato consome a carteira. Ambos ficam acima de `<Outlet />`, compartilhando estado entre `/` e `/admin`. O frontend é uma SPA estática, sem SSR: todo o código roda no navegador.

## Onde acontece a reatividade por eventos

Os eventos `VotingChanged()` e `VoteCast()` são avisos sem parâmetros. O frontend não soma valores nem alterna o status localmente: consulta apenas os valores absolutos relacionados ao aviso.

```mermaid
flowchart TD
  A[Log recebido por WebSocket] --> B[onEvent identifica o evento]
  B --> C[VotingChanged: consultar voting]
  B --> D[VoteCast: consultar saldos]
  C --> E[Atualização parcial do estado compartilhado]
  D --> E
  E --> F[observer.snapshot chama setSnapshot]
  F --> G[Componentes React renderizam novamente]
```

1. `TuringContext.tsx` cria `synchronizeTuring` para o reader atual. Apenas `WebSocketProvider` instala a assinatura; HTTP e carteira não iniciam polling de eventos.
2. `start()` instala um filtro de logs pelo endereço do contrato. `onDebug` acompanha a resposta JSON-RPC de `eth_subscribe`, ativando `realtime` somente após a confirmação do nó. O prazo de 10 segundos é apenas para esse handshake.
3. A carga inicial usa `readSnapshot`: consulta cadastro, professora, proprietário, saldos e `voting()`, todos no mesmo bloco. Não há busca do histórico de `VotingChanged`.
4. `onEvent` decodifica o tipo do evento. `VotingChanged()` agenda apenas `voting()`. `VoteCast()` agenda os saldos dos alunos porque o evento não identifica os participantes. A assinatura não consome `Transfer`.
5. A fila reúne os tipos pendentes e consulta no mínimo o bloco do evento. O último bloco aplicado a cada parte evita repetir consultas já atendidas naquele bloco, inclusive quando o mesmo voto é observado pelo evento e pelo recibo. Os valores retornados por `balanceOf` substituem os anteriores, sem somar duas vezes a mesma emissão.
6. O sincronizador preserva cadastro, permissões e campos não afetados ao produzir o próximo estado. `observer.snapshot(next)` chama **`setSnapshot(next)`** no contexto React. Ranking, métricas, formulários e badge usam esse mesmo estado, sem abrir novas assinaturas.

O contrato atual só emite `VoteCast()` em `vote()`. Emissões administrativas feitas pelo próprio app atualizam os saldos pelo recibo; emissões de outra carteira/aba e transferências ERC-20 não provocam atualização automática sem um `VoteCast()`, aparecendo na próxima leitura explícita.

A carga completa fica na inicialização, reconexão e atualização manual ou recuperação ao voltar à aba. Eventos comuns e recibos não recarregam o cadastro. `updateUser` não emite evento, portanto alterações isoladas de endereço precisam de atualização completa para serem descobertas.

`stop()` remove os listeners e impede publicar respostas depois da limpeza. Falhas preservam o último estado válido. Não há aplicação otimista do status: duas chamadas a `votingOn()` continuam significando votação aberta, sem alternar o booleano a cada evento.

## HTTP e WebSocket: por que ambos podem atualizar a tela

HTTP não recebe eventos espontaneamente. Após uma ação do próprio app, `execute()` aguarda o recibo e chama `refreshRef.current(receipt.blockNumber, action)`: o sincronizador consulta apenas status ou saldos, conforme a ação.

| Gatilho                                          | Reader HTTP                              | Reader WebSocket                                 |
| ------------------------------------------------ | ---------------------------------------- | ------------------------------------------------ |
| Carga inicial                                    | Consulta todos os dados.                 | Consulta todos os dados e instala a assinatura.  |
| Abertura/encerramento pelo app                   | O recibo solicita apenas `voting()`.     | O evento ou recibo solicita apenas `voting()`.   |
| Voto/emissão pelo app                            | O recibo solicita apenas os saldos.      | Os eventos ou recibo solicitam apenas os saldos. |
| Transação de outra carteira/aba                  | Aguarda um gatilho explícito de leitura. | O evento solicita a parte afetada.               |
| Atualização manual, volta à aba ou evento online | Recupera os dados ou a conexão.          | Recupera os dados ou a conexão.                  |
| Consulta periódica de ranking/votação            | Não há.                                  | Não há.                                          |

A confirmação de `eth_subscribe` indica que o nó aceitou a assinatura; não comprova que uma determinada alteração já tenha sido recebida e aplicada. O recibo complementa a entrega dos eventos e consulta pelo menos o bloco confirmado. Se os logs já atualizaram essa parte nesse bloco, a consulta do recibo é dispensada.

## Variáveis e estados principais

### Carteira: `EthereumContext.tsx`

| Nome                       | Significado                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `wallet.accounts`          | Lista autorizada pelo provider para este site; alimenta o Select.                              |
| `wallet.address`           | Endereço ativo escolhido pelo app, utilizado para obter o signer.                              |
| `wallet.chainId`           | Rede atual da carteira; `null` enquanto desconhecida.                                          |
| `wallet.provider`          | `BrowserProvider` que adapta a carteira para o ethers. Não é necessariamente o reader público. |
| `hasWallet` / `connecting` | Extensão detectada / pedido de conexão ou permissão em andamento.                              |
| `selectedAddress`          | Ref com a preferência de conta, preservada enquanto a carteira é sincronizada.                 |
| `version` / `current`      | Contadores que descartam respostas de consultas anteriores à última mudança de conta/rede.     |
| `active`                   | Impede atualizações depois da limpeza do efeito.                                               |

O `localStorage` guarda somente o endereço público escolhido. Esse valor não concede autorização: ele só volta a ser usado se estiver presente na lista retornada por `eth_accounts`. Selecionar uma conta altera o endereço usado pelo app, sem trocar programaticamente a seleção visual dentro da extensão da carteira.

### Contrato e interface: `TuringContext.tsx`

| Nome                                        | Significado                                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rpc` / `reader`                            | Provider público configurado / provider efetivamente escolhido para ler. A preferência é WS, HTTP e, na ausência de RPC, a carteira na rede correta.          |
| `snapshot`                                  | Estado compartilhado: carga inicial seguida de atualizações parciais confirmadas. `null` indica que ainda não há dados.                                       |
| `snapshot.teacherName` / `snapshot.teacher` | Codinome da professora retornado por `teacher()` / endereço consultado em `users(teacherName)`. Nome e endereço vêm da blockchain, no mesmo bloco da leitura. |
| `snapshot.block` / `updatedAt`              | Maior bloco aplicado / horário local da última atualização. Campos não afetados conservam os valores anteriores.                                              |
| `loading` / `refreshing`                    | Carga inicial / consulta em andamento, inclusive depois da carga inicial.                                                                                     |
| `realtime`                                  | A assinatura de logs foi confirmada pelo nó.                                                                                                                  |
| `connectionError` / `error`                 | Falha de transporte/assinatura / falha ao ler o contrato. Uma leitura bem-sucedida não apaga uma falha de assinatura.                                         |
| `connectionVersion`                         | Contador que faz o efeito recriar a conexão após uma falha.                                                                                                   |
| `username` / `isRegistered` / `isAdmin`     | Codinome da conta ativa / cadastro reconhecido / proprietário ou professora. São valores derivados da carteira e do snapshot.                                 |
| `readyToWrite`                              | Há carteira, provider, leitura do contrato e rede compatível. Cada ação ainda tem validações próprias.                                                        |
| `busy` / `inTransaction`                    | Estado React que desabilita controles / trava síncrona que evita dois envios antes da próxima renderização.                                                   |
| `session` / `currentSession`                | Versão atual da carteira e versão capturada no início da operação; evitam aplicar o resultado da conta anterior à nova sessão.                                |
| `transaction`                               | Registro local da última ação, fase, mensagem e hash; não é um histórico de transações.                                                                       |
| `refreshRef`                                | Função da instância atual do sincronizador: sem ação faz carga completa; com ação atualiza apenas a parte correspondente.                                     |
| `toastId`                                   | Identifica o mesmo toast durante assinatura, espera, sucesso ou erro.                                                                                         |

### Fila de sincronização: `turing-sync.ts`

| Nome                            | Significado                                                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `filter`                        | Endereço cujos logs devem provocar uma leitura.                                                                        |
| `subscriptionRequests`          | IDs das requisições JSON-RPC de assinatura ainda aguardando resposta.                                                  |
| `active`                        | A instância pode publicar resultados; passa para `false` em `stop()`.                                                  |
| `pending`                       | Conjunto de partes a consultar: `all`, `voting` ou `balances`. Pedidos recebidos durante uma consulta ficam pendentes. |
| `minimumBlock`                  | Maior bloco exigido pelos eventos ou recibos já observados.                                                            |
| `running`                       | Promise da fila em execução, compartilhada com novos pedidos.                                                          |
| `current`                       | Estado local do sincronizador, incluindo carga inicial e atualizações parciais.                                        |
| `votingBlock` / `balancesBlock` | Último bloco consultado para cada parte, evitando leituras repetidas após eventos e recibos do mesmo bloco.            |
| `subscriptionTimer`             | Prazo de confirmação da assinatura; não busca dados periodicamente.                                                    |

## Fluxo de uma transação

1. `TuringForm` ou `VotingControls` chama `execute(action, name?, amount?)`.
2. A função confere conexão, rede, permissões e, quando aplicável, aluno e quantidade. Ações administrativas não recebem aluno/quantidade.
3. A trava síncrona é ativada, `busy` desabilita os controles e o Sonner solicita a confirmação na carteira.
4. Antes de assinar, o app consulta novamente `eth_accounts` e `eth_chainId`. A conta selecionada precisa continuar autorizada, mas pode estar em qualquer posição da lista.
5. `getSigner(wallet.address)` obtém o signer da conta escolhida. A chamada ao contrato retorna um hash de envio e o toast passa a aguardar confirmação.
6. Somente um recibo com `status === 1` produz sucesso. Não se alteram saldos ou votação antecipadamente por atualização otimista.
7. O recibo solicita apenas status ou saldos, conforme a ação, no mínimo no bloco confirmado. Os logs WebSocket alimentam a mesma fila; partes já consultadas naquele bloco não são lidas novamente.
8. Recusas e erros passam por `explainError` e substituem o toast em andamento. O formulário só é limpo quando `execute` retorna sucesso na sessão atual.

Se a carteira mudar durante a espera, a transação já enviada não é cancelada. Seu toast ainda pode informar o resultado, mas o app evita aplicar o registro local à sessão nova. Por isso `execute` também pode retornar `false` por troca de sessão, sem significar que a transação anterior reverteu.

## Decisões de projeto

| Decisão                                                                           | Motivo                                                                                                                              |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Separar carteira, contrato e sincronizador.                                       | Isola permissões/assinaturas, estado React e ciclo dos eventos. As páginas ficam responsáveis pela composição visual.               |
| Usar um reader público independente da carteira.                                  | Permite consultar dados sem conectar uma conta e evita recriar a assinatura ao trocar somente o endereço ativo.                     |
| Consultar apenas a parte afetada por cada aviso.                                  | Eventos sem parâmetros não transportam estado; `voting()` e `balanceOf()` fornecem valores absolutos, preservando os demais campos. |
| Fixar as consultas de cada atualização no mesmo bloco.                            | O bloco inclui o evento/recibo; partes não afetadas preservam seus valores anteriores.                                              |
| Usar `bigint` e manter o campo de quantidade como texto.                          | Preserva os inteiros de `uint256`; Turings têm `decimals() = 0`.                                                                    |
| Descobrir os codinomes em `validUsernames` e consultar seus endereços em `users`. | A lista vem da blockchain, sem depender de nomes ou quantidade de alunos fixados no frontend.                                       |
| Derivar permissões para a UI, com validação também no contrato.                   | Esconder um botão não impede uma chamada direta. Os guards Solidity definem a autorização efetiva.                                  |
| Compartilhar um estado entre ranking, métricas e status.                          | As atualizações parciais são publicadas no mesmo contexto React.                                                                    |
| Usar Sonner para operações e avisos persistentes para conexão/configuração.       | Confirmações podem desaparecer; problemas que exigem ação devem continuar visíveis.                                                 |
| Mostrar último estado conhecido quando há falha.                                  | Um problema de conexão não deve ser apresentado como saldo zero ou votação encerrada.                                               |

## Comportamento

- O frontend assina os logs do endereço do contrato via WebSocket, filtrando apenas `VotingChanged()` e `VoteCast()`. O indicador de tempo real só é ativado após o nó confirmar `eth_subscribe`; uma recusa ou ausência de confirmação gera um aviso de conexão. Não há polling do ranking nem do estado da votação.
- Um badge ao lado do logo informa “Votação ativa” ou “Votação encerrada” nas duas páginas. Ele usa o mesmo estado sincronizado pelos eventos do contrato; antes da leitura informa que está consultando e, se perder a sincronização, identifica o valor como última leitura.
- Após a leitura inicial, `VotingChanged()` atualiza apenas o status; `VoteCast()` atualiza os saldos e a ordenação do ranking, incluindo o bônus por 10 votos. Os saldos consultados substituem os anteriores, sem agregar valores de eventos. `Transfer` não é utilizado.
- Há atualização manual e ao voltar à aba. Se o WebSocket desconectar, a interface informa o erro; “Tentar novamente”, voltar à aba ou recuperar a conexão de rede reconectam e recuperam o estado atual.
- O fechamento do WebSocket durante F5/navegação não gera aviso de falha: `pagehide` marca a saída e cancela o aviso pendente. Uma tolerância de 300 ms cobre o fechamento que antecede esse evento; desconexões reais continuam sendo informadas. Se a página voltar pelo cache de navegação (`pageshow.persisted`), o provider é recriado para reinstalar a assinatura.
- As consultas de cada atualização parcial utilizam o mesmo bloco. Os saldos são `bigint`, sem conversão para ponto flutuante; as partes não afetadas permanecem no estado compartilhado.
- A ordenação é por saldo decrescente; empates recebem a mesma posição e são ordenados pelo codinome. O ranking e os totais consideram somente alunos.
- Os codinomes são consultados pela função explícita `validUsernames()`, que retorna `string[]` em uma única chamada no mesmo bloco usado para os demais dados. `readValidUsernames` remove duplicatas, sem enumerar índices nem depender de uma falha para descobrir o fim da lista. Um array vazio é aceito; falhas de consulta são propagadas para os avisos. Os endereços são obtidos de `users(username)`, inclusive após `updateUser`. Não há lista fixa de alunos no frontend.
- Voto e emissão usam o mesmo Select customizado shadcn/Base UI das contas da carteira, com navegação por teclado, indicação do item selecionado e exibição do codinome/endereço. A escolha é revalidada quando a conta ou a lista de alunos muda.
- O codinome da professora vem de `teacher()` e seu endereço de `users(teacherName)`. Esses dados identificam sua conta na carteira, nas permissões da interface e na exclusão dos formulários/ranking, sem nome fixo no frontend. O formulário de voto também exclui a carteira do próprio aluno.
- No voto, dois botões permitem escolher **1 TURING** ou **2 TURING**, com destaque e indicação acessível da opção selecionada; 1 é o padrão. A escolha da quantidade não envia a transação: o usuário ainda usa “Confirmar voto”. Na emissão, o campo de quantidade livre aceita inteiros positivos até o limite de `uint256`. O contrato tem `decimals() = 0`, portanto não se aplica `parseEther`.
- O badge da carteira contém um Select com todas as contas retornadas por `eth_accounts`. A seleção define o endereço ativo do app e o signer das transações; o cadastro, o saldo e as permissões acompanham essa escolha. A escolha é preservada ao recarregar enquanto a conta continuar autorizada pelo provider. Use “Reconectar” para solicitar acesso a mais contas na carteira.
- A troca de conta ou rede atualiza o cadastro e as permissões. Se o provider retirar a autorização da conta selecionada, o app passa para a primeira conta ainda disponível. Transações exibem solicitação de assinatura, espera de confirmação, hash e resultado; operações simultâneas ficam bloqueadas.
- Votos, emissões e abertura/encerramento da votação usam um único toast do Sonner por transação, no canto inferior direito, atualizado da assinatura até a confirmação na rede. Recusas da carteira, erros de validação e erros do contrato aparecem em toasts de erro. Os avisos dessas ações não são repetidos no topo da página; configuração, conexão e rede incorreta continuam com avisos persistentes. O estado atual da votação permanece visível no painel administrativo.
- Votos duplicados são tratados a partir da recusa do contrato, pois esse dado é privado e não possui getter. O formulário de voto é desabilitado quando a votação está encerrada; emissões continuam disponíveis para superusuários.
- Os controles administrativos de abertura e encerramento dependem da carteira, da rede, das permissões carregadas e de não haver uma transação em andamento. Uma falha de atualização ou o último estado exibido não bloqueiam esses controles. Após cada transação do app, o recibo solicita a parte afetada no mínimo no bloco confirmado, inclusive com WebSocket ativo. Uma consulta já atendida por evento naquele bloco não é repetida.

## Comandos de verificação

```sh
pnpm typecheck
pnpm build
```

Os comandos verificam os tipos e geram o build. As transações com carteira devem ser validadas na rede do seu deploy.
