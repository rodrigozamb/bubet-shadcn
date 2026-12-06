"use client";

import { useContext, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  LoaderCircle,
  Share2,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { toBlob } from "html-to-image";
import { Header } from "@/components/Header";
import {
  Carousel,
  CarouselApi,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import { Button } from "@/components/ui/button";
import { AuthContext } from "@/context/AuthContext";
import AvatarIcon from "@/components/AvatarIcon";
import { api } from "@/services/api";

type RetrospectiveData = {
  year: number;
  card1?: {
    totalBets: number;
    totalPoints: number;
    topTournament: string;
  } | null;
  card2?: { battery: string; podiumPredictions: number }[] | null;
  card3?: {
    position: number;
    totalUsers: number;
    percentUsersBehind: number;
  } | null;
  card4?: { couponValue: number; quantity: number }[] | null;
  card5?: { redeemedCodes: number } | null;
  card6?: {
    attemptedBreques: number;
    correctBreques: number;
    averageAttempts: number;
  } | null;
  card7?: {
    totalStickers: number;
    differentStickers: number;
    favoriteSticker: {
      name: string;
      image: string;
      battery: string;
      quantity: number;
    };
    totalTrades: number;
    topTradePartners?: { name: string; totalTrades: number }[] | null;
  } | null;
};

type RetrospectiveApiResponse = {
  retro: {
    card1: {
      total_apostas: number;
      total_pontos: number;
      torneio_com_mais_pontos: string;
    };
    card2: {
      bateria: string;
      vezes_prevista_no_podio: number;
    }[];
    card3: {
      posicao: number;
      total_usuarios: number;
      percentual_superior: number;
    };
    card4: {
      valor_cupom: number;
      quantidade: number;
    }[];
    card5: {
      total_codigos_resgatados: number;
    };
    card6: {
      total_breques_tentados: number;
      total_breques_acertados: number;
      media_tentativas_para_acertar: number;
    };
    card7: {
      total_figurinhas_coletadas: number;
      figurinhas_diferentes_coletadas: number;
      figurinha_favorita: {
        nome: string;
        imagem: string;
        bateria: string;
        quantidade: number;
      };
      total_trocas: number;
      top_parceiros_trocas: {
        nome: string;
        total_trocas: number;
      }[];
    };
  };
};

type StoryCardData =
  | { type: "intro"; id: string }
  | { type: "bets"; id: string }
  | { type: "batteries"; id: string }
  | { type: "ranking"; id: string }
  | { type: "coupons"; id: string }
  | { type: "codes"; id: string }
  | { type: "breques"; id: string }
  | { type: "stickers"; id: string }
  | { type: "share"; id: string };

const storyCards: StoryCardData[] = [
  { id: "intro", type: "intro" },
  { id: "bets", type: "bets" },
  { id: "batteries", type: "batteries" },
  { id: "ranking", type: "ranking" },
  { id: "coupons", type: "coupons" },
  { id: "codes", type: "codes" },
  { id: "breques", type: "breques" },
  { id: "stickers", type: "stickers" },
  { id: "share", type: "share" },
];

const cardStyles = {
  intro: "from-blue-950 via-blue-900 to-indigo-950",
  bets: "from-sky-700 via-blue-800 to-indigo-950",
  batteries: "from-emerald-800 via-teal-900 to-blue-950",
  ranking: "from-indigo-950 via-violet-900 to-blue-950",
  coupons: "from-amber-600 via-orange-700 to-rose-950",
  codes: "from-blue-950 via-indigo-900 to-violet-950",
  breques: "from-cyan-800 via-blue-900 to-indigo-950",
  stickers: "from-fuchsia-900 via-violet-900 to-blue-950",
  share: "from-blue-950 via-indigo-900 to-violet-950",
};

function getRedeemedCodesMessage(redeemedCodes: number) {
  if (redeemedCodes === 0) {
    return "Você não conseguiu resgatar códigos nesta temporada. Fique de olho nas próximas oportunidades!";
  }

  if (redeemedCodes === 1) {
    return "Você pegou um código nesta temporada. Que seja o começo de muitas recompensas!";
  }

  if (redeemedCodes === 2) {
    return "Você pegou 2 códigos nesta temporada. Deixar as notificações do grupo ativas valeram a pena!";
  }

  return "Você pegou muitos códigos nesta temporada. Não espalhe seu segredo para os outros!";
}

function BrandMark() {
  return (
    <div className="flex items-center gap-2 text-sm font-black tracking-[0.18em] text-white">
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-950">
        <Image src="/favicon.ico" alt="" width={20} height={20} aria-hidden="true" />
      </span>
      BUBET
    </div>
  );
}

function MissingCardData({ label }: { label: string }) {
  return (
    <div className="relative flex flex-1 items-center justify-center text-center text-sm text-blue-100">
      Dados de {label} indisponíveis nesta retrospectiva.
    </div>
  );
}

function StoryCard({
  card,
  displayName,
  profileUrl,
  recap,
  shareCardRef,
}: {
  card: StoryCardData;
  displayName: string;
  profileUrl: string;
  recap: RetrospectiveData;
  shareCardRef?: React.Ref<HTMLDivElement>;
}) {
  const isShareCard = card.type === "share";
  const coupons = recap.card4 ?? [];
  const totalCoupons = coupons.reduce(
    (total, { quantity }) => total + quantity,
    0,
  );
  const rankingPercent = recap.card3?.percentUsersBehind.toLocaleString(
    "pt-BR",
    { minimumFractionDigits: 1, maximumFractionDigits: 1 },
  );

  return (
    <article
      ref={shareCardRef}
      aria-label={`Card ${storyCards.findIndex(({ id }) => id === card.id) + 1} de ${storyCards.length}`}
      className={`relative mx-auto flex aspect-[9/16] w-full max-w-[360px] flex-col overflow-hidden rounded-[2rem] bg-gradient-to-br ${cardStyles[card.type]} p-7 text-white shadow-2xl shadow-blue-950/20 sm:rounded-[2.25rem] sm:p-8`}
    >
      <div className="pointer-events-none absolute -right-20 top-24 h-64 w-64 rounded-full border border-white/10" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full border border-white/10" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-12 top-48 h-40 w-40 rounded-full bg-white/[0.04] blur-2xl" aria-hidden="true" />

      <header className="relative flex items-center justify-between gap-3">
        <BrandMark />
        <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/80">
          {isShareCard ? "Minha temporada" : `${recap.year} • retrospectiva`}
        </span>
      </header>

      {card.type === "intro" && (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-7 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-amber-300 shadow-lg shadow-blue-950/20">
            <Sparkles className="h-8 w-8" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200">
            Sua retrospectiva {recap.year}
          </p>
          <div className="mt-4 flex items-center gap-4">
            <AvatarIcon
              src={profileUrl}
              name={displayName}
              size={64}
              className="border-2 border-white/30 shadow-lg"
            />
            <h2 className="text-[2.45rem] font-black leading-[1.05] tracking-tight">
              {displayName}, que temporada!
            </h2>
          </div>
          <p className="mt-5 max-w-[17rem] text-base leading-relaxed text-blue-100">
            Relembre seus palpites, suas figurinhas e os momentos que marcaram o ano.
          </p>
          <div className="mt-10 flex items-center gap-2 text-sm font-semibold text-white/75">
            <span className="h-px w-8 bg-amber-300" />
            Vamos nessa?
          </div>
        </div>
      )}

      {card.type === "bets" && (recap.card1 ? (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-300/15 text-sky-200">
            <CalendarDays className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-200">
            Seus palpites no ano
          </p>
          <h2 className="mt-4 text-7xl font-black leading-none tracking-tight tabular-nums">
            {recap.card1.totalBets}
          </h2>
          <p className="mt-2 text-2xl font-bold">apostas realizadas</p>
          <div className="my-7 h-px w-full bg-white/15" />
          <p className="text-5xl font-extrabold tracking-tight tabular-nums">
            {recap.card1.totalPoints.toLocaleString("pt-BR")}
          </p>
          <p className="mt-2 text-lg font-medium text-blue-100">pontos conquistados</p>
          <div className="mt-7 rounded-2xl border border-white/15 bg-white/10 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky-200">
              Torneio com mais pontos
            </p>
            <p className="mt-1 text-xl font-black">{recap.card1.topTournament}</p>
          </div>
        </div>
      ) : <MissingCardData label="palpites" />)}

      {card.type === "batteries" && (recap.card2 ? (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-300/15 text-emerald-200">
            <Trophy className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">
            Baterias no seu pódio
          </p>
          <h2 className="mt-4 text-3xl font-black leading-tight tracking-tight">
            Você acreditou nelas!
          </h2>
          <div className="mt-7 space-y-3">
            {recap.card2.map(({ battery, podiumPredictions }) => (
              <div
                key={battery}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/10 p-4"
              >
                <span className="text-sm font-bold">{battery}</span>
                <span className="shrink-0 rounded-full bg-emerald-200 px-3 py-1 text-sm font-black text-emerald-950">
                  {podiumPredictions}x no pódio
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : <MissingCardData label="baterias" />)}

      {card.type === "ranking" && (recap.card3 ? (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-300/15 text-violet-200">
            <ChartNoAxesColumnIncreasing className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-200">
            No ranking da comunidade
          </p>
          <h2 className="mt-4 text-7xl font-black leading-none tracking-tight tabular-nums">
            #{recap.card3.position}
          </h2>
          <p className="mt-3 text-xl font-bold">
            de {recap.card3.totalUsers.toLocaleString("pt-BR")} participantes
          </p>
          <div className="mt-8 rounded-2xl border border-white/15 bg-white/10 p-5">
            <p className="text-4xl font-extrabold text-amber-200">
              {rankingPercent ?? "—"}%
            </p>
            <p className="mt-2 text-sm leading-relaxed text-blue-100">
              Você ficou à frente de {rankingPercent ?? "—"}% da comunidade. Que resultado!
            </p>
          </div>
        </div>
      ) : <MissingCardData label="ranking" />)}

      {card.type === "coupons" && (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-300/20 text-amber-200">
            <Target className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200">
            Cupons da temporada
          </p>
          <h2 className="mt-2 text-4xl font-black leading-tight tracking-tight">
            {totalCoupons} cupons
          </h2>
          <p className="mt-1 text-sm text-orange-50">
            Quanto de cada cupom você resgatou na temporada {recap.year}.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            {recap.card4 == null ? (
              <p className="col-span-2 text-sm text-orange-50">
                Dados de cupons indisponíveis nesta retrospectiva.
              </p>
            ) : coupons.length === 0 ? (
              <p className="col-span-2 text-sm text-orange-50">
                Você não resgatou cupons nesta temporada.
              </p>
            ) : (
              coupons.map(({ couponValue, quantity }) => (
                <div
                  key={couponValue}
                  className="flex items-center justify-between rounded-xl border border-white/15 bg-white/10 px-3 py-2.5"
                >
                  <span className="text-sm font-bold">
                    {couponValue.toLocaleString("pt-BR")} %
                  </span>
                  <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-black text-amber-950">
                    ×{quantity}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {card.type === "codes" && (recap.card5 ? (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-violet-200">
            <Sparkles className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-200">
            Códigos resgatados
          </p>
          <h2 className="mt-4 text-8xl font-black leading-none tracking-tight tabular-nums">
            {recap.card5.redeemedCodes}
          </h2>
          <p className="mt-4 text-2xl font-bold">
            {recap.card5.redeemedCodes === 1 ? "código" : "códigos"} na temporada
          </p>
          <div className="mt-8 rounded-2xl border border-white/15 bg-white/10 p-4">
            <p className="text-sm leading-relaxed text-blue-100">
              {getRedeemedCodesMessage(recap.card5.redeemedCodes)}
            </p>
          </div>
        </div>
      ) : <MissingCardData label="códigos" />)}

      {card.type === "breques" && (recap.card6 ? (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-300/15 text-cyan-200">
            <Target className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
            Desafio do breque
          </p>
          <h2 className="mt-4 text-6xl font-black leading-none tracking-tight tabular-nums">
            {recap.card6.correctBreques}
            <span className="text-3xl text-cyan-200">
              /{recap.card6.attemptedBreques}
            </span>
          </h2>
          <p className="mt-3 text-xl font-bold">Breques Acertados</p>
          <div className="mt-7 rounded-2xl border border-white/15 bg-white/10 p-4">
            <p className="text-3xl font-black text-amber-200 tabular-nums">
              {recap.card6.averageAttempts.toLocaleString("pt-BR")}
            </p>
            <p className="mt-1 text-sm text-blue-100">
              tentativas em média para acertar
            </p>
          </div>
        </div>
      ) : <MissingCardData label="breques" />)}

      {card.type === "stickers" && (recap.card7?.favoriteSticker ? (
        <div className="relative flex flex-1 flex-col justify-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-fuchsia-300/15 text-fuchsia-200">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-200">
            Sua coleção de figurinhas
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/15 bg-white/10 p-3">
              <p className="text-2xl font-black tabular-nums">
                {recap.card7.totalStickers.toLocaleString("pt-BR")}
              </p>
              <p className="text-[11px] text-blue-100">figurinhas coletadas</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 p-3">
              <p className="text-2xl font-black tabular-nums">
                {recap.card7.differentStickers.toLocaleString("pt-BR")}
              </p>
              <p className="text-[11px] text-blue-100">diferentes</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/15 bg-white/10 p-3">
            <Image
              src={recap.card7.favoriteSticker.image}
              alt={`Figurinha favorita: ${recap.card7.favoriteSticker.name}`}
              width={64}
              height={80}
              unoptimized
              className="h-16 w-12 shrink-0 rounded-lg bg-white/10 object-cover"
            />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-fuchsia-200">
                Figurinha favorita
              </p>
              <p className="truncate text-lg font-black">
                {recap.card7.favoriteSticker.name}
              </p>
              <p className="text-xs text-blue-100">
                {recap.card7.favoriteSticker.battery} · {recap.card7.favoriteSticker.quantity} cópias
              </p>
            </div>
          </div>
          <div className="mt-3 rounded-xl border border-white/15 bg-white/10 p-3">
            <p className="text-sm font-bold">
              {recap.card7.totalTrades.toLocaleString("pt-BR")} trocas realizadas
            </p>
            <div className="mt-2 space-y-1">
              {(recap.card7.topTradePartners ?? []).map(({ name, totalTrades }) => (
                <div
                  key={name}
                  className="flex justify-between gap-2 text-xs text-blue-100"
                >
                  <span className="truncate">{name}</span>
                  <span className="shrink-0 font-bold tabular-nums">
                    {totalTrades} trocas
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : <MissingCardData label="figurinhas" />)}

      {card.type === "share" && (
        <div className="relative flex flex-1 flex-col justify-between py-6">
          <div>
            <div className="mb-7 flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-300 text-blue-950">
                <Trophy className="h-7 w-7" aria-hidden="true" />
              </div>
              <p className="text-xs font-bold uppercase leading-relaxed tracking-[0.2em] text-amber-200">
                Obrigado por brincar com a gente!
              </p>
            </div>
            <div className="mt-3 mb-1 flex items-center gap-3">
              <AvatarIcon
                src={profileUrl}
                name={displayName}
                size={72}
                className="border-2 border-white/30 shadow-lg"
              />
              <h2 className="break-words text-4xl font-black leading-tight tracking-tight">
                {displayName}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
              <p className="text-3xl font-black tabular-nums">{recap.card1?.totalBets ?? "—"}</p>
              <p className="mt-1 text-xs font-medium text-blue-100">Apostas</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
              <p className="text-3xl font-black tabular-nums">
                #{recap.card3?.position ?? "—"}
              </p>
              <p className="mt-1 text-xs font-medium text-blue-100">no ranking</p>
            </div>
            <div className="col-span-2 rounded-2xl border border-amber-200/30 bg-amber-300 p-4 text-blue-950">
              <p className="text-xs font-bold uppercase tracking-[0.16em]">Pontuação</p>
              <p className="mt-1 text-4xl font-black tabular-nums">
                {recap.card1?.totalPoints.toLocaleString("pt-BR") ?? "—"}
                <span className="ml-2 text-base font-bold">pts</span>
              </p>
            </div>
            <div className="col-span-2 rounded-2xl border border-white/15 bg-white/10 p-4">
              <p className="text-3xl font-black tabular-nums">
                {recap.card7?.totalStickers.toLocaleString("pt-BR") ?? "—"}
              </p>
              <p className="mt-1 text-xs font-medium text-blue-100">
                Figurinhas na Coleção
              </p>
            </div>
          </div>
        </div>
      )}

      <footer className="relative mt-3 flex items-center justify-between border-t border-white/15 pt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
        <span>Sua história, suas disputas</span>
        <span>{recap.year}</span>
      </footer>
    </article>
  );
}

export default function RetrospectivaPage() {
  const { user } = useContext(AuthContext);
  const [recap, setRecap] = useState<RetrospectiveData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [carouselApi, setCarouselApi] = useState<CarouselApi | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [exporting, setExporting] = useState<"share" | "download" | null>(null);
  const [exportMessage, setExportMessage] = useState("");
  const shareCardRef = useRef<HTMLDivElement>(null);

  const displayName = user?.name?.trim().split(/\s+/)[0] || "Craque";
  const lastIndex = storyCards.length - 1;
  const isLastCard = currentIndex === lastIndex;

  useEffect(() => {
    if (!user) return;

    let isActive = true;
    setLoading(true);
    setError(false);

    api.get<RetrospectiveApiResponse>("/retrospectiva", { withCredentials: true })
      .then(({ data }) => {
        if (!isActive) return;

        const { retro } = data;
        setRecap({
          year: new Date().getFullYear(),
          card1: {
            totalBets: retro.card1.total_apostas,
            totalPoints: retro.card1.total_pontos,
            topTournament: retro.card1.torneio_com_mais_pontos,
          },
          card2: retro.card2.map(({ bateria, vezes_prevista_no_podio }) => ({
            battery: bateria,
            podiumPredictions: vezes_prevista_no_podio,
          })),
          card3: {
            position: retro.card3.posicao,
            totalUsers: retro.card3.total_usuarios,
            percentUsersBehind: retro.card3.percentual_superior,
          },
          card4: retro.card4.map(({ valor_cupom, quantidade }) => ({
            couponValue: valor_cupom,
            quantity: quantidade,
          })),
          card5: {
            redeemedCodes: retro.card5.total_codigos_resgatados,
          },
          card6: {
            attemptedBreques: retro.card6.total_breques_tentados,
            correctBreques: retro.card6.total_breques_acertados,
            averageAttempts: retro.card6.media_tentativas_para_acertar,
          },
          card7: {
            totalStickers: retro.card7.total_figurinhas_coletadas,
            differentStickers: retro.card7.figurinhas_diferentes_coletadas,
            favoriteSticker: {
              name: retro.card7.figurinha_favorita.nome,
              image: retro.card7.figurinha_favorita.imagem,
              battery: retro.card7.figurinha_favorita.bateria,
              quantity: retro.card7.figurinha_favorita.quantidade,
            },
            totalTrades: retro.card7.total_trocas,
            topTradePartners: retro.card7.top_parceiros_trocas.map(
              ({ nome, total_trocas }) => ({
                name: nome.trim(),
                totalTrades: total_trocas,
              }),
            ),
          },
        });
      })
      .catch((requestError) => {
        console.error("Não foi possível carregar a retrospectiva.", requestError);
        if (isActive) setError(true);
      })
      .finally(() => {
        if (isActive) setLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [user]);

  useEffect(() => {
    if (!carouselApi) return;

    const updateCurrentIndex = () => {
      setCurrentIndex(carouselApi.selectedScrollSnap());
    };

    updateCurrentIndex();
    carouselApi.on("select", updateCurrentIndex);

    return () => {
      carouselApi.off("select", updateCurrentIndex);
    };
  }, [carouselApi]);

  async function exportShareCard(mode: "share" | "download") {
    if (!recap) return;

    const element = shareCardRef.current;
    if (!element) {
      setExportMessage("Não foi possível preparar o card. Tente novamente.");
      return;
    }

    setExporting(mode);
    setExportMessage("");

    try {
      await document.fonts.ready;
      const bounds = element.getBoundingClientRect();
      const blob = await toBlob(element, {
        cacheBust: true,
        pixelRatio: Math.max(1, 1080 / bounds.width),
      });

      if (!blob) {
        throw new Error("A imagem do card não foi gerada.");
      }

      const file = new File([blob], `bubet-retrospectiva-${recap.year}.png`, {
        type: "image/png",
      });

      if (
        mode === "share" &&
        typeof navigator.share === "function" &&
        navigator.canShare?.({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `Minha retrospectiva BUBet ${recap.year}`,
          text: "Confira minha temporada na BUBet!",
        });
        setExportMessage("Card pronto para compartilhar.");
        return;
      }

      const imageUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");
      downloadLink.href = imageUrl;
      downloadLink.download = file.name;
      downloadLink.click();
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000);
      setExportMessage(
        mode === "share"
          ? "Seu navegador não oferece compartilhamento de imagem. O card foi baixado."
          : "Card baixado com sucesso.",
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Não foi possível exportar o card da retrospectiva.", error);
      setExportMessage("Não foi possível gerar o card. Tente novamente.");
    } finally {
      setExporting(null);
    }
  }

  if (loading || error || !recap) {
    return (
      <>
        <title>BUBet | Sua retrospectiva</title>
        <div className="min-h-screen bg-slate-50">
          <Header />
          <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl items-center justify-center px-4 text-center">
            {loading ? (
              <div className="flex items-center gap-3 text-sm font-medium text-slate-600" role="status">
                <LoaderCircle className="h-5 w-5 animate-spin text-blue-800" aria-hidden="true" />
                Carregando sua retrospectiva...
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                <h1 className="text-lg font-semibold text-slate-900">
                  Não foi possível carregar sua retrospectiva
                </h1>
                <p className="mt-2 text-sm text-slate-600">
                  Tente atualizar a página em instantes.
                </p>
              </div>
            )}
          </main>
        </div>
      </>
    );
  }

  return (
    <>
      <title>BUBet | Sua retrospectiva</title>
      <meta
        name="description"
        content="Reviva os destaques da sua temporada na BUBet."
      />

      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <Header />

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-10 pt-8 sm:px-6 sm:pt-10 lg:px-8">
          <section className="mb-7 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-amber-900">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Sua temporada em jogo
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                A sua retrospectiva
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                Uma viagem pelos seus melhores momentos de {recap.year}.
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900">
              <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
              Temporada {recap.year}
            </span>
          </section>

          <section className="flex flex-1 flex-col items-center rounded-3xl border border-slate-200 bg-white px-3 py-5 shadow-sm sm:px-8 sm:py-7">
            <div className="mb-5 flex w-full max-w-[360px] items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                Seu Wrapped {recap.year}
              </p>
              <p className="text-xs font-semibold tabular-nums text-slate-500" aria-live="polite">
                {currentIndex + 1} / {storyCards.length}
              </p>
            </div>

            <div className="mb-4 flex w-full max-w-[360px] gap-1.5" aria-label="Progresso da retrospectiva">
              {storyCards.map((card, index) => (
                <button
                  key={card.id}
                  type="button"
                  aria-label={`Ir para o card ${index + 1}`}
                  aria-current={index === currentIndex ? "step" : undefined}
                  onClick={() => carouselApi?.scrollTo(index)}
                  className="group flex h-5 flex-1 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                >
                  <span className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <span
                      className={`block h-full rounded-full transition-[width,background-color] duration-300 ${
                        index <= currentIndex ? "w-full bg-blue-800" : "w-0 bg-blue-800"
                      }`}
                    />
                  </span>
                </button>
              ))}
            </div>

            <Carousel
              className="w-full"
              opts={{ align: "start", containScroll: "trimSnaps" }}
              setApi={setCarouselApi}
              aria-label="Cards da retrospectiva"
            >
              <CarouselContent className="-ml-0">
                {storyCards.map((card) => (
                  <CarouselItem key={card.id} className="pl-0">
                    <StoryCard
                      card={card}
                      displayName={displayName}
                      profileUrl={user?.profile_url || ""}
                      recap={recap}
                      shareCardRef={card.type === "share" ? shareCardRef : undefined}
                    />
                  </CarouselItem>
                ))}
              </CarouselContent>
            </Carousel>

            <div className="mt-5 flex w-full max-w-[360px] items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 rounded-xl border-slate-300 px-3"
                onClick={() => carouselApi?.scrollPrev()}
                disabled={currentIndex === 0}
              >
                <ArrowLeft aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Voltar</span>
              </Button>

              {isLastCard ? (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 rounded-xl border-slate-300 px-3"
                    onClick={() => void exportShareCard("download")}
                    disabled={exporting !== null}
                  >
                    {exporting === "download" ? (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowDownToLine aria-hidden="true" />
                    )}
                    Baixar
                  </Button>
                  <Button
                    type="button"
                    className="min-h-11 rounded-xl bg-blue-900 px-4 text-white hover:bg-blue-800"
                    onClick={() => void exportShareCard("share")}
                    disabled={exporting !== null}
                  >
                    {exporting === "share" ? (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Share2 aria-hidden="true" />
                    )}
                    Compartilhar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  className="min-h-11 rounded-xl bg-blue-900 px-4 text-white hover:bg-blue-800"
                  onClick={() => carouselApi?.scrollNext()}
                >
                  Próximo
                  <ArrowRight aria-hidden="true" />
                </Button>
              )}
            </div>

            <p className="mt-4 min-h-5 text-center text-xs text-slate-500" role="status">
              {exportMessage}
            </p>

            <p className="mt-1 flex max-w-xl items-center gap-2 text-center text-xs leading-relaxed text-slate-400">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Seus melhores momentos da temporada em um só lugar.
            </p>
          </section>
        </main>
      </div>
    </>
  );
}
