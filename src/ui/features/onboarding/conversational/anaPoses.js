/** Poses estáticas da Ana (public/ana). Pose por passo, mais as de estado. */
export const ANA_POSES = Object.freeze({
  waving: "/ana/acenando.webp",
  listening: "/ana/escutando.webp",
  card: "/ana/cartao.webp",
  laptop: "/ana/laptop.webp",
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

/** Pose de cada passo (1 a 7). */
export const STEP_POSES = Object.freeze({
  0: "waving",
  1: "listening",
  2: "listening",
  3: "card",
  4: "laptop",
  5: "listening",
  6: "phone",
  7: "celebrating",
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
