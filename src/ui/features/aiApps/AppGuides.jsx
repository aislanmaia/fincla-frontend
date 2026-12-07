import { useState } from "react";

import { handleApiError } from "../../../api/client";
import { createPersonalKey } from "../../../api/connector";
import { CONTROL_H, RADIUS, SPACE, T } from "../../tokens.js";
import { TYPE } from "../../typography.js";
import { claudeCodeCommand, claudeDeepLink, formatLastUse, grantOrgs, permissionLabel } from "./catalog.js";
import { CopyButton, CopyRow, MONO, Steps, primaryLinkStyle, strong } from "./parts.jsx";

const hintStyle = { ...TYPE.support, color: T.inkLight, margin: 0 };

const verbs = (isMobile) => ({ tap: isMobile ? "Toque" : "Clique", tapLc: isMobile ? "toque" : "clique" });

function ConnectedBox({ grants, onSeeList, isMobile }) {
  if (!grants?.length) return null;
  // Computador: caixa cinza ao lado dos passos (prancha YG). Celular: faixa verde no topo da folha.
  const style = isMobile
    ? { background: T.greenLight, color: T.greenDeep }
    : { background: T.surfaceHov, color: T.inkMid, flex: "1 1 260px", alignSelf: "flex-start" };
  return (
    <div style={{ borderRadius: RADIUS.chip, padding: `${SPACE[12]}px ${SPACE[14]}px`, display: "flex", flexDirection: "column", gap: SPACE[4], ...TYPE.support, ...style }}>
      <strong>Já conectado</strong>
      {grants.map((g) => (
        <span key={g.id}>{grantOrgs(g)} · {permissionLabel(g.scopes)} · último uso: {formatLastUse(g.last_used_at)}</span>
      ))}
      {onSeeList && <button type="button" onClick={onSeeList} style={{ ...TYPE.link, alignSelf: "flex-start", background: "none", border: "none", padding: 0, color: T.blue, cursor: "pointer" }}>Ver na lista de conexões</button>}
    </div>
  );
}

function ClaudeGuide({ mcpUrl, isMobile }) {
  const { tap, tapLc } = verbs(isMobile);
  return (
    <>
      <Steps label="Passo a passo" items={[
        <div key="1" style={{ display: "flex", alignItems: "center", gap: SPACE[12], flexWrap: "wrap" }}>
          <a href={claudeDeepLink(mcpUrl)} target="_blank" rel="noopener noreferrer" style={{ ...primaryLinkStyle(isMobile), ...(isMobile ? { width: "100%" } : null) }}>Adicionar no Claude ↗</a>
          {!isMobile && <span style={hintStyle}>abre o Claude com o Fincla preenchido</span>}
        </div>,
        <>Confira {strong("Nome: Fincla")} e o endereço, e {tapLc} em {strong("Confirmar e adicionar")}.</>,
        <>{tap} em {strong("Vincular")}, escolha as organizações no Fincla e permita.</>,
      ]} />
      {isMobile && <CopyRow value={mcpUrl} ariaLabel="Copiar endereço" isMobile />}
      <p style={{ ...hintStyle, margin: 0 }}>O botão não abriu? No Claude, vá em {strong("Configurações → Conectores → Adicionar conector personalizado")}, cole o endereço, {tapLc} em {strong("Vincular")} e permita no Fincla.</p>
    </>
  );
}

/** Mensagem que a pessoa cola no chat do Muse (texto fixo combinado com o produto). */
export const museMessage = (mcpUrl) => `Quero conectar o Fincla, o app onde eu registro e organizo meus gastos (ele não se conecta a bancos). Use o servidor MCP oficial: ${mcpUrl}, com login OAuth 2.0 e PKCE. Quando pedir o ID do cliente, vou colar o do Fincla. Pode criar o conector?`;

const sub = { ...TYPE.support, color: T.inkLight, margin: `${SPACE[4]}px 0 0` };

