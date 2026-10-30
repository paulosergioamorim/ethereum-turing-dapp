import type { Route } from "./+types/admin";
import {
  AdminGuard,
  PageHeading,
  ParticipationNotice,
  Ranking,
  Stats,
  TuringForm,
  VotingControls,
} from "~/components/dashboard";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Turing · Administração" },
    {
      name: "description",
      content: "Emita Turings e gerencie a votação da turma.",
    },
  ];
}

// AdminGuard controla a apresentação; as mesmas ações também são validadas por
// execute e pelo contrato. Reutilizar TuringForm evita divergir regras entre páginas.
export default function Admin() {
  return (
    <AdminGuard>
      <div className="space-y-7">
        <PageHeading admin />
        <Stats />
        <ParticipationNotice />
        <VotingControls />
        <div className="grid items-start gap-6 md:grid-cols-2">
          <TuringForm mode="vote" />
          <TuringForm mode="issueToken" />
        </div>
        <Ranking />
      </div>
    </AdminGuard>
  );
}
