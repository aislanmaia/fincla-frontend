/**
 * Organizações que pertencem ao app pessoal ("Minha conta") do usuário.
 *
 * `GET /memberships/my-organizations` devolve TODOS os vínculos do usuário,
 * inclusive os de consultor (`membership.role === "consultant"`), que são as
 * organizações dos CLIENTES que ele assessora. Essas nunca são "a conta dele":
 * o consultor enxerga os clientes pelo painel do consultor, não pelo app pessoal.
 *
 * O bug que isto trava: um consultor sem conta pessoal tinha como única
 * organização a do cliente, e a sessão a escolhia como ativa — "Minha conta"
 * abria o painel do cliente como se fosse o dele.
 *
 * `owner` e `member` continuam: quem foi convidado para uma org compartilhada
 * (`member`) usa o app pessoal nela.
 */
export function personalOrganizations(organizations) {
  return (organizations ?? []).filter((item) => item?.membership?.role !== "consultant");
}

/** Os vínculos de consultor: as contas de CLIENTE que podem ser abertas na visão do cliente (nunca "Minha conta"). */
export function consultantMemberships(organizations) {
  return (organizations ?? []).filter((item) => item?.membership?.role === "consultant");
}