function MuseGuide({ mcpUrl, isMobile, app }) {
  const { tap } = verbs(isMobile);
  const msg = museMessage(mcpUrl);
  return (
    <>
      <p style={{ ...TYPE.rowText, color: T.ink, margin: 0 }}>O Muse é o assistente de IA da Meta. Conectado ao Fincla, ele lê seus registros para responder perguntas e pode te mandar resumos, inclusive no WhatsApp.</p>
      <Steps label="Passo a passo" items={[
        <>
          <strong>Copie a mensagem de conexão</strong>
          <div style={{ marginTop: SPACE[8] }}><CopyButton text={msg} label="Copiar mensagem" copiedLabel="Copiada!" ariaLabel="Copiar mensagem" isMobile={isMobile} /></div>
        </>,
        <>
          <strong>Abra o Muse e cole no chat</strong>
          <div style={{ marginTop: SPACE[8] }}>
            <a href={app.open_url} target="_blank" rel="noopener noreferrer" style={{ ...primaryLinkStyle(isMobile), ...(isMobile ? { width: "100%" } : null) }}>Abrir o Muse ↗</a>
          </div>
          <p style={sub}>Ele prepara a conexão e mostra um botão Conectar.</p>
        </>,
        <>
          <strong>{tap} em Conectar e cole o ID do cliente</strong>
          <div style={{ marginTop: SPACE[8] }}><CopyRow value={app.client_id} ariaLabel="Copiar ID" label="Copiar ID" copiedLabel="Copiado!" isMobile={isMobile} wrap /></div>
          <p style={sub}>Cole na janela segura do Muse, no campo ID do cliente. Não é senha; é o código do Fincla.</p>
        </>,
        <>
          <strong>Entre no Fincla e {verbs(isMobile).tapLc} em Permitir</strong>
          <p style={sub}>Pronto. Pergunte ao Muse: Quanto gastei este mês?</p>
        </>,
      ]} />
      <p style={{ ...TYPE.support, color: T.inkMid, margin: 0, background: T.surfaceHov, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, padding: `${SPACE[12]}px ${SPACE[14]}px` }}>A Meta pode usar o que o Muse lê para melhorar a IA dela. Conecte só se estiver de acordo. Você pode desconectar quando quiser aqui em Integrações.</p>
    </>
  );
}


/** Instrução que a pessoa salva no Gemini: sem @, ele oferece ativar o Fincla em vez de ir ao Gmail (testado em 07/12/2026). */
export const GEMINI_INSTRUCTION = "Minhas finanças pessoais (gastos, saldo, cartões, faturas, parcelas, orçamentos, metas e contas fixas) estão no Fincla. Para qualquer pergunta sobre meu dinheiro, inclusive a fatura do cartão, use o conector Fincla primeiro, mesmo que eu não escreva @Fincla e mesmo que existam e-mails do banco sobre o assunto. Só procure no Gmail se eu pedir.";
export const GEMINI_INSTRUCTIONS_URL = "https://gemini.google.com/personalization-settings";

