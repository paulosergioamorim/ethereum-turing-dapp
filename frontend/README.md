# Frontend Turing

SPA em React, Vite, React Router, TypeScript, Tailwind e shadcn/ui, ligada ao contrato `contracts/Turing.sol` com ethers v6. Sem SSR.

- `/`: votação para usuários registrados e ranking.
- `/admin`: emissão de Turings e abertura/encerramento da votação, para a carteira de `owner()` ou da professora (`teacher()`).

## Executar

```sh
pnpm install
cp .env.example .env
pnpm dev
```

```dotenv
VITE_TURING_ADDRESS=0xSEU_ENDERECO_DO_CONTRATO
VITE_CHAIN_ID=31337
VITE_WS_RPC_URL=ws://127.0.0.1:8545
```

- O contrato deve expor `teacher()`, `validUsernames()`, `voting()` e os eventos `VotingChanged()` e `VoteCast()`, conforme a ABI do frontend.
- `VITE_WS_RPC_URL` habilita leitura e eventos em tempo real (o nó deve aceitar `eth_subscribe`). `VITE_RPC_URL` também aceita `ws(s)://`; se ambos existirem, o WS tem prioridade.
- Sem WebSocket, `VITE_RPC_URL` HTTP ou a carteira fazem a leitura inicial; as atualizações são manuais, ao voltar à aba ou após transação local, sem polling.
- `VITE_*` são públicas: sem chaves privadas. Reinicie o servidor ao editar o `.env`.
- Build: `pnpm build` (`dist/`) e `pnpm preview`. Use host estático com fallback para `index.html`; para subcaminho, defina `base` em `vite.config.ts`.
- A carteira precisa de saldo nativo para o gás.

## Mapa do código

| Arquivo                                             | Responsabilidade                                                            |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| `app/main.tsx`, `app/root.tsx`                      | Entrada, rotas, providers, navbar, avisos, Toaster e telas de erro/404.     |
| `app/components/EthereumContext.tsx`                | Carteira: contas autorizadas, conta ativa, mudanças de conta/rede.          |
| `app/components/TuringContext.tsx`                  | Escolha do reader, estado compartilhado, permissões e as ações do contrato. |
| `app/lib/turing-sync.ts`                            | Assinatura de logs, fila de atualizações e publicação de leituras.          |
| `app/lib/turing.ts`                                 | Configuração, ABI, leitura do contrato, ordenação e tradução de erros.      |
| `app/components/dashboard.tsx`, `voting-status.tsx` | Formulários, ranking, métricas, controles admin e status da votação.        |
| `app/routes/`, `app/components/ui/`, `app/app.css`  | Páginas, primitivos shadcn/Base UI e tema.                                  |

`EthereumProvider` envolve `TuringProvider`, ambos acima do `<Outlet />`, e compartilham estado entre as rotas.

## Sincronização por eventos

`VotingChanged()` e `VoteCast()` não têm parâmetros, então o frontend nunca soma valores nem alterna status localmente: relê os valores absolutos afetados.

```mermaid
flowchart TD
  A[Log recebido por WebSocket] --> B[onEvent identifica o evento]
  B --> C[VotingChanged: consultar voting]
  B --> D[VoteCast: consultar saldos]
  C --> E[Atualização parcial do estado]
  D --> E
  E --> F[setSnapshot] --> G[React renderiza]
```

1. `TuringContext` cria `synchronizeTuring` para o reader atual. Só o `WebSocketProvider` instala a assinatura.
2. `realtime` só é ativado após o nó confirmar `eth_subscribe` (prazo de 10 s apenas para esse handshake).
3. A carga inicial (`readSnapshot`) lê cadastro, professora, proprietário, saldos e `voting()` no mesmo bloco.
4. `VotingChanged()` agenda `voting()`; `VoteCast()` agenda os saldos. `Transfer` não é usado.
5. A fila reúne pedidos pendentes e consulta no mínimo o bloco do evento/recibo. O último bloco aplicado por parte evita leituras repetidas, e os valores lidos substituem os anteriores.
6. O sincronizador preserva os campos não afetados; falhas mantêm o último estado válido; `stop()` remove listeners.

Limites: emissões de outra carteira/aba e transferências ERC-20 não disparam atualização sem um `VoteCast()`. `updateUser` não emite evento, então mudanças de endereço exigem atualização completa (inicialização, reconexão, manual ou volta à aba).

