import {
  getMyOrganizations,
  getOrganizationMembers,
  listOrganizationInvitations,
} from "../../../api/organizations";
import { listWhatsAppConnections } from "../../../api/whatsappConnections";

/**
 * O que a pessoa pode remover depois de trocar a senha, por conta em que ela é DONA: todos os números ativos, os
 * membros (menos ela e menos as outras donas) e os convites pendentes. O servidor só deixa a dona desvincular número,
 * remover membro e cancelar convite, então contas em que ela é só membro e contas de cliente do consultor ficam fora.
 * Contas sem nada para revisar não aparecem.
 */
export async function loadAccessReview(user) {
  const owned = (await getMyOrganizations()).organizations.filter((item) => item?.membership?.role === "owner");
  const sections = await Promise.all(owned.map(async ({ organization }) => {
    const [phones, members, invites] = await Promise.all([
      listWhatsAppConnections(organization.id),
      getOrganizationMembers(organization.id),
      listOrganizationInvitations(organization.id),
    ]);
    return {
      organizationId: organization.id,
      name: organization.name,
      phones: phones.connections.filter((c) => c.is_active),
      members: members.members.filter((m) => m.user_id !== user?.id && m.role !== "owner"),
      invites: invites.invitations.filter((i) => i.status === "pending"),
    };
  }));
  return sections.filter((s) => s.phones.length + s.members.length + s.invites.length > 0);
}