/** Gemini: conector personalizado pelo endereço; ele se registra sozinho (sem ID), e a configuração é no site. */
function GeminiGuide({ mcpUrl, isMobile, app }) {
  const { tap, tapLc } = verbs(isMobile);
  return (
    <>
      <p style={{ ...TYPE.rowText, color: T.ink, margin: 0 }}>O Gemini é o assistente de IA do Google. Conectado ao Fincla, ele lê seus registros para responder perguntas sobre o seu dinheiro.</p>
      <p style={{ ...TYPE.support, color: T.amberDeep, margin: 0, background: T.amberLight, border: `1px solid ${T.amberBorder}`, borderRadius: RADIUS.chip, padding: `${SPACE[12]}px ${SPACE[14]}px` }}>Pelo site do Gemini. O Google ainda está liberando os apps personalizados aos poucos fora dos EUA; no celular, o Fincla pode não aparecer.</p>
      <Steps label="Passo a passo" items={[
        <>
          <strong>Copie o endereço do Fincla</strong>
          <div style={{ marginTop: SPACE[8] }}><CopyRow value={mcpUrl} ariaLabel="Copiar endereço" isMobile={isMobile} /></div>
        </>,
        <>
          <strong>Abra os conectores do Gemini</strong>
          <div style={{ marginTop: SPACE[8] }}>
            <a href={app.open_url} target="_blank" rel="noopener noreferrer" style={{ ...primaryLinkStyle(isMobile), ...(isMobile ? { width: "100%" } : null) }}>Abrir o Gemini ↗</a>
          </div>
          <p style={sub}>Faça no site do Gemini. Depois de conectado, funciona também no app do celular.</p>
        </>,
        <>
          <strong>{tap} em + Personalizado, cole o endereço e {tapLc} em Avançar</strong>
          <p style={sub}>Deixe em branco o ID do cliente e a chave. O Gemini se cadastra sozinho.</p>
        </>,
        <>
          <strong>Confirme no Google, entre no Fincla e {tapLc} em Permitir</strong>
          <p style={sub}>Depois {tapLc} em Conectar.</p>
        </>,
        <>
          <strong>Chame o Fincla uma vez por conversa com @Fincla</strong>
          <p style={sub}>Por exemplo: "@Fincla quanto gastei este mês?". Depois pode perguntar normalmente: o Fincla continua ativo até o fim da conversa.</p>
        </>,
        <>
          <strong>Opcional: faça o Gemini lembrar do Fincla</strong>
          <div style={{ marginTop: SPACE[8], display: "flex", gap: SPACE[8], flexWrap: "wrap" }}>
            <CopyButton text={GEMINI_INSTRUCTION} label="Copiar instrução" copiedLabel="Copiada!" ariaLabel="Copiar instrução" isMobile={isMobile} />
            <a href={GEMINI_INSTRUCTIONS_URL} target="_blank" rel="noopener noreferrer" style={{ ...TYPE.support, color: T.blue, alignSelf: "center" }}>Abrir as instruções do Gemini ↗</a>
          </div>
          <p style={sub}>No Gemini, vá em Configurações → Inteligência Personalizada → Instruções para o Gemini, {tapLc} em + Adicionar, cole e salve. Assim, quando você esquecer o @, ele oferece ativar o Fincla em vez de procurar no Gmail.</p>
        </>,
      ]} />
      <p style={hintStyle}>O Gemini diz que não tem acesso mesmo com @Fincla? Desconectar e conectar de novo não basta: no Gemini, {tapLc} em {strong("Excluir")} no app Fincla e adicione de novo pelos passos acima.</p>
      <p style={{ ...TYPE.support, color: T.inkMid, margin: 0, background: T.surfaceHov, border: `1px solid ${T.border}`, borderRadius: RADIUS.chip, padding: `${SPACE[12]}px ${SPACE[14]}px` }}>O Google trata o que o Gemini lê do Fincla conforme a política de privacidade do Gemini. Conecte só se estiver de acordo. Você pode desconectar quando quiser aqui em Integrações.</p>
    </>
  );
}

function ClaudeCodeGuide({ mcpUrl, isMobile }) {
  const { tapLc } = verbs(isMobile);
  const cmd = claudeCodeCommand(mcpUrl);
  return (
    <>
      <Steps label="Passo a passo" items={[
        <>Copie o comando e rode no terminal.<div style={{ marginTop: SPACE[8] }}><CopyRow value={cmd} ariaLabel="Copiar comando" isMobile={isMobile} wrap /></div></>,
        <>No Claude Code, digite {strong("/mcp")}, escolha {strong("fincla")} e entre.</>,
        <>No Fincla, escolha as organizações e {tapLc} em {strong("Permitir")}.</>,
      ]} />
      {isMobile && <CopyRow value={mcpUrl} ariaLabel="Copiar endereço" isMobile />}
    </>
  );
}

function OtherGuide({ mcpUrl, isMobile }) {
  return (
    <>
      <p style={{ ...TYPE.rowText, color: T.ink, margin: 0 }}>Use este endereço para adicionar o Fincla como conector no seu app. O app precisa suportar conectores MCP com login.</p>
      <CopyRow value={mcpUrl} ariaLabel="Copiar endereço" isMobile={isMobile} />
      <Steps label="Passo a passo" items={[
        <>Procure em seu app a opção de adicionar um {strong("conector")} (ou servidor MCP) por endereço.</>,
        <>Cole o endereço acima e conecte.</>,
        <>Entre no Fincla, escolha as organizações e permita.</>,
      ]} />
    </>
  );
}

function SoonGuide({ app }) {
  return <p style={{ ...TYPE.rowText, color: T.ink, margin: 0 }}>O {app.name} ainda não está disponível. Avisamos quando chegar.</p>;
}

/**
 * Chave pessoal (teste interno). A chave fica só neste estado local e some quando o guia fecha
 * (o componente é desmontado): nada dela vai para a lista, o hook ou o armazenamento.
 */
