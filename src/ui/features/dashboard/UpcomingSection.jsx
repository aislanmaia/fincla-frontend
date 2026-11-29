import React, { useEffect, useMemo } from "react";
import { Badge, Card } from "../../components/primitives";
import { SkelPhase, SkelText } from "../../components/Skeleton.jsx";
import { SectionError } from "./SectionError.jsx";
import { readShape, writeShape } from "./dashboardShape.js";
import { useSkeletonGate } from "./useSkeletonGate.js";
import { useSectionHeight } from "./useSectionHeight.jsx";
import { fmtTotals } from "../consultant/consultantCurrency.js";
import { T } from "../../tokens";
import { G, MONEY } from "../../typography";

/** Seção "próximos": débitos recorrentes dos próximos 14 dias. */
export function UpcomingSection({ vm }) {
  const { fmtRowAbs, upcomingDebits, upcomingDebitsTotals, baseCode, mood, onNav, organizationId, refetch } = vm;
  const status = vm.sections?.upcoming ?? "ready";
  const phase = useSkeletonGate(status === "loading", "upcoming");
  const skeleton = status === "loading" || phase === "blank" || phase === "skeleton";
  const shapeRows = useMemo(() => readShape(vm.shapeOrgId ?? organizationId).upcomingRows, [vm.shapeOrgId, organizationId]);  useEffect(() => {
    if (organizationId && { skeleton }) writeShape(organizationId, { upcomingRows: upcomingDebits.length });
  }, [organizationId, skeleton, status, upcomingDebits.length]);
  const { sentinel, minHeight } = useSectionHeight(vm.shapeOrgId ?? organizationId, "upcoming", { skeleton, hidden: phase === "blank", morph: false });
  return (
    <Card
      data-testid={skeleton ? "upcoming-debits-skeleton" : "upcoming-debits"}
      aria-busy={skeleton ? "true" : undefined}
      style={{ padding: 16, minHeight: skeleton ? minHeight : undefined }}
    >
      {sentinel}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ ...G, fontSize: 13, fontWeight: 700, color: T.ink }}>Próximos Débitos</div>
        <Badge color={T.inkMid} bg={T.grayLight}>próx. 14 dias</Badge>
      </div>

      {skeleton ? (
        <SkelPhase.Provider value={phase}>
          {Array.from({ length: Math.max(1, shapeRows) }, (_, i) =>
            i === 0 ? (
              <div key={i} style={{ border: "1px solid transparent", borderRadius: 10, padding: "10px 12px", marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ textAlign: "center", minWidth: 32 }}>
                    <div style={{ ...MONEY, fontSize: 16, fontWeight: 700, lineHeight: 1 }}><SkelText sample="20" /></div>
                    <div style={{ ...G, fontSize: 11, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase" }}><SkelText sample="abr" /></div>
                  </div>
                  <div style={{ width: 1, height: 28 }} />
                  <div>
                    <div style={{ ...G, fontSize: 12, fontWeight: 700 }}><SkelText sample="Aluguel" /></div>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 1 }}>
                      <span style={{ ...G, fontSize: 11 }}><SkelText sample="Moradia" /></span>
                    </div>
                  </div>
                </div>
                <div style={{ ...MONEY, fontSize: 14, fontWeight: 700 }}><SkelText sample="0.000,00" /></div>
              </div>
            ) : (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 2px", borderBottom: i < Math.max(1, shapeRows) - 1 ? "1px solid transparent" : "none" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ ...MONEY, fontSize: 11, fontWeight: 600, width: 40, textAlign: "center" }}><SkelText sample="20/04" /></span>
                  <div>
                    <div style={{ ...G, fontSize: 12, fontWeight: 500 }}><SkelText sample="Internet" /></div>
                    <div style={{ ...G, fontSize: 11 }}><SkelText sample="Moradia" /></div>
                  </div>
                </div>
                <span style={{ ...MONEY, fontSize: 12, fontWeight: 600 }}><SkelText sample="000,00" /></span>
              </div>
            ),
          )}
        </SkelPhase.Provider>
      ) : status === "error" ? (
        <SectionError text="Não foi possível carregar os próximos débitos." onRetry={vm.retry?.upcoming ?? refetch} minHeight={Math.max(1, shapeRows) * 40} />
      ) : upcomingDebits.length === 0 ? (
        <div style={{ background: T.bg, border: `1.5px dashed ${T.border}`, borderRadius: 9, padding: 12, textAlign: "center" }}>
          <div style={{ ...G, fontSize: 11, color: T.inkLight, lineHeight: 1.6, marginBottom: 8 }}>
            Nenhuma despesa recorrente com vencimento nos próximos 14 dias. Registre despesas fixas para ver boletos e assinaturas aqui.
          </div>
          <button
            type="button"
            onClick={() => onNav("recurring")}
            style={{
              ...G,
              width: "100%",
              background: "none",
              color: T.inkMid,
              border: `1px solid ${T.border}`,
              borderRadius: 8,
              padding: "7px",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            + Adicionar recorrência
          </button>
        </div>
      ) : (
        <>
          <div style={{ background: mood.accentLight, border: `1px solid ${mood.insightBorder}`, borderRadius: 10, padding: "10px 12px", marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "space-between", transition: "all 0.8s" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ textAlign: "center", minWidth: 32 }}>
                <div style={{ ...MONEY, fontSize: 16, fontWeight: 700, color: mood.headlineColor, lineHeight: 1, transition: "color 0.18s" }}>{upcomingDebits[0].day}</div>
                <div style={{ ...G, fontSize: 11, color: T.inkLight, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase" }}>{upcomingDebits[0].monthShort}</div>
              </div>
              <div style={{ width: 1, height: 28, background: mood.insightBorder }} />
              <div>
                <div style={{ ...G, fontSize: 12, fontWeight: 700, color: T.ink }}>{upcomingDebits[0].name}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 1 }}>
                  <span style={{ ...G, fontSize: 11, color: T.inkMid }}>{upcomingDebits[0].cat}</span>
                  <Badge color={mood.kicker} bg={mood.badgeBg}>em {upcomingDebits[0].daysLeft}d</Badge>
                </div>
              </div>
            </div>
            <div style={{ ...MONEY, fontSize: 14, fontWeight: 700, color: mood.headlineColor, transition: "color 0.18s" }}>
              {fmtRowAbs(upcomingDebits[0].value, upcomingDebits[0].currency)}
            </div>
          </div>

          {upcomingDebits.slice(1).map((d, i) => (
            <div key={d.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 2px", borderBottom: i < upcomingDebits.length - 2 ? `1px solid ${T.bg}` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ ...MONEY, fontSize: 11, fontWeight: 600, color: T.inkMid, width: 40, textAlign: "center" }}>{d.dateLabel}</span>
                <div>
                  <div style={{ ...G, fontSize: 12, fontWeight: 500, color: T.ink }}>{d.name}</div>
                  <div style={{ ...G, fontSize: 11, color: T.inkMid }}>{d.cat}</div>
                </div>
              </div>
              <span style={{ ...MONEY, fontSize: 12, fontWeight: 600, color: T.ink }}>{fmtRowAbs(d.value, d.currency)}</span>
            </div>
          ))}
        </>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.border}` }}>
        <span style={{ ...G, fontSize: 11, color: T.inkMid }}>Total · próx. 14 dias</span>
        <span style={{ ...MONEY, fontSize: 13, fontWeight: 700, color: T.ink }}>
          {skeleton ? <SkelPhase.Provider value={phase}><SkelText sample="0.000,00" /></SkelPhase.Provider> : fmtTotals(upcomingDebitsTotals, fmtRowAbs, baseCode)}
        </span>
      </div>
    </Card>
  );
}
