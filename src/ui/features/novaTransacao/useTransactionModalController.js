import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";

import { getTransaction } from "../../../api/transactions";
import { TRANSACTIONS } from "../../data/mockFinance.js";
import {
  buildEditBaselineFromUi,
  buildRefundLinkedTxFromUi,
  isUuidString,
  mapApiTransactionToUi,
  modalPaymentKeyFromTransactionUi,
  installmentEditDateFields,
  transactionUiValAbsForEdit,
} from "../../data/transactionsAdapter.js";
import { FC, FC_MODAL } from "../../routing/searchContract.js";
import { transactionEditIdFromPathname } from "../../routing/transactionPathId.js";
import { useScopedState } from "../clientView/useScopedState.js";

/**
 * Controller do drawer «Nova transação»: estado de abertura, hidratação por URL
 * (search params `fc_modal`/`fc_tx`/`fc_card` + path id) e fetch de transação para edição
 * em modo live ou mock.
 *
 * Exposto:
 *  - `txModalOpen` / `novaRecorrenciaModal`
 *  - `modalPreConfig` / `setModalPreConfig` (callers usam para pré-configurar o drawer)
 *  - `openTxModal(patch)` / `closeTxModal()`
 *
 * `organizationId` é a conta em exibição; `scopeKey` muda quando ela troca (o pré-config da anterior é descartado);
 * `accountPending` = a conta ainda não está pronta e o drawer não abre.
 */
