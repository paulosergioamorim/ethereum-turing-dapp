# Turing · DApp de votação de projetos finais

DApp da disciplina **Blockchains and Smart Contracts**. A turma avalia os projetos finais pelo token ERC-20 **Turing (TURING)**: cada voto credita 1 ou 2 Turings ao projeto escolhido, e o ranking é o saldo de cada aluno.

- **Contrato** em Solidity: cadastro da turma, regras de votação, emissão e permissões.
- **Interface** em React, ligada à blockchain pela carteira do usuário, sem backend.

## Regras da votação

| Regra | Comportamento |
| --- | --- |
| Quem vota | Apenas endereços cadastrados na turma. |
| Quem recebe | Alunos cadastrados, exceto o próprio votante e a professora. |
| Quantidade | 1 ou 2 Turings por voto. |
| Voto duplicado | Proibido votar duas vezes no mesmo aluno. |
| Bônus | A cada 10 votos, o votante recebe 1 Turing. |
| Votação | Aberta no deploy; controlada pelo proprietário e pela professora. |
| Emissão e cadastro | Proprietário e professora emitem Turings e atualizam o endereço de um codinome existente. |

O voto **não debita** o votante: ele emite novos Turings ao projeto. O contrato usa `decimals() = 0` (saldos inteiros, sem `parseEther`).

## Contrato

[`contracts/Turing.sol`](contracts/Turing.sol):

| Função | Acesso | Descrição |
| --- | --- | --- |
| `vote(username, turings)` | Aluno | Credita Turings; valida voto único, em si mesmo e na professora. |
| `issueToken(username, turings)` | Proprietário/professora | Emite Turings a um aluno. |
| `votingOn()` / `votingOff()` | Proprietário/professora | Abre/encerra a votação (`VotingChanged()`). |
| `updateUser(username, addr)` | Proprietário/professora | Troca o endereço de um codinome existente e transfere o saldo atual de Turings ao novo endereço. Reverte com `AddressAlreadyTaken` se o endereço for zero ou já pertencer a outro codinome. |
| `validUsernames()`, `users()`, `addresses()`, `voting()`, `owner()`, `teacher()` | Público | Consultas. |

Eventos: `VotingChanged()` e `VoteCast()`. Erros: `Forbidden`, `Unauthorized`, `InvalidTuringQuantity`, `VotingHasClosed`, `DuplicatedVote`, `AddressAlreadyTaken`, `SelfVote`, `VoteForTeacher`.

O construtor define o deployer como `owner`, cadastra a professora (`roberta`) e 19 codinomes de exemplo (contas do Hardhat) e abre a votação. Para uma turma real, revise os cadastros antes do deploy.

## Estrutura

```text
contracts/    Turing.sol e testes Solidity (Turing.t.sol)
ignition/     Módulo de deploy (modules/Turing.ts)
frontend/     SPA React + Vite (detalhes em frontend/README.md)
hardhat.config.ts
```

Tecnologias: Solidity, OpenZeppelin, Hardhat 3 + Ignition; React 19, React Router, TypeScript, Vite, Tailwind 4, shadcn/Base UI, ethers v6; Vitest.

## Interface

- **`/`**: ranking público; para votar, conecte uma carteira cadastrada.
- **`/admin`**: proprietário ou professora emitem Turings e abrem/encerram a votação.

Com RPC configurado, o frontend lê sem carteira e atualiza o ranking por eventos via WebSocket; sem ele, usa HTTP ou a carteira, com atualização manual. Nunca há atualização otimista. Mais detalhes em [`frontend/README.md`](frontend/README.md).

## Requisitos

Node.js 22.22+, pnpm (ou npm/npx: troque `pnpm exec` por `npx` e `pnpm <script>` por `npm run <script>`), uma carteira como MetaMask e uma rede (Hardhat local, Sepolia etc.).

## Contrato: instalar, testar e implantar

```sh
pnpm install
pnpm exec hardhat test solidity
```

**Rede local** (dois terminais):

```sh
pnpm exec hardhat node
pnpm exec hardhat ignition deploy ignition/modules/Turing.ts --network localhost
```

O endereço fica em `ignition/deployments/chain-31337/deployed_addresses.json`.

**Sepolia:**

```sh
pnpm exec hardhat keystore set SEPOLIA_RPC_URL
pnpm exec hardhat keystore set SEPOLIA_PRIVATE_KEY
pnpm exec hardhat ignition deploy ignition/modules/Turing.ts --network sepolia
```

A conta de deploy é a proprietária e acessa `/admin`.

## Frontend

```sh
cd frontend
pnpm install
cp .env.example .env
pnpm dev
```

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `VITE_TURING_ADDRESS` | Sim | Endereço do contrato implantado. |
| `VITE_CHAIN_ID` | Sim | ID da rede (`31337` local, `11155111` Sepolia). |
| `VITE_WS_RPC_URL` | Recomendada | `ws://`/`wss://` para receber eventos. |
| `VITE_RPC_URL` | Não | RPC HTTP (ou WS) para leitura. |

Exemplo local: `VITE_TURING_ADDRESS=<endereço>`, `VITE_CHAIN_ID=31337`, `VITE_WS_RPC_URL=ws://127.0.0.1:8545`.

As variáveis `VITE_*` são públicas: nunca coloque chaves privadas nelas. Reinicie o servidor após editar o `.env`. A carteira precisa de saldo nativo para o gás.

Testes e build: `pnpm test`, `pnpm typecheck`, `pnpm build` (gera `frontend/dist/`; use um host estático com fallback para `index.html`, para `/admin` funcionar ao recarregar).

## Segurança e limitações

- Projeto acadêmico, sem auditoria.
- A autorização real está no contrato; a interface apenas esconde controles.
- Sem backend: cadastros, saldos e status vêm da blockchain.
- A lista de alunos é fixada no construtor; `updateUser` só altera codinomes existentes; o histórico de votos é vinculado ao codinome, então continua válido após a troca de endereço.
- Não há getter do histórico de votos, e os eventos não têm parâmetros: a interface relê os valores absolutos após cada aviso.
