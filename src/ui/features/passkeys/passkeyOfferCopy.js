import { getPasskeyKind } from "./passkeyPlatform.js";

/**
 * Textos do convite por método. `icon` escolhe o desenho ("fingerprint" | "face").
 * `fast`/`stays`/`password` são os três tópicos; `stays` e `fast` levam o trecho em negrito separado.
 */
const FINGERPRINT = {
  icon: "fingerprint",
  title: "Entre com a sua digital",
  text: ["Na próxima vez, é só encostar o dedo.", "Sem digitar senha."],
  fast: ["Mais rápido.", " Um toque e você já está dentro."],
  stays: ["Sua digital fica no celular.", " O Fincla não recebe nem guarda."],
  password: ["A senha continua valendo.", " Use quando quiser."],
  accept: "Ativar digital",
  busyTitle: "Ativando sua digital…",
  busyText: ["Encoste o dedo no leitor quando", "o celular pedir."],
  errorText: "Sua digital não foi salva e nada mudou na sua conta.",
  doneTitle: "Pronto! Digital ativada",
  loginLabel: "Entrar com digital",
  step2: "Encoste o dedo no leitor. Pronto.",
};

const FACE = {
  icon: "face",
  title: "Entre com o Face ID",
  text: ["Na próxima vez, é só olhar para o iPhone.", "Sem digitar senha."],
  fast: ["Mais rápido.", " Um olhar e você já está dentro."],
  stays: ["Seu rosto fica no iPhone.", " O Fincla não recebe nem guarda."],
  password: ["A senha continua valendo.", " Use quando quiser."],
  accept: "Ativar Face ID",
  busyTitle: "Ativando o Face ID…",
  busyText: ["Olhe para o iPhone", "quando ele pedir."],
  errorText: "Seu Face ID não foi salvo e nada mudou na sua conta.",
  doneTitle: "Pronto! Face ID ativado",
  loginLabel: "Entrar com Face ID",
  step2: "Olhe para o iPhone. Pronto.",
};

/** Mac e navegadores de computador: o aparelho não diz qual biometria tem, então o texto não nomeia o dedo nem o rosto. */
const GENERIC = {
  icon: "fingerprint",
  title: "Entre com a sua biometria",
  text: ["Na próxima vez, é só confirmar com a biometria.", "Sem digitar senha."],
  fast: ["Mais rápido.", " Um toque e você já está dentro."],
  stays: ["Sua biometria fica neste aparelho.", " O Fincla não recebe nem guarda."],
  password: ["A senha continua valendo.", " Use quando quiser."],
  accept: "Ativar biometria",
  busyTitle: "Ativando sua biometria…",
  busyText: ["Confirme com a biometria", "quando o aparelho pedir."],
  errorText: "Sua biometria não foi salva e nada mudou na sua conta.",
  doneTitle: "Pronto! Biometria ativada",
  loginLabel: "Entrar com biometria",
  step2: "Confirme com a biometria. Pronto.",
};

export function getOfferCopy(env) {
  const kind = getPasskeyKind(env);
  if (kind === "face-id") return FACE;
  if (kind === "fingerprint") return FINGERPRINT;
  return GENERIC;
}
