import {
  getMyOrganizations,
  getOrganizationMembers,
  listOrganizationInvitations,
} from "../../../api/organizations";
import { listWhatsAppConnections } from "../../../api/whatsappConnections";
import { personalOrganizations } from "../auth/personalOrganizations.js";

/**
 * O que a pessoa pode remover depois de trocar a senha, por conta:
 * - conta em que é dona: todos os números ativos, os membros (menos ela e menos as outras donas) e os convites pendentes;
 * - conta em que é só membro: apenas o número que ela mesma vinculou.
 * Contas de cliente do consultor ficam de fora. Contas sem nada para revisar não aparecem.
 */
export async function loadAccessReview(user) {
  const mine = personalOrganizations((await getMyOrganizations()).organizations);
  const sections = await Promise.all(mine.map(async ({ organization, membership }) => {
    const isOwner = membership.role === "owner";
    const [phones, members, invites] = await Promise.all([
      listWhatsAppConnections(organization.id),
      isOwner ? getOrganizationMembers(organization.id) : null,
      isOwner ? listOrganizationInvitations(organization.id) : null,
    ]);
    return {
      organizationId: organization.id,
      name: organization.name,
      phones: phones.connections.filter((c) => c.is_active && (isOwner || c.user_id === user?.id)),
      members: (members?.members ?? []).filter((m) => m.user_id !== user?.id && m.role !== "owner"),
      invites: (invites?.invitations ?? []).filter((i) => i.status === "pending"),
    };
  }));
  return sections.filter((s) => s.phones.length + s.members.length + s.invites.length > 0);
}
