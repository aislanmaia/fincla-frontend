/**
 * Cheque especial (rotativo): regras puras do bloco e do plano "pagando X por mês" (E31), sem React.
 * Todo valor vem do BE e só é formatado na moeda da dívida; ausência é "—", nunca zero (R-G1, R-G3).
 */
import { ABSENT, fmtDate, fmtMoney, fmtPercent, fmtRate } from "./debtFormat.js";

/** 8% ao mês: o limite legal do cheque especial (BCB). O BE manda `rate_above_legal_cap`; o texto só o explica. */
export const LEGAL_CAP_TEXT = "Essa taxa passa de 8% ao mês, o limite legal do cheque especial. Vale conferir com o banco.";
export const SCOPE_NOTE = "O cálculo não inclui IOF nem os juros diários entre uma cobrança e outra.";
export const DECLARED_NOTE = "Sem a taxa, o Fincla não calcula os juros: mostra só o saldo que você informou.";
export const DECLARED_NOTE_READ_ONLY = "Sem a taxa, o Fincla não calcula os juros: mostra só o saldo que foi informado.";

export const isOverdraft = (debt) => debt?.product_type === "overdraft";
/** Cheque especial calculado: o BE manda `amortization: "revolving"` (declarado vem `declared`, sem bloco). */
export const isRevolving = (debt) => debt?.amortization === "revolving";

/**
 * Cheque especial que já não corre: quitado ou arquivado. Pelo status (nunca pela presença do bloco `revolving`): sem projeção,
 * sem “Pagando por mês”, sem aviso de limite legal e sem próxima cobrança.
 */
export const isClosedOverdraft = (debt) => isOverdraft(debt) && (debt?.status === "settled" || debt?.status === "archived" || debt?.settled_on != null);
export const CLOSED_NOTE = { settled: "Dívida quitada. O Fincla não calcula mais os juros.", archived: "Dívida arquivada. O Fincla parou de calcular os juros." };

/** Taxa do bloco: "8,00% ao mês · 151,82% ao ano"; sem taxa anual só a mensal. */
export function revolvingRateText(block) {
  if (!block?.rate) return ABSENT;
  const monthly = fmtRate(block.rate, { style: "long" });
  return block.rate_annual ? `${monthly} · ${fmtRate(block.rate_annual, { style: "long" })}` : monthly;
}

/** "Sem pagar nada": uma linha por horizonte do BE (3, 6 e 12 meses), na ordem em que vieram. */
export function ifNoPaymentRows(block, currency) {
  return (block?.if_no_payment ?? []).map((h) => ({
    key: `m${h.months}`,
    label: `em ${h.months} meses`,
    date: fmtDate(h.on),
    value: fmtMoney(h.balance, currency),
  }));
}

/** Próxima cobrança: "10/12/2026 · juros de R$ 80,00" (cada parte some quando o BE não manda). */
export function nextChargeText(block, currency) {
  if (!block?.next_charge_date) return ABSENT;
  const interest = block.monthly_interest_now ? ` · juros de ${fmtMoney(block.monthly_interest_now, currency)}` : "";
  return `${fmtDate(block.next_charge_date)}${interest}`;
}

const isZero = (m) => m == null || Number(m.amount) === 0;

/** "Já pagou desde o saldo informado": só quando houve pagamento; nunca "R$ 0,00" no lugar de ausência. */
export function paidSinceRows(block, currency) {
  const paid = block?.paid_since_anchor;
  if (!paid || (isZero(paid.interest) && isZero(paid.principal))) return [];
  return [
    { key: "interest", label: "Juros", value: fmtMoney(paid.interest, currency) },
    { key: "principal", label: "Abate a dívida", value: fmtMoney(paid.principal, currency) },
  ];
}

/** A origem do saldo da âncora: informado por quem cadastrou ou anotado do banco. */
export function anchorText(block, currency) {
  if (!block?.anchor) return null;
  const when = fmtDate(block.anchor.date);
  return block.anchor.source === "observed" ? `Saldo do banco em ${when}: ${fmtMoney(block.anchor.amount, currency)}` : `Saldo informado em ${when}: ${fmtMoney(block.anchor.amount, currency)}`;
}

/**
 * Resultado do E31 em linhas de tela. `kind`:
 * - "ok": meses, data da quitação, juros totais (e total pago + última parcela);
 * - "never_ends": o pagamento não cobre os juros do mês;
 * - "exceeds_horizon": acaba, mas passa de 50 anos;
 * - "declared": cheque especial sem taxa, o BE não calcula;
 * - "unknown": resposta sem resultado (nada é inventado).
 * `never_ends || exceeds_horizon` é "não termina"; o texto separa os dois casos.
 */
export function payoffOutcome(result, currency) {
  if (!result) return null;
  if (result.calculation?.status === "declared") return { kind: "declared", headline: "Sem a taxa o Fincla não calcula o plano.", rows: [] };
  if (result.never_ends) {
    const interest = result.monthly_interest ? fmtMoney(result.monthly_interest, currency) : null;
    const same = result.monthly_interest && Number(result.monthly_interest.amount) === Number(result.monthly_payment?.amount);
    const cmp = same ? "iguais ao pagamento" : "maiores que o pagamento";
    return {
      kind: "never_ends",
      headline: "Não termina",
      detail: `Pagando ${fmtMoney(result.monthly_payment, currency)} por mês, a dívida não diminui: ${interest ? `os juros do mês são ${interest}, ${cmp}` : `os juros do mês são ${cmp}`}.`,
      rows: [],
    };
  }
  if (result.exceeds_horizon) {
    return { kind: "exceeds_horizon", headline: "Não termina", detail: "Pagando esse valor, a dívida só acaba depois de 50 anos.", rows: [] };
  }
  if (result.months == null) return { kind: "unknown", headline: ABSENT, rows: [] };
  const months = `${result.months} ${result.months === 1 ? "mês" : "meses"}`;
  return {
    kind: "ok",
    headline: `Quita em ${months}`,
    detail: `Pagando ${fmtMoney(result.monthly_payment, currency)} por mês.`,
    rows: [
      { key: "months", label: "Meses", value: months },
      { key: "payoff_date", label: "Data da quitação", value: fmtDate(result.payoff_date) },
      { key: "total_interest", label: "Juros no total", value: fmtMoney(result.total_interest, currency) },
      { key: "total_paid", label: "Total pago", value: fmtMoney(result.total_paid, currency) },
      { key: "last_payment", label: "Último pagamento", value: fmtMoney(result.last_payment, currency) },
    ],
  };
}

/** Texto de taxa de um percentual do formulário ("8" → "8,00% ao mês"). */
export const typedRateText = (percent) => (Number.isFinite(percent) ? `${fmtPercent(percent / 100, 2)}% ao mês` : ABSENT);

/**
 * Cheque especial em que o servidor não calcula juros nem com a taxa: só o Brasil é calculado. Decide `terms.jurisdiction` do
 * contrato (DebtDetail); sem o campo (a lista E1 não o traz, ou vem `null`), a moeda é a reserva: fora de BRL = fora do Brasil.
 */
export const isOutsideBrazil = (debt) => {
  const j = debt?.terms?.jurisdiction;
  return j ? j !== "BR" : debt?.currency !== "BRL";
};
/** Declarado fora do Brasil: sem botão nem atalho “Informe a taxa” (não há cálculo a destravar). */
export const isDeclaredOutsideBrazil = (debt) => isOverdraft(debt) && debt.amortization === "declared" && isOutsideBrazil(debt);
