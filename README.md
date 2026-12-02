# Turing · DApp de votação de projetos finais

Aplicação descentralizada (DApp) desenvolvida para a disciplina **Blockchains and Smart Contracts**. A turma avalia os projetos finais por meio do token ERC-20 **Turing (TURING)**: cada voto credita 1 ou 2 Turings ao projeto escolhido, e o ranking é formado pelo saldo de Turings recebido por cada aluno/projeto.

O sistema é composto por:

- um contrato inteligente em Solidity, que concentra o cadastro da turma, as regras de votação, a emissão dos tokens e as permissões administrativas;
- uma interface web em React, conectada diretamente à blockchain pela carteira do usuário, sem backend próprio.

## Regras da votação

| Regra | Comportamento |
| --- | --- |
| Quem vota | Apenas endereços cadastrados na turma. |
| Quem recebe votos | Alunos cadastrados, exceto a própria carteira do votante e a professora. |
| Quantidade por voto | 1 ou 2 Turings, à escolha do votante. |
| Voto duplicado | Não é permitido votar mais de uma vez no mesmo aluno. |
| Bônus | A cada 10 votos realizados, o votante recebe 1 Turing de bônus. |
| Votação aberta | Definida no deploy e controlada pelos superusuários. |
| Emissão | O proprietário e a professora podem emitir Turings para qualquer aluno cadastrado. |
| Cadastro | O proprietário e a professora podem atualizar o endereço de um codinome existente. |

O voto **não debita** Turings do votante: ele emite novos Turings para o projeto escolhido. Assim, o saldo de cada aluno funciona como a pontuação do projeto — votos recebidos, eventuais emissões administrativas e bônus.

O contrato usa `decimals() = 0`, portanto os saldos são inteiros e não devem ser convertidos com `parseEther`. O token segue o padrão ERC-20 da OpenZeppelin, com nome `Turing` e símbolo `TURING`.

## Contrato inteligente

O contrato principal está em [`contracts/Turing.sol`](contracts/Turing.sol). Ele define:

| Função | Acesso | Descrição |
| --- | --- | --- |
| `vote(username, turings)` | Aluno cadastrado | Credita 1 ou 2 Turings ao aluno e valida voto único, voto em si mesmo e voto na professora. |
| `issueToken(username, turings)` | Proprietário ou professora | Emite Turings para um aluno cadastrado. |
| `votingOn()` / `votingOff()` | Proprietário ou professora | Abre ou encerra a votação e emite `VotingChanged()`. |
| `updateUser(username, addr)` | Proprietário ou professora | Atualiza o endereço de um codinome já existente. |
| `validUsernames()` | Público | Retorna todos os codinomes cadastrados. |
| `users(username)` / `addresses(addr)` | Público | Relacionam codinomes e endereços. |
| `voting()` | Público | Informa se a votação está aberta. |
| `owner()` / `teacher()` | Público | Retornam o proprietário e o codinome da professora. |

Eventos:

- `VotingChanged()`: emitido na abertura ou no encerramento da votação;
- `VoteCast()`: emitido após cada voto confirmado.

Erros personalizados: `Forbidden`, `Unauthorized`, `InvalidTuringQuantity`, `VotingHasClosed`, `DuplicatedVote`, `SelfVote` e `VoteForTeacher`.

O construtor define `owner` como a conta que faz o deploy, cadastra a professora (`roberta`) e 19 codinomes de exemplo associados a contas de desenvolvimento do Hardhat, além de iniciar a votação aberta. A lista de alunos vem da blockchain por `validUsernames()`; o frontend não mantém uma lista fixa. Para uma turma real, revise os cadastros do construtor antes do deploy; depois dele, `updateUser` só altera o endereço de codinomes já existentes.

## Estrutura do projeto

