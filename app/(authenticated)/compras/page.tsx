"use client"

import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import { api } from "@/services/api";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  LoaderCircle,
  ReceiptText,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

interface TransactionProps {
  id: string;
  description: string;
  status: string;
  payed?: string | null;
  link?: string;
  created_at: string;
  value: string | number;
}

type TransactionState = "paid" | "expired" | "pending";

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

function getTransactionState(transaction: TransactionProps): TransactionState {
  const status = transaction.status?.toUpperCase();
  if (Boolean(transaction.payed) || status === "PAYED" || status === "PAID") {
    return "paid";
  }

  const createdAt = new Date(transaction.created_at).getTime();
  const isExpired =
    status === "EXPIRED" ||
    !transaction.link ||
    (Number.isFinite(createdAt) && Date.now() - createdAt >= 24 * 60 * 60 * 1000);

  return isExpired ? "expired" : "pending";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Data indisponível" : dateFormatter.format(date);
}

function formatCurrency(value: string | number) {
  const amount = Number(value);
  return Number.isFinite(amount) ? currencyFormatter.format(amount) : "Valor indisponível";
}

const statePresentation: Record<
  TransactionState,
  { label: string; className: string; icon: typeof CheckCircle2 }
> = {
  paid: {
    label: "Pago",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
    icon: CheckCircle2,
  },
  expired: {
    label: "Expirado",
    className: "bg-slate-100 text-slate-600 ring-slate-500/10",
    icon: XCircle,
  },
  pending: {
    label: "Pagamento pendente",
    className: "bg-amber-50 text-amber-800 ring-amber-600/10",
    icon: Clock3,
  },
};

export default function ComprasPage() {
  const [transactions, setTransactions] = useState<TransactionProps[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadTransactions() {
      setLoading(true);
      setError(false);

      try {
        const response = await api.get("/transactions", { withCredentials: true });
        if (!Array.isArray(response.data)) {
          throw new Error("A resposta do histórico veio em um formato inválido.");
        }
        if (active) setTransactions(response.data);
      } catch (requestError) {
        console.error("Não foi possível carregar o histórico de compras.", requestError);
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTransactions();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const sortedTransactions = useMemo(
    () =>
      [...transactions].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ),
    [transactions],
  );

  const handlePayment = (link?: string) => {
    if (link) window.open(link, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <title>Histórico de Compras</title>
      <meta name="description" content="Consulte suas compras e acompanhe o status dos pagamentos." />

      <div className="min-h-screen bg-slate-50 text-slate-900">
        <Header />

        <main className="mx-auto w-full max-w-5xl px-4 pb-10 pt-7 sm:px-6 sm:pt-10 lg:px-8">
          <section className="mb-7 flex flex-col gap-5 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-blue-800">
                <ReceiptText aria-hidden="true" className="h-3.5 w-3.5" />
                Minha conta
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                Histórico de compras
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                Confira seus pedidos, pagamentos e compras que ainda precisam ser concluídas.
              </p>
            </div>

            {!loading && !error && (
              <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 shadow-sm">
                <ReceiptText aria-hidden="true" className="h-4 w-4 text-blue-800" />
                <span>
                  {transactions.length} {transactions.length === 1 ? "compra" : "compras"}
                </span>
              </div>
            )}
          </section>

          <section
            aria-labelledby="transactions-heading"
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h2 id="transactions-heading" className="text-lg font-semibold text-slate-900">
                Suas transações
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                As compras mais recentes aparecem primeiro.
              </p>
            </div>

            {loading ? (
              <div
                className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-sm text-slate-500"
                role="status"
              >
                <LoaderCircle aria-hidden="true" className="h-7 w-7 animate-spin text-blue-800" />
                Carregando suas compras...
              </div>
            ) : error ? (
              <div className="flex flex-col items-center px-6 py-14 text-center" role="alert">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <XCircle aria-hidden="true" className="h-6 w-6" />
                </span>
                <h3 className="mt-4 font-semibold text-slate-900">
                  Não foi possível carregar seu histórico
                </h3>
                <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">
                  Verifique sua conexão e tente novamente.
                </p>
                <Button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="mt-5 min-h-11 bg-blue-900 hover:bg-blue-800"
                >
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  Tentar novamente
                </Button>
              </div>
            ) : sortedTransactions.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-800">
                  <ReceiptText aria-hidden="true" className="h-6 w-6" />
                </span>
                <h3 className="mt-4 font-semibold text-slate-900">Nenhuma compra por aqui</h3>
                <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">
                  Quando você fizer uma compra, os detalhes e o status do pagamento aparecerão aqui.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {sortedTransactions.map((transaction) => {
                  const state = getTransactionState(transaction);
                  const presentation = statePresentation[state];
                  const StatusIcon = presentation.icon;

                  return (
                    <li
                      key={transaction.id}
                      className="flex flex-col gap-5 px-5 py-5 transition-colors hover:bg-slate-50/70 sm:px-6 sm:py-6"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-800">
                            <CreditCard aria-hidden="true" className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="break-words font-semibold leading-6 text-slate-900">
                              {transaction.description}
                            </p>
                            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                              <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
                              {formatDate(transaction.created_at)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-row items-center justify-between gap-3 pl-[52px] sm:flex-col sm:items-end sm:pl-0">
                          <span className="text-lg font-bold tracking-tight text-slate-950">
                            {formatCurrency(transaction.value)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${presentation.className}`}
                          >
                            <StatusIcon aria-hidden="true" className="h-3.5 w-3.5" />
                            {presentation.label}
                          </span>
                        </div>
                      </div>

                      {state !== "paid" && (
                        <div className="flex justify-end border-t border-slate-100 pt-4">
                          {state === "pending" ? (
                            <Button
                              type="button"
                              onClick={() => handlePayment(transaction.link)}
                              className="min-h-11 w-full bg-blue-900 font-semibold hover:bg-blue-800 sm:w-auto"
                            >
                              <CreditCard aria-hidden="true" className="h-4 w-4" />
                              Continuar pagamento
                            </Button>
                          ) : (
                            <p className="flex items-center gap-2 text-sm text-slate-500">
                              <Clock3 aria-hidden="true" className="h-4 w-4" />
                              Este link de pagamento não está mais disponível.
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </main>
      </div>
    </>
  );
}
