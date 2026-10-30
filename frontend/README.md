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

## Comportamento

- O frontend assina `VotingChanged`, `TuringsEmitted` e `Transfer` via WebSocket. Não há polling do ranking nem do estado da votação.
- Após a leitura inicial, eventos de qualquer carteira atualizam o ranking e o estado da votação, incluindo o bônus por 10 votos e transferências ERC-20. Eventos recebidos durante uma leitura ficam pendentes para outra leitura, sem perder o bloco mais recente.
- Há atualização manual e ao voltar à aba. Se o WebSocket desconectar, a interface informa o erro; “Tentar novamente”, voltar à aba ou recuperar a conexão de rede reconectam e recuperam o estado atual.
- As leituras de uma atualização utilizam o mesmo bloco. Os valores são `bigint`, sem conversão para ponto flutuante.
- A ordenação é por saldo decrescente; empates recebem a mesma posição e são ordenados pelo codinome. O ranking e os totais consideram somente alunos.
- Os codinomes `nome1` a `nome19` estão em `app/lib/turing.ts`, conforme o construtor atual. Os endereços são consultados no contrato, inclusive após `updateUser`. Como o mapping não é enumerável, ajuste `STUDENT_NAMES` caso a lista de codinomes mude.
- A professora é excluída de ambos os seletores. O formulário de voto também exclui a carteira do próprio aluno.
- A interface exige quantidades inteiras positivas: 1 ou 2 Turings por voto e valores positivos até o limite de `uint256` para emissão. O contrato tem `decimals() = 0`, portanto não se aplica `parseEther`.
- A troca de conta ou rede atualiza o cadastro e as permissões. Transações exibem solicitação de assinatura, espera de confirmação, hash e resultado; operações simultâneas ficam bloqueadas.
- Votos duplicados são tratados a partir da recusa do contrato, pois esse dado é privado e não possui getter. O formulário de voto é desabilitado quando a votação está encerrada; emissões continuam disponíveis para superusuários.
- Os controles administrativos de abertura e encerramento dependem da carteira, da rede, das permissões carregadas e de não haver uma transação em andamento. Uma falha de atualização ou o último estado exibido não bloqueiam esses controles. Sem WebSocket, a atualização após uma transação consulta pelo menos o bloco confirmado no recibo.

## Particularidades do contrato atual

`voting` é privado e não possui getter. A interface recupera o último `VotingChanged` até o bloco consultado e acompanha os novos eventos. Sem eventos anteriores, considera o estado aberto definido pelo construtor. O endpoint deve permitir consultar o histórico de eventos do contrato.

`issueToken`, `votingOn` e `votingOff` usam `adminGuard`: somente o proprietário e a professora podem executá-los.

Ser proprietário não implica estar registrado. Uma carteira proprietária sem codinome pode emitir Turings e abrir e encerrar a votação; para votar, precisa estar cadastrada. O cadastro é feito previamente no contrato, fora destas duas páginas. `updateUser` não emite eventos; alterações isoladas no cadastro aparecem na próxima atualização manual ou em outro evento observado.

## Comandos de verificação

```sh
pnpm typecheck
pnpm build
```

Os comandos verificam os tipos e geram o build. As transações com carteira devem ser validadas na rede do seu deploy.