```text
.
├── contracts/
│   ├── Turing.sol          # Contrato ERC-20 e regras da votação
│   └── Turing.t.sol        # Testes Solidity (forge-std)
├── ignition/
│   └── modules/Turing.ts   # Módulo de deploy com Hardhat Ignition
├── frontend/               # DApp SPA em React + Vite + React Router
│   ├── app/
│   │   ├── components/     # Ranking, formulários, carteira e estado do contrato
│   │   ├── hooks/          # Sessão da carteira, transporte RPC e transações
│   │   ├── lib/            # ABI, leitura do contrato, sincronização e erros
│   │   └── routes/         # Páginas / e /admin
│   ├── tests/              # Testes Vitest
│   └── README.md           # Detalhes da interface e da sincronização por eventos
├── hardhat.config.ts       # Redes, compilador e plugins do Hardhat
└── package.json
```

## Tecnologias

| Camada | Tecnologias |
| --- | --- |
| Contrato | Solidity, OpenZeppelin Contracts, Hardhat 3 e Hardhat Ignition |
| Testes do contrato | Testes Solidity compatíveis com Foundry (`forge-std`) executados pelo Hardhat |
| Frontend | React 19, React Router 8, TypeScript, Vite (SPA), Tailwind CSS 4, shadcn/Base UI e ethers v6 |
| Qualidade | Vitest, Testing Library, TypeScript e build estático do Vite |

## Interface web

A interface possui duas páginas:

- **`/` — votação e ranking:** qualquer pessoa pode acompanhar o ranking; para votar, é necessário conectar uma carteira cadastrada. A página mostra o status da votação, métricas da turma e o formulário de voto com 1 ou 2 Turings.
- **`/admin` — gestão:** disponível para o proprietário do contrato ou para a carteira da professora. Permite emitir Turings, abrir/encerrar a votação e acompanhar o ranking.

A carteira pode conter várias contas; a interface permite escolher qual endereço está ativo. Cadastro, saldo e permissões acompanham a conta selecionada. A rede da carteira precisa corresponder ao `chainId` configurado.

Com um RPC configurado, o frontend lê o contrato sem exigir carteira e escuta os eventos `VotingChanged()` e `VoteCast()` via WebSocket para atualizar o ranking em tempo real. Sem WebSocket, usa leitura HTTP ou a carteira na rede correta, com atualização manual/ao voltar à aba. A interface nunca aplica votos de forma otimista: o estado exibido vem de novas leituras após o recibo ou o evento confirmado.

Os detalhes de configuração, sincronização, estados e decisões de projeto estão em [`frontend/README.md`](frontend/README.md).

## Requisitos

- Node.js 22.22 ou superior;
- pnpm (recomendado) ou npm, distribuído com o Node.js;
- uma carteira Ethereum, como MetaMask, para votar e executar ações administrativas;
- uma rede Ethereum acessível: Hardhat local, Sepolia ou outra rede compatível.

> **Sem pnpm?** Use `npm`, que já acompanha o Node.js, e `npx` para executar os binários do Hardhat. Neste README, `pnpm`/`pnpm exec` correspondem a `npm`/`npx`, e `pnpm <script>` corresponde a `npm run <script>`.

## Instalação e testes do contrato

Na raiz do projeto, escolha uma das opções:

```sh
# Com pnpm
pnpm install
pnpm exec hardhat test solidity

# Com npm
npm install
npx hardhat test solidity
```

Outros comandos úteis:

```sh
# Com pnpm
pnpm exec hardhat compile
pnpm exec hardhat test

# Com npm
npx hardhat compile
npx hardhat test
```

## Deploy do contrato

O módulo de deploy está em [`ignition/modules/Turing.ts`](ignition/modules/Turing.ts).

### Rede local

Em um terminal, inicie o nó local:

```sh
# Com pnpm
pnpm exec hardhat node

# Com npm
npx hardhat node
```

Em outro terminal, faça o deploy:

```sh
# Com pnpm
pnpm exec hardhat ignition deploy ignition/modules/Turing.ts --network localhost

# Com npm
npx hardhat ignition deploy ignition/modules/Turing.ts --network localhost
```

O endereço implantado é exibido ao final e também fica registrado em `ignition/deployments/chain-31337/deployed_addresses.json`.

