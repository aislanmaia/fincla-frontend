/** Poses estáticas da Ana (public/ana). Pose por passo, mais as de estado. */
export const ANA_POSES = Object.freeze({
  waving: "/ana/acenando.webp",
  listening: "/ana/escutando.webp",
  card: "/ana/cartao.webp",
  laptop: "/ana/digitando-poster.webp",
  thinking: "/ana/pensativa.webp",
  explaining: "/ana/explicando.webp",
  inviting: "/ana/convidando.webp",
  celebrating: "/ana/comemorando.webp",
  apologizing: "/ana/desculpando.webp",
  phone: "/ana/celular.webp",
});

/** Texto alternativo por pose (útil, não decorativo). */
export const ANA_POSE_ALT = Object.freeze({
  waving: "Ana, a assistente do Fincla, acenando",
  listening: "Ana, a assistente do Fincla, ouvindo você",
  card: "Ana, a assistente do Fincla, segurando um cartão",
  laptop: "Ana, a assistente do Fincla, usando um notebook",
  thinking: "Ana, a assistente do Fincla, pensativa",
  explaining: "Ana, a assistente do Fincla, explicando",
  inviting: "Ana, a assistente do Fincla, convidando você",
  celebrating: "Ana, a assistente do Fincla, comemorando",
  apologizing: "Ana, a assistente do Fincla, pedindo desculpas",
  phone: "Ana, a assistente do Fincla, com um celular na mão",
});

/** Pose de cada passo (1 a 8). */
export const STEP_POSES = Object.freeze({
  0: "waving",
  1: "listening",
  2: "listening",
  3: "card",
  4: "laptop",
  5: "thinking",
  6: "listening",
  7: "phone",
  8: "celebrating",
});

export const ERROR_POSE = "apologizing";
export const DOUBT_POSE = "thinking";
/** "Configurar tudo depois": a Ana explica, em vez de comemorar. */
export const SKIP_POSE = "explaining";
export const INVITE_POSE = "inviting";

/** Largura padrão e variações (px). */
export const ANA_WIDTH = Object.freeze({ default: 116, done: 132, welcome: 172 });

export function poseForStep(step) {
  return STEP_POSES[step] ?? "waving";
}

/** Ana digitando: vídeo com fundo transparente (WebM VP9 com alfa); o quadro parado serve de reserva. */
export const ANA_LAPTOP_VIDEO = "/ana/digitando.webm?v=3";
/** Poses cujo corpo sai da área do círculo (braço com o celular, notebook na mesa): a moldura de baixo é mais larga. */
export const WIDE_POSES = Object.freeze(["phone", "laptop"]);
