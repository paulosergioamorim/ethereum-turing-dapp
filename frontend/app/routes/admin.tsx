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
