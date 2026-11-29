import { expect, type Page } from "@playwright/test";

export async function waitForDashboardSummary(page: Page): Promise<void> {
  // O click no sidebar "Visão Geral" pode ser no-op (já está no dashboard),
  // então nem sempre uma resposta nova vai chegar — race entre "resposta
  // nova chegar" e "KPI já populado" para evitar timeout falso.
  const responsePromise = page
    .waitForResponse(
      (r) =>
        r.url().includes("/v1/transactions/summary") &&
        r.request().method() === "GET" &&
        r.ok(),
      { timeout: 45_000 },
    )
    .catch(() => undefined);

  const alreadyLoadedPromise = expect(
    page.getByTestId("overview-entrou"),
  )
    .not.toHaveText("—", { timeout: 45_000 })
    .catch(() => undefined);

  await Promise.race([responsePromise, alreadyLoadedPromise]);
}

/** Gatilho do seletor (atalho ou intervalo já aplicado). */
export async function openDashboardPeriodMenu(page: Page): Promise<void> {
  // O gatilho tem nome fixo ("Trocar período"); o atalho e os dias ficam no texto dele (#370).
  const trigger = page.getByRole("button", { name: "Trocar período" });
  await expect(trigger.first()).toBeVisible({ timeout: 30_000 });
  await trigger.first().click();
  await expect(page.getByRole("tab", { name: "Predefinido" })).toBeVisible();
}

export async function selectDashboardPreset(
  page: Page,
  label: "Este mês" | "Mês passado",
): Promise<void> {
  await page.getByRole("menuitemradio", { name: label }).click();
  await waitForDashboardSummary(page);
}

export async function expectKpiCard(page: Page, titleRx: RegExp, value: string): Promise<void> {
  const src = titleRx.source;
  if (src.startsWith("^Receitas")) {
    // A fileira de KPIs saiu (#369): "Entrou" e "Saiu" vivem dentro do card principal.
    await expect(page.getByTestId("overview-entrou")).toHaveText(value);
    return;
  }
  if (src.startsWith("^Despesas")) {
    await expect(page.getByTestId("overview-saiu")).toHaveText(value);
    return;
  }
  const title = page.getByText(titleRx).first();
  await expect(title).toBeVisible();
  await expect(title.locator("..").getByText(value, { exact: true })).toBeVisible();
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** YYYY-MM-DD → dd/mm/aaaa para o LocaleDatePicker (pt-BR). */
export function ymdToBrInput(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  if (!y || !m || !d) throw new Error(`ymd inválido: ${ymd}`);
  return `${d}/${m}/${y}`;
}

/**
 * Aba Personalizado: preenche o RASCUNHO (data inicial e final, Enter confirma cada campo) e
 * clica em "Aplicar" — só então a Visão Geral consulta o intervalo (#370). O painel fecha sozinho.
 * Ordem dos campos: início em 2000 (nunca passa do fim), depois o fim, depois o início de verdade,
 * porque uma ponta digitada que cruza a outra faz as duas trocarem de lugar.
 */
export async function fillDashboardCustomRange(
  page: Page,
  startYmd: string,
  endYmd: string,
): Promise<void> {
  await page.getByRole("tab", { name: "Personalizado" }).click();

  const startInput = page.getByLabel("Data inicial", { exact: true });
  const endInput = page.getByLabel("Data final", { exact: true });

  for (const [input, ymd] of [
    [startInput, "2000-01-01"],
    [endInput, endYmd],
    [startInput, startYmd],
  ] as const) {
    await input.click();
    await input.fill(ymdToBrInput(ymd));
    await input.press("Enter");
  }

  const apply = page.getByRole("button", { name: "Aplicar", exact: true });
  await expect(apply).toBeEnabled();
  await apply.click();
  await waitForDashboardSummary(page);
}

/** Seta ‹ (-1) ou › (+1) ao lado do selo: pula um período do mesmo tamanho, sem abrir o painel. */
export async function shiftDashboardPeriod(page: Page, dir: -1 | 1): Promise<void> {
  const name = dir < 0 ? "Período anterior" : "Próximo período";
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await waitForDashboardSummary(page);
}

/** Intervalo inclusivo dentro do mês de calendário anterior ao de `anchor`. */
export function rangePrevMonthInclusiveDays(
  anchor: Date,
  startDay: number,
  endDay: number,
): { start: string; end: string } {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const lastDayOfPrev = new Date(y, m, 0).getDate();
  const dStart = Math.min(Math.max(1, startDay), lastDayOfPrev);
  const dEnd = Math.min(Math.max(dStart, endDay), lastDayOfPrev);
  const s = new Date(y, m - 1, dStart);
  const e = new Date(y, m - 1, dEnd);
  return {
    start: `${s.getFullYear()}-${pad2(s.getMonth() + 1)}-${pad2(s.getDate())}`,
    end: `${e.getFullYear()}-${pad2(e.getMonth() + 1)}-${pad2(e.getDate())}`,
  };
}

/**
 * Ciclo “dia 5 → dia 4 do mês seguinte” (ex.: 05/mar–04/abr).
 * Se o dia 4 do mês atual ainda não chegou, usa o ciclo anterior (ex.: em 03/abr → 05/fev–04/mar).
 */
export function rangeBillingCycleFiveToFour(anchor: Date): { start: string; end: string } {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const d = anchor.getDate();

  const startCurr = new Date(y, m - 1, 5);
  const endCurr = new Date(y, m, 4);
  const today0 = new Date(y, m, d).getTime();

  if (endCurr.getTime() <= today0) {
    return {
      start: `${startCurr.getFullYear()}-${pad2(startCurr.getMonth() + 1)}-${pad2(startCurr.getDate())}`,
      end: `${endCurr.getFullYear()}-${pad2(endCurr.getMonth() + 1)}-${pad2(endCurr.getDate())}`,
    };
  }

  const startPrev = new Date(y, m - 2, 5);
  const endPrev = new Date(y, m - 1, 4);
  return {
    start: `${startPrev.getFullYear()}-${pad2(startPrev.getMonth() + 1)}-${pad2(startPrev.getDate())}`,
    end: `${endPrev.getFullYear()}-${pad2(endPrev.getMonth() + 1)}-${pad2(endPrev.getDate())}`,
  };
}

export function rangeMesPassado(anchor = new Date()): { start: string; end: string } {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0);
  return {
    start: `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`,
    end: `${end.getFullYear()}-${pad2(end.getMonth() + 1)}-${pad2(end.getDate())}`,
  };
}
