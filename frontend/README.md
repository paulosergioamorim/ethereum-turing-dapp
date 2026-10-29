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
VITE_RPC_URL=http://127.0.0.1:8545
```

Substitua o endereço de exemplo por um endereço Ethereum válido. O ID `31337` e o RPC acima são exemplos para uma blockchain Hardhat local. Para outra rede, utilize os dados do seu deploy.

`VITE_RPC_URL` é opcional. Quando informado, permite consultar o ranking sem carteira instalada. Sem ele, as leituras utilizam a carteira do navegador, na rede configurada. Todas as variáveis `VITE_*` são públicas; não coloque chaves privadas nelas.

```sh
pnpm dev
```

Abra o endereço indicado pelo Vite e conecte uma carteira Ethereum, como a MetaMask. Para votar ou emitir Turings, use uma conta registrada no contrato e com saldo na moeda nativa para pagar o gás. Reinicie o servidor após alterar `.env`. Na publicação, configure as variáveis antes de gerar o build.

## Comportamento

- O frontend não modifica o contrato e não depende de eventos.
- O ranking consulta `users()` e `balanceOf()` a cada 15 segundos, ao voltar para a aba e após a confirmação de uma transação. Há também atualização manual.
- As leituras de uma atualização utilizam o mesmo bloco. Os valores são `bigint`, sem conversão para ponto flutuante.
- A ordenação é por saldo decrescente; empates recebem a mesma posição e são ordenados pelo codinome. O ranking e os totais consideram somente alunos.
- Os codinomes `nome1` a `nome19` estão em `app/lib/turing.ts`, conforme o construtor atual. Os endereços são consultados no contrato, inclusive após `updateUser`. Como o mapping não é enumerável, ajuste `STUDENT_NAMES` caso a lista de codinomes mude.
- A professora é excluída de ambos os seletores. O formulário de voto também exclui a carteira do próprio aluno.
- A interface exige quantidades inteiras positivas: 1 ou 2 Turings por voto e valores positivos até o limite de `uint256` para emissão. O contrato tem `decimals() = 0`, portanto não se aplica `parseEther`.
- A troca de conta ou rede atualiza o cadastro e as permissões. Transações exibem solicitação de assinatura, espera de confirmação, hash e resultado; operações simultâneas ficam bloqueadas.
- Votos duplicados e votação encerrada são tratados a partir da recusa do contrato, pois esses dados são privados e não possuem getters.

## Particularidades do contrato atual

`voting` é privado e não possui getter. A interface não presume que a votação esteja aberta: mostra somente a última abertura ou encerramento confirmado nesta sessão, sem afirmar que esse ainda é o estado atual.

`issueToken` usa `authGuard`, mas não `adminGuard`. Sua exibição é restrita aos superusuários no frontend, como solicitado; qualquer usuário registrado ainda pode chamar a função diretamente no contrato. A interface não substitui autorização em Solidity.

Ser proprietário não implica estar registrado. Uma carteira proprietária sem codinome pode abrir e encerrar a votação, mas o contrato recusa votos e emissões dessa carteira pelo `authGuard`; por isso os dois formulários ficam desabilitados nesse caso. O cadastro precisa ser feito previamente no contrato, fora destas duas páginas.

## Comandos de verificação

```sh
pnpm typecheck
pnpm build
```

Os comandos verificam os tipos e geram o build. As transações com carteira devem ser validadas na rede do seu deploy.
