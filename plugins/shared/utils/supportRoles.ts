import { refreshMessageAccessories } from "@api/MessageAccessories";

export const GUILD_ID = "1173279886065029291";
export const SUPPORT_CHANNEL_ID = "1297590739911573585";
export const HELPER_ROLE_ID = "1509542478905213088";

export const supportRoles = new Map<string, { helper?: boolean; rendered?: boolean; }>();

export function supportMember(id: string) {
    const member = supportRoles.get(id) ?? {};
    supportRoles.delete(id);
    supportRoles.set(id, member);
    if (supportRoles.size > 4096) supportRoles.delete(supportRoles.keys().next().value!);
    return member;
}

function memberChanged(member: Record<string, any>, event: string) {
    if (member.guild_id !== GUILD_ID) return;
    const id = member.user?.id ?? member.user_id;
    const removed = event === "GUILD_MEMBER_REMOVE";
    if (!id || (!removed && !Array.isArray(member.roles))) return;
    const helper = !removed && member.roles.includes(HELPER_ROLE_ID);
    const current = supportMember(id);
    if (current.helper === helper) return;
    current.helper = helper;
    if (current.rendered) refreshMessageAccessories();
}

export const supportEvents = {
    GUILD_MEMBER_ADD: memberChanged,
    GUILD_MEMBER_UPDATE: memberChanged,
    GUILD_MEMBER_REMOVE: memberChanged,
    GUILD_DELETE({ id }: { id: string; }) {
        if (id === GUILD_ID) supportRoles.clear();
    },
};
