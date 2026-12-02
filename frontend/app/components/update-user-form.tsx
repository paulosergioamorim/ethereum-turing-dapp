import { ArrowRight, LoaderCircle, UserCog } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useTuring } from "~/components/TuringContext";
import { StudentField } from "~/components/turing-form";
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
import { sortByName } from "~/lib/natural-order";

/** Troca a carteira de um aluno; o contrato move o saldo e invalida o endereço antigo. */
export function UpdateUserForm() {
  const id = useId();
  const { snapshot, readyToWrite, isAdmin, busy, execute } = useTuring();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const students = sortByName(snapshot?.students ?? []);
  const studentOptions = students.map((s) => ({
    value: s.name,
    label: s.name,
  }));
  const validName = students.some((s) => s.name === name) ? name : "";
  const disabled = !readyToWrite || !isAdmin || busy;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await execute("updateUser", validName, address.trim())) {
      setName("");
      setAddress("");
    }
  }

  return (
    <Card className="h-fit overflow-hidden">
      <CardHeader className="gap-3 border-b pb-5">
        <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
          <UserCog className="size-5" />
        </span>
        <div>
          <CardTitle className="text-lg">Atualizar endereço</CardTitle>
          <CardDescription className="mt-2 leading-relaxed">
            Associe um aluno a uma nova carteira. O saldo é transferido e o
            endereço antigo perde o acesso. O histórico de votos é mantido.
          </CardDescription>
        </div>
      </CardHeader>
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
              vote={false}
              studentOptions={studentOptions}
            />
            <div className="space-y-2">
              <Label htmlFor={`${id}-address`}>Novo endereço</Label>
              <Input
                id={`${id}-address`}
                type="text"
                required
                spellCheck={false}
                autoComplete="off"
                placeholder="0x…"
                pattern="\s*0x[0-9a-fA-F]{40}\s*"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-11 font-mono text-sm"
              />
            </div>
            <Button
              type="submit"
              disabled={disabled || !validName || !address.trim()}
              className="h-11 w-full"
            >
              {busy ? <LoaderCircle className="animate-spin" /> : <UserCog />}
              {busy ? "Transação em andamento…" : "Atualizar endereço"}
              {!busy && <ArrowRight className="ml-auto" />}
            </Button>
          </fieldset>
        </form>
        <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
          {!readyToWrite || !isAdmin
            ? "Conecte a carteira do proprietário ou da professora na rede do contrato."
            : "Você confirmará esta transação na sua carteira."}
        </p>
      </CardContent>
    </Card>
  );
}