export function useTransactionModalController({
  session,
  organizationId,
  scopeKey,
  accountPending = false,
  pathname,
  showOnboarding,
  dataMode,
  mockDataEnabled,
}) {
  const navigate = useNavigate();
  const search = useSearch({ strict: false });

  const [modalPreConfig, setModalPreConfig] = useScopedState(scopeKey, null);
  const urlHydratedRef = useRef(false);
  const editTxHydrateKeyRef = useRef(null);
  /**
   * Chave da compra original em voo pro card "Estornando a compra". Dedicada
   * (não reaproveita `cancelled`/`editTxHydrateKeyRef` do efeito principal):
   * o próprio `setModalPreConfig` do fetch primário muda `modalPreConfig`, que
   * é dependência desse efeito — ele reexecuta, a cleanup roda e marca
   * `cancelled = true` antes do fetch aninhado responder, descartando o
   * resultado sempre, mesmo sem nenhuma edição concorrente de verdade.
   */
  const refundLinkFetchKeyRef = useRef(null);

  const transactionRouteEditId = transactionEditIdFromPathname(pathname);

  const txModalOpen =
    session.isAuthenticated &&
    !session.isBootstrapping &&
    !accountPending &&
    !showOnboarding &&
    !session.onboardingRequired &&
    (search[FC.MODAL] === FC_MODAL.NEW_TRANSACTION ||
      search[FC.MODAL] === FC_MODAL.NEW_REFUND ||
      search[FC.MODAL] === FC_MODAL.EDIT_TRANSACTION ||
      search[FC.MODAL] === FC_MODAL.NEW_RECURRING ||
      Boolean(transactionRouteEditId));

  const novaRecorrenciaModal =
    search[FC.MODAL] === FC_MODAL.NEW_RECURRING || Boolean(modalPreConfig?.novaRecorrencia);

  const closeTxModal = useCallback(() => {
    urlHydratedRef.current = false;
    const onTxDetailPath = Boolean(transactionEditIdFromPathname(pathname));
    navigate({
      replace: true,
      ...(onTxDetailPath
        ? {
            to: "/transactions/{-$transactionId}",
            params: { transactionId: undefined },
          }
        : {}),
      search: (prev) => {
        const next = { ...prev };
        delete next[FC.MODAL];
        delete next[FC.TX];
        delete next[FC.CARD];
        return next;
      },
    });
    setModalPreConfig(null);
  }, [navigate, pathname, setModalPreConfig]);

  const openTxModal = useCallback(
    (patch = {}) => {
      urlHydratedRef.current = false;
      const txPatchId =
        patch[FC.TX] != null ? String(patch[FC.TX]).trim() : "";
      const useTxPath =
        txPatchId &&
        (isUuidString(txPatchId) || /^\d+$/.test(txPatchId)) &&
        (patch[FC.MODAL] ?? FC_MODAL.NEW_TRANSACTION) ===
          FC_MODAL.NEW_TRANSACTION;

      const onTxDetailPath = Boolean(transactionEditIdFromPathname(pathname));

      if (
        onTxDetailPath &&
        !patch.keepExistingIds &&
        !patch[FC.CARD] &&
        !useTxPath
      ) {
        navigate({
          replace: true,
          to: "/transactions/{-$transactionId}",
          params: { transactionId: undefined },
          search: (prev) => {
            const next = { ...prev };
            if (!patch.keepExistingIds) {
              delete next[FC.TX];
              delete next[FC.CARD];
            }
            next[FC.MODAL] = patch[FC.MODAL] ?? FC_MODAL.NEW_TRANSACTION;
            if (patch[FC.CARD]) next[FC.CARD] = patch[FC.CARD];
            if (patch[FC.TX]) next[FC.TX] = patch[FC.TX];
            return next;
          },
        });
        return;
      }

      if (useTxPath) {
        navigate({
          replace: true,
          to: "/transactions/{-$transactionId}",
          params: { transactionId: txPatchId },
          search: (prev) => {
            const next = { ...prev };
            delete next[FC.TX];
            delete next[FC.CARD];
            // Edição: o id no path já abre o modal; `fc_modal=new-transaction` fica só para «nova» na lista.
            delete next[FC.MODAL];
            if (patch[FC.CARD]) next[FC.CARD] = patch[FC.CARD];
            return next;
          },
        });
        return;
      }

      navigate({
        replace: true,
        search: (prev) => {
          const next = { ...prev };
          if (!patch.keepExistingIds) {
            delete next[FC.TX];
            delete next[FC.CARD];
          }
          next[FC.MODAL] = patch[FC.MODAL] ?? FC_MODAL.NEW_TRANSACTION;
          if (patch[FC.CARD]) next[FC.CARD] = patch[FC.CARD];
          if (patch[FC.TX]) next[FC.TX] = patch[FC.TX];
          return next;
        },
      });
    },
    [navigate, pathname],
  );

  useLayoutEffect(() => {
    if (!txModalOpen) {
      urlHydratedRef.current = false;
      return;
    }
    if (urlHydratedRef.current) return;
    if (search[FC.CARD] && isUuidString(String(search[FC.CARD]))) {
      setModalPreConfig((p) => ({
        ...(p || {}),
        tipo: "despesa",
        method: "credito",
        cartaoId: String(search[FC.CARD]),
        // Recarregar `?fc_modal=new-refund&fc_card=X` reabre como estorno neste cartão (sem compra ligada).
        ...(search[FC.MODAL] === FC_MODAL.NEW_REFUND ? { isEstorno: true } : {}),
      }));
      urlHydratedRef.current = true;
      return;
    }
    const qTx = search[FC.TX];
    if (
      qTx &&
      (isUuidString(String(qTx)) || /^\d+$/.test(String(qTx).trim()))
    ) {
      setModalPreConfig((p) => {
        if (search[FC.MODAL] === FC_MODAL.NEW_REFUND) {
          return {
            ...(p || {}),
            tipo: "despesa",
            isEstorno: true,
            refundOfTransactionId: Number(qTx),
          };
        }
        return {
          ...(p || {}),
          editingTransactionId: String(qTx),
        };
      });
      urlHydratedRef.current = true;
      return;
    }
    if (transactionRouteEditId) {
      setModalPreConfig((p) => ({
        ...(p || {}),
        editingTransactionId: String(transactionRouteEditId),
      }));
      urlHydratedRef.current = true;
    }
  }, [
    txModalOpen,
    search[FC.CARD],
    search[FC.MODAL],
    search[FC.TX],
    transactionRouteEditId,
  ]);

  // Modal só com id na URL: em live busca GET /transactions/:id; em mock (id numérico) usa TRANSACTIONS.
  useEffect(() => {
    if (!txModalOpen) {
      editTxHydrateKeyRef.current = null;
      return;
    }
    if (!session.isAuthenticated || session.isBootstrapping) return;

    const pc = modalPreConfig;
    const editFromPc =
      pc?.editingTransactionId != null
        ? String(pc.editingTransactionId).trim()
        : "";
    const routeId = transactionRouteEditId;
    const editId = editFromPc || (routeId ? String(routeId) : "");
    if (!editId) return;
    if (routeId && editFromPc && String(routeId) !== editFromPc) return;

    const hasEditorPayload =
      (pc?.desc != null && String(pc.desc).trim() !== "") ||
      (pc?.valorInicial != null &&
        pc.valorInicial !== "" &&
        Number.isFinite(Number(pc.valorInicial)));
    if (hasEditorPayload) return;

    if (dataMode === "mock" && mockDataEnabled && /^\d+$/.test(editId)) {
      const dedupeMock = `mock|${editId}`;
      if (editTxHydrateKeyRef.current === dedupeMock) return;
      const tx = TRANSACTIONS.find((t) => String(t.id) === editId);
      if (!tx) return;
      editTxHydrateKeyRef.current = dedupeMock;
      const txMethod = modalPaymentKeyFromTransactionUi(tx);
      const isParcelado = tx.parcela && tx.parcela.total > 1;
      setModalPreConfig((p) => ({
        ...(p || {}),
        tipo: tx.val > 0 ? "receita" : "despesa",
        desc: tx.desc,
        cat: tx.cat,
        categoryTagId: tx.categoryTagId ?? null,
        method: txMethod,
        valorInicial: transactionUiValAbsForEdit(tx),
        recorre: tx.rec,
        editingTransactionId: tx.id,
        ...installmentEditDateFields(tx),
        cartaoId: tx.cartaoId != null ? tx.cartaoId : undefined,
        modalidade:
          txMethod === "credito"
            ? isParcelado
              ? "parcelado"
              : "avista"
            : undefined,
        parcelas: isParcelado ? tx.parcela.total : undefined,
        accountId: tx.accountId ?? null,
      }));
      return;
    }

    if (dataMode !== "live") return;
    const orgId = organizationId;
    if (!orgId) return;
    // API pode usar id numérico ou UUID na URL — ambos suportados em GET /transactions/:id
    if (!isUuidString(editId) && !/^\d+$/.test(editId)) return;

    const dedupeKey = `${orgId}|${editId}`;
    if (editTxHydrateKeyRef.current === dedupeKey) return;
    editTxHydrateKeyRef.current = dedupeKey;

    let cancelled = false;
    getTransaction(editId, orgId)
      .then((raw) => {
        if (cancelled) return;
        const ui = mapApiTransactionToUi(raw);
        const txMethod = modalPaymentKeyFromTransactionUi(ui);
        const isParcelado = ui.parcela && ui.parcela.total > 1;
        const isRefund = ui.type === "refund";
        setModalPreConfig((p) => ({
          ...(p || {}),
          // Estorno é dinheiro voltando — `ui.val` vem positivo (mesmo sinal
          // de receita) — mas o toggle/aba de estorno só existe dentro da
          // aba Despesa, então o tipo tem que ser forçado aqui.
          tipo: isRefund ? "despesa" : ui.val > 0 ? "receita" : "despesa",
          desc: ui.desc,
          cat: ui.cat,
          categoryTagId: ui.categoryTagId ?? null,
          categoryTagIsActive: ui.categoryTagIsActive !== false,
          method: txMethod,
          valorInicial: transactionUiValAbsForEdit(ui),
          recorre: ui.rec,
          editingTransactionId: ui.id,
          ...installmentEditDateFields(ui),
          cartaoId: ui.cartaoId != null ? ui.cartaoId : undefined,
          modalidade:
            txMethod === "credito"
              ? isParcelado
                ? "parcelado"
                : "avista"
              : undefined,
          parcelas: isParcelado ? ui.parcela.total : undefined,
          tags: ui.tags ?? [],
          detailTagIds: ui.detailTagIds ?? [],
          detailTagDisplayById: ui.detailTagDisplayById ?? {},
          detailTagMetaById: ui.detailTagMetaById ?? {},
          accountId: ui.accountId ?? null,
          currency: ui.currency ?? null,
          // Estado tal como veio da API, para o submit enviar só o que o usuário mexeu.
          // Sem isso o backend recebe o pacote inteiro e precisa adivinhar o que mudou —
          // comparando contra valores que chegam derivados (fincla-api#90).
          editBaseline: buildEditBaselineFromUi(ui),
          isEstorno: isRefund,
          refundOfTransactionId: ui.refundOfTransactionId ?? null,
        }));

        // O vínculo existe (`refundOfTransactionId`), mas a compra original
        // não vem no payload do estorno — precisa de um segundo fetch pra
        // popular o card "Estornando a compra".
        if (isRefund && ui.refundOfTransactionId != null) {
          const refundLinkKey = dedupeKey;
          refundLinkFetchKeyRef.current = refundLinkKey;
          getTransaction(ui.refundOfTransactionId, orgId)
            .then((originalRaw) => {
              if (refundLinkFetchKeyRef.current !== refundLinkKey) return;
              const originalUi = mapApiTransactionToUi(originalRaw);
              setModalPreConfig((p) => ({
                ...(p || {}),
                refundLinkedTx: buildRefundLinkedTxFromUi(originalUi),
              }));
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        editTxHydrateKeyRef.current = null;
      });
    return () => {
      cancelled = true;
      editTxHydrateKeyRef.current = null;
    };
  }, [
    txModalOpen,
    dataMode,
    mockDataEnabled,
    session.isAuthenticated,
    session.isBootstrapping,
    organizationId,
    modalPreConfig,
    transactionRouteEditId,
  ]);

  return {
    txModalOpen,
    novaRecorrenciaModal,
    modalPreConfig,
    setModalPreConfig,
    openTxModal,
    closeTxModal,
  };
}
