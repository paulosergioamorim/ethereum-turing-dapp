import type { Route } from "./+types/home";
import {
  PageHeading,
  ParticipationNotice,
  Ranking,
  Stats,
  TuringForm,
} from "~/components/dashboard";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Turing · Votação de projetos" },
    {
      name: "description",
      content:
        "Vote nas propostas de projetos dos alunos com Turings e acompanhe o ranking da turma.",
    },
  ];
}

// A página só compõe componentes: conexões e estado são compartilhados pelo root.
export default function Home() {
  return (
    <div className="space-y-7">
      <PageHeading />
      <Stats />
      <ParticipationNotice />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.5fr)]">
        <TuringForm mode="vote" />
        <Ranking />
      </div>
    </div>
  );
}