### Sepolia

Configure a URL do RPC e a chave privada da conta que fará o deploy:

```sh
# Com pnpm
pnpm exec hardhat keystore set SEPOLIA_RPC_URL
pnpm exec hardhat keystore set SEPOLIA_PRIVATE_KEY
pnpm exec hardhat ignition deploy ignition/modules/Turing.ts --network sepolia

# Com npm
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
npx hardhat ignition deploy ignition/modules/Turing.ts --network sepolia
```

O resultado fica em `ignition/deployments/chain-11155111/`. Use a conta de deploy como proprietário do contrato; ela poderá executar as ações administrativas na página `/admin`.

## Executando o frontend

Na pasta `frontend`, escolha uma das opções de instalação:

```sh
cd frontend

# Com pnpm
pnpm install
cp .env.example .env

# Com npm
npm install
cp .env.example .env
```

Preencha o `.env` com os dados do deploy:

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `VITE_TURING_ADDRESS` | Sim | Endereço do contrato `Turing` implantado. |
| `VITE_CHAIN_ID` | Sim | ID da rede do deploy. Ex.: `31337` (local) ou `11155111` (Sepolia). |
| `VITE_WS_RPC_URL` | Recomendada | Endpoint `ws://` ou `wss://` para receber eventos sem polling. |
| `VITE_RPC_URL` | Não | RPC HTTP para leitura; também aceita `ws://`/`wss://`. |

Exemplo para uma rede local:

```dotenv
VITE_TURING_ADDRESS=<SEU_ENDERECO_DO_CONTRATO>
VITE_CHAIN_ID=31337
VITE_WS_RPC_URL=ws://127.0.0.1:8545
```

Todas as variáveis `VITE_*` são públicas e ficam embutidas no bundle. Nunca coloque chaves privadas nelas. Reinicie o servidor após alterar o `.env`.

```sh
# Com pnpm
pnpm dev

# Com npm
npm run dev
```

Abra o endereço indicado pelo Vite e conecte uma carteira. Para votar, use uma conta cadastrada na turma; para as ações administrativas, use a conta proprietária ou a conta da professora. A carteira precisa ter saldo na moeda nativa da rede para pagar o gás.

### Testes e build do frontend

```sh
# Com pnpm
pnpm test
pnpm typecheck
pnpm build

# Com npm
npm test
npm run typecheck
npm run build
```

O build gera a SPA estática em `frontend/dist/`; `pnpm preview` serve esse resultado localmente. Em produção, publique o `dist/` em qualquer host estático configurado com fallback para `index.html`, para que `/admin` funcione ao recarregar a página.

## Segurança e limitações

- O projeto tem finalidade acadêmica e não passou por auditoria de segurança.
- Toda a autorização efetiva está no contrato. A interface esconde ou desabilita controles apenas como apoio visual; chamadas diretas ao contrato continuam sujeitas às mesmas regras.
- Não há backend nem banco de dados off-chain: cadastros, saldos, status da votação e histórico de eventos vêm da blockchain.
- A lista de alunos é definida no deploy. `updateUser` altera apenas codinomes existentes; para incluir novos alunos é necessário atualizar o construtor e reimplantar o contrato ou estender sua implementação.
- O contrato não expõe um getter com o histórico individual de votos; a interface também não mantém esse histórico. A duplicidade é impedida on-chain e os eventos `VoteCast()` não identificam o votante nem o aluno escolhido.
- Os eventos não carregam parâmetros; após cada aviso, a interface consulta novamente os valores absolutos de status ou saldos.

## Documentação relacionada

- [`contracts/Turing.sol`](contracts/Turing.sol) — implementação e regras do contrato;
- [`contracts/Turing.t.sol`](contracts/Turing.t.sol) — testes da votação e das permissões;
- [`frontend/README.md`](frontend/README.md) — arquitetura da interface, sincronização por eventos e variáveis de ambiente;
- [`frontend/.env.example`](frontend/.env.example) — modelo de configuração do frontend.
