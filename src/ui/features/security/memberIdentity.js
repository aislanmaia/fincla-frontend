/**
 * Como mostrar um membro de outra pessoa: nome completo e, abaixo, o e-mail; sem nome, só o e-mail; sem nenhum dos
 * dois (o servidor só os envia à dona da conta), o texto de sempre. `detail` é `null` quando não há segunda linha.
 */
export function memberIdentity(member) {
  const name = [member?.first_name, member?.last_name].map((p) => p?.trim()).filter(Boolean).join(" ");
  const email = member?.email?.trim() || null;
  if (name) return { label: name, detail: email };
  if (email) return { label: email, detail: null };
  return { label: `Participante (${String(member?.user_id ?? "").slice(0, 8)}…)`, detail: null };
}
