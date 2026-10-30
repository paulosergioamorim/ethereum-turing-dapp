import { sortByName } from "~/lib/natural-order";
/** Componentes das duas páginas. Consomem contextos, sem abrir assinaturas próprias. */
import { ArrowRight, Coins, HandCoins, LoaderCircle, Vote } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useEthereum } from "~/components/EthereumContext";
import { useTuring } from "~/components/TuringContext";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { sameAddress, shortAddress, type Student } from "~/lib/turing";
type FormState = ReturnType<typeof useTuring>;
type FieldProps = {
  id: string;
  vote: boolean;
  disabled: boolean;
};
/** Mesmo formulário para voto/emissão; mode escolhe regras e método de execute. */
export function TuringForm({ mode }: { mode: "vote" | "issueToken" }) {
  // IDs não colidem quando os dois formulários aparecem juntos no painel administrativo.
  const id = useId();
  const { address } = useEthereum();
  const { snapshot, readyToWrite, isRegistered, isAdmin, busy, execute } =
    useTuring();
  // name é o codinome enviado ao contrato; quantity é "1"/"2" no voto e texto livre
  // na emissão. A conversão em bigint fica em parseQuantity, preservando uint256.
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const vote = mode === "vote";
  // A professora já foi excluída em readSnapshot; para voto, exclui também o próprio aluno.
  const students = sortByName(
    (snapshot?.students ?? []).filter(
      (s) => !vote || !sameAddress(s.address, address),
    ),
  );
  // O Select usa o codinome como valor, conforme os argumentos de vote/issueToken.
  // A origem dos itens é o snapshot carregado de validUsernames no contrato.
  const studentOptions = students.map((student) => ({
    value: student.name,
    label: student.name,
  }));
  // Uma troca de conta/cadastro pode invalidar a seleção anterior sem remontar o formulário.
  const validName = students.some((s) => s.name === name) ? name : "";
  const disabled =
    !readyToWrite ||
    (vote ? !isRegistered || !snapshot?.votingEnabled : !isAdmin) ||
    busy;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Mantém os campos em caso de recusa/erro; limpa só na confirmação da sessão atual.
    if (await execute(mode, validName, quantity)) {
      setName("");
      setQuantity("1");
    }
  }
  return (
    <Card className="h-fit overflow-hidden">
      <FormHeading vote={vote} />
      <CardContent className="pt-5">
        <form onSubmit={submit} className="space-y-5">
          <fieldset
            disabled={disabled}
            className="space-y-5 disabled:opacity-60"
          >
            <StudentField
              id={id}
              students={students}
              snapshot={snapshot}
              validName={validName}
              disabled={disabled}
              setName={setName}
              vote={vote}
              studentOptions={studentOptions}
            />
            <QuantityField
              id={id}
              vote={vote}
              quantity={quantity}
              setQuantity={setQuantity}
              disabled={disabled}
            />
            <SubmitButton
              vote={vote}
              busy={busy}
              disabled={disabled || !validName || !quantity}
            />
          </fieldset>
        </form>
        <FormFeedback
          vote={vote}
          snapshot={snapshot}
          readyToWrite={readyToWrite}
          isRegistered={isRegistered}
        />
      </CardContent>
    </Card>
  );
}
function FormHeading({ vote }: { vote: boolean }) {
  return (
    <CardHeader className="gap-3 border-b pb-5">
      <span
        className={`flex size-10 items-center justify-center rounded-xl ${vote ? "bg-secondary text-primary" : "bg-orange-50 text-orange-700"}`}
      >
        {vote ? <Vote className="size-5" /> : <HandCoins className="size-5" />}
      </span>
      <div>
        <CardTitle className="text-lg">
          {vote ? "Dê seu voto" : "Emitir Turings"}
        </CardTitle>
        <CardDescription className="mt-2 leading-relaxed">
          {vote
            ? "Escolha um colega e vote na proposta de projeto dele."
            : "Adicione Turings ao saldo de um aluno da turma."}
        </CardDescription>
      </div>
    </CardHeader>
  );
}
function StudentField({
  id,
  students,
  snapshot,
  validName,
  disabled,
  setName,
  vote,
  studentOptions,
}: FieldProps & {
  students: Student[];
  snapshot: FormState["snapshot"];
  validName: string;
  setName: (value: string) => void;
  studentOptions: {
    value: string;
    label: string;
  }[];
}) {
  return (
    <div className="space-y-2">
      <Label id={`${id}-student-label`} htmlFor={`${id}-student`}>
        Usuário do aluno
      </Label>
      <Select<string>
        name="username"
        required
        value={validName || null}
        items={studentOptions}
        disabled={disabled || students.length === 0}
        onValueChange={(value) => setName(value ?? "")}
      >
        <SelectTrigger
          id={`${id}-student`}
          aria-labelledby={`${id}-student-label`}
          aria-describedby={`${id}-student-help`}
          className="w-full data-[size=default]:h-11"
        >
          <SelectValue
            placeholder={
              snapshot
                ? students.length > 0
                  ? "Selecione um aluno"
                  : "Nenhum aluno disponível"
                : "Aguardando a leitura dos alunos…"
            }
          />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectGroup>
            <SelectLabel>Alunos cadastrados</SelectLabel>
            {students.map((student) => (
              <SelectItem
                key={student.name}
                value={student.name}
                label={student.name}
                title={student.address}
              >
                <span className="font-medium">{student.name}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {shortAddress(student.address)}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <p id={`${id}-student-help`} className="text-xs text-muted-foreground">
        {vote
          ? "Selecione o autor da proposta de projeto. Você e a professora não aparecem nesta lista."
          : "Apenas alunos. A professora não aparece nesta lista."}
      </p>
    </div>
  );
}
function QuantityField({
  id,
  vote,
  quantity,
  setQuantity,
  disabled,
}: FieldProps & {
  quantity: string;
  setQuantity: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label
        id={`${id}-quantity-label`}
        htmlFor={vote ? undefined : `${id}-quantity`}
      >
        Quantidade de Turings
      </Label>
      {vote ? (
        <div
          role="group"
          aria-labelledby={`${id}-quantity-label`}
          aria-describedby={`${id}-quantity-help`}
          className="grid grid-cols-2 gap-3"
        >
          {["1", "2"].map((value) => (
            <Button
              key={value}
              type="button"
              variant={quantity === value ? "default" : "outline"}
              aria-pressed={quantity === value}
              disabled={disabled}
              onClick={() => setQuantity(value)}
              className="h-12 gap-2 text-base"
            >
              <Coins aria-hidden="true" />
              {value} TURING
            </Button>
          ))}
        </div>
      ) : (
        <div className="relative">
          <Input
            id={`${id}-quantity`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]+"
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            aria-describedby={`${id}-quantity-help`}
            className="h-11 pr-20"
          />
          <span className="pointer-events-none absolute right-3 top-3 text-xs font-semibold text-muted-foreground">
            TURING
          </span>
        </div>
      )}
      <p id={`${id}-quantity-help`} className="text-xs text-muted-foreground">
        {vote
          ? "Escolha quantos Turings deseja distribuir neste voto."
          : "Informe um valor inteiro maior que zero."}
      </p>
    </div>
  );
}
function FormFeedback({
  vote,
  snapshot,
  readyToWrite,
  isRegistered,
}: {
  vote: boolean;
  snapshot: FormState["snapshot"];
  readyToWrite: boolean;
  isRegistered: boolean;
}) {
  return (
    <>
      <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
        {vote && snapshot && !snapshot.votingEnabled
          ? "A votação está encerrada. Aguarde a reabertura por um superusuário."
          : !readyToWrite || (vote && !isRegistered)
            ? vote
              ? "Conecte uma carteira cadastrada na rede do contrato."
              : "Conecte a carteira do proprietário ou da professora na rede do contrato."
            : "Você confirmará esta transação na sua carteira."}
      </p>
      {vote && (
        <div className="mt-5 rounded-xl bg-muted/65 p-4 text-xs leading-relaxed text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">
            Um voto faz a diferença.
          </p>
          Você pode votar uma vez na proposta de projeto de cada colega. A cada
          10 votos, o contrato concede 1 Turing de bônus a você.
        </div>
      )}
    </>
  );
}
function SubmitButton({
  vote,
  busy,
  disabled,
}: {
  vote: boolean;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <Button type="submit" disabled={disabled} className="h-11 w-full">
      {busy ? (
        <LoaderCircle className="animate-spin" />
      ) : vote ? (
        <Vote />
      ) : (
        <HandCoins />
      )}
      {busy
        ? "Transação em andamento…"
        : vote
          ? "Confirmar voto"
          : "Emitir Turings"}
      {!busy && <ArrowRight className="ml-auto" />}
    </Button>
  );
}