### HTTP × WebSocket

| Gatilho                          | HTTP                                  | WebSocket                                     |
| -------------------------------- | ------------------------------------- | --------------------------------------------- |
| Carga inicial                    | Lê tudo.                              | Lê tudo e instala a assinatura.               |
| Ação do próprio app              | O recibo consulta só a parte afetada. | Evento ou recibo consulta só a parte afetada. |
| Transação de outra carteira/aba  | Aguarda leitura explícita.            | O evento consulta a parte afetada.            |
| Manual, volta à aba, rede online | Recupera dados/conexão.               | Recupera dados/conexão.                       |
| Polling periódico                | Não.                                  | Não.                                          |

## Estados principais

- **Carteira**: `wallet.accounts/address/chainId/provider`, `hasWallet`, `connecting`. O `localStorage` guarda só o endereço escolhido, usado apenas se ainda constar em `eth_accounts`.
- **Contrato**: `reader`, `snapshot` (inclui `teacherName`, `teacher`, `block`), `loading`/`refreshing`, `realtime`, `connectionError`/`error`, `username`/`isRegistered`/`isAdmin`, `readyToWrite`, `busy`/`inTransaction` (trava síncrona contra envio duplo), `session` (descarta resultados de sessões antigas) e `refreshRef`.
- **Fila** (`turing-sync.ts`): `pending` (`all`, `voting`, `balances`), `minimumBlock`, `running`, `votingBlock`/`balancesBlock`, `subscriptionTimer`.

## Fluxo de uma transação

1. O formulário chama `execute(action, name?, amount?)`.
2. Valida conexão, rede, permissões, aluno e quantidade.
3. Ativa a trava, desabilita controles e o Sonner pede a assinatura.
4. Antes de assinar, reconsulta `eth_accounts` e `eth_chainId`; `getSigner` usa a conta ativa.
5. Só um recibo com `status === 1` gera sucesso, sem atualização otimista; ele agenda a leitura da parte afetada.
6. Erros passam por `explainError` e substituem o toast; o formulário só é limpo em caso de sucesso na sessão atual.

Se a carteira mudar durante a espera, a transação enviada continua; `execute` pode retornar `false` por troca de sessão, sem significar reversão.

## Decisões de projeto

- Carteira, contrato e sincronizador separados: isolam permissões, estado React e ciclo de eventos.
- Reader público independente da carteira: lê sem conta e não recria a assinatura ao trocar de endereço.
- Consultar só a parte afetada, no mesmo bloco: eventos sem parâmetros não carregam estado.
- `bigint` e quantidade como texto: preservam `uint256`; `decimals() = 0`.
- Codinomes via `validUsernames()` e `users()`: sem lista fixa no frontend.
- Permissões na UI são só apoio visual; os guards Solidity decidem.
- Toasts para operações; avisos persistentes para conexão/configuração.
- Em falha, mostra o último estado conhecido, nunca saldo zero ou votação encerrada.

## Comportamento

- Badge “Votação ativa/encerrada” nas duas páginas, com indicação de consulta em andamento ou de última leitura.
- Ranking por saldo decrescente; empates dividem a posição e ordenam por codinome. Ranking e totais consideram só alunos (a professora é excluída; o formulário de voto também exclui o próprio votante).
- Voto: botões **1** ou **2 TURING** (padrão 1) e “Confirmar voto”. Emissão: inteiro positivo até o limite de `uint256`. Votos duplicados vêm da recusa do contrato; o voto é desabilitado com a votação encerrada, mas a emissão continua disponível aos administradores.
- O Select da carteira escolhe a conta ativa (e o signer), preservada ao recarregar enquanto autorizada. Se a autorização for retirada, usa a primeira conta disponível. “Reconectar” pede mais contas.
- Desconexões do WebSocket geram aviso com “Tentar novamente”; fechamentos por F5/navegação são ignorados (`pagehide`, tolerância de 300 ms) e `pageshow.persisted` recria o provider.
- Um único toast por transação (assinatura → espera → resultado); controles admin dependem de carteira, rede, permissões e de não haver transação em andamento.

## Verificação

```sh
pnpm typecheck
pnpm build
```

Transações com carteira devem ser validadas na rede do seu deploy.