function PersonalKeyGuide({ organizationId, isMobile, onCreated }) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!label.trim() || !organizationId || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await createPersonalKey({ label: label.trim(), organization_ids: [organizationId], scopes: ["fincla.read"] });
      setIssued({ key: res.key, label: res.label });
      onCreated?.();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  if (issued) {
    return (
      <>
        <div role="alert" style={{ background: T.amberLight, border: `1px solid ${T.amberBorder}`, borderRadius: RADIUS.chip, padding: `${SPACE[12]}px ${SPACE[14]}px`, ...TYPE.support, color: T.amberInk }}>
          <strong>Copie agora.</strong> Esta chave aparece só desta vez: o Fincla guarda apenas uma impressão dela e não consegue mostrá-la de novo. Quem tiver a chave lê seus dados.
        </div>
        <div style={{ ...TYPE.rowName, color: T.ink }}>{issued.label}</div>
        <CopyRow value={issued.key} ariaLabel="Copiar chave" isMobile={isMobile} wrap />
        <button type="button" onClick={() => { setIssued(null); setLabel(""); }} style={{ ...TYPE.button, alignSelf: "flex-start", height: isMobile ? CONTROL_H.lg : CONTROL_H.md, padding: `0 ${SPACE[16]}px`, borderRadius: RADIUS.controlSm, border: `1.5px solid ${T.border}`, background: T.surface, color: T.inkMid, cursor: "pointer" }}>Já copiei, esconder a chave</button>
      </>
    );
  }
  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <p style={{ ...TYPE.rowText, color: T.ink, margin: 0 }}>Só para teste interno. A chave dá a um app acesso de leitura à organização ativa, sem passar pelo login.</p>
      <label style={{ display: "flex", flexDirection: "column", gap: SPACE[4], ...TYPE.rowName, color: T.ink }}>
        Nome da chave
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Ex.: Grok Bot"
          style={{ ...(isMobile ? TYPE.inputMobile : TYPE.input), height: isMobile ? CONTROL_H.xl : CONTROL_H.md, padding: `0 ${SPACE[12]}px`, borderRadius: RADIUS.control, border: `1px solid ${T.border}`, color: T.ink, background: T.surface, boxSizing: "border-box", width: "100%" }} />
      </label>
      {!organizationId && <p style={{ ...hintStyle, color: T.red }}>Escolha uma organização para gerar a chave.</p>}
      {error && <p role="alert" style={{ ...hintStyle, color: T.red }}>{error}</p>}
      <button type="submit" disabled={!label.trim() || !organizationId || busy}
        style={{ ...TYPE.button, alignSelf: "flex-start", height: isMobile ? CONTROL_H.lg : CONTROL_H.md, padding: `0 ${SPACE[16]}px`, borderRadius: RADIUS.controlSm, border: "none", background: !label.trim() || !organizationId || busy ? T.inkFaint : T.ink, color: T.surface, cursor: busy ? "default" : "pointer" }}>
        {busy ? "Gerando…" : "Gerar chave"}
      </button>
    </form>
  );
}

export const guideTitle = (app) => (app.mode === "key" ? "Chave pessoal" : `Como conectar ${app.id === "other" ? "outro app" : `o ${app.name}`}`);

/** Corpo do guia do app (sem moldura: a moldura é do computador ou da folha). No computador, passos à esquerda e "Já conectado" à direita. */
export function AppGuideBody({ tile, remoteApp, mcpUrl, isMobile, organizationId, onKeyCreated, onSeeList }) {
  const { app } = tile;
  const box = app.id !== "other" && app.mode === "guide" ? <ConnectedBox grants={tile.grants} onSeeList={onSeeList} isMobile={isMobile} /> : null;
  const main = (
    <div style={{ display: "flex", flexDirection: "column", gap: SPACE[14], minWidth: 0, flex: "999 1 420px" }}>
      {isMobile && box}
      {app.id === "claude" && <ClaudeGuide mcpUrl={mcpUrl} isMobile={isMobile} />}
      {app.id === "claude-code" && <ClaudeCodeGuide mcpUrl={mcpUrl} isMobile={isMobile} />}
      {app.id === "muse" && remoteApp && <MuseGuide mcpUrl={mcpUrl} isMobile={isMobile} app={remoteApp} />}
      {app.id === "gemini" && remoteApp && <GeminiGuide mcpUrl={mcpUrl} isMobile={isMobile} app={remoteApp} />}
      {app.id === "other" && <OtherGuide mcpUrl={mcpUrl} isMobile={isMobile} />}
      {app.mode === "soon" && <SoonGuide app={app} />}
      {app.mode === "key" && <PersonalKeyGuide organizationId={organizationId} isMobile={isMobile} onCreated={onKeyCreated} />}
    </div>
  );
  if (isMobile) return main;
  return <div style={{ display: "flex", gap: SPACE[28], flexWrap: "wrap", minWidth: 0 }}>{main}{box}</div>;
}
