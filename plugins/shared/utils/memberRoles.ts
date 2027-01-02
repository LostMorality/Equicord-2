export const memberRoles = new Map<string, string[] | null>();

export function updateMember(guildId: string, member: Record<string, any>, removed = false) {
    const userId = member?.user?.id ?? member?.user_id;
    if (!guildId || !userId || (!removed && !Array.isArray(member.roles))) return false;
    const key = guildId + ":" + userId;
    const previous = memberRoles.get(key);
    if (removed ? previous === null : previous && previous.length === member.roles.length
        && previous.every((role, i) => role === member.roles[i])) return false;
    memberRoles.delete(key);
    memberRoles.set(key, removed ? null : member.roles);
    if (memberRoles.size > 4096) memberRoles.delete(memberRoles.keys().next().value!);
    return true;
}

function updateMembers(guildId: string, members: unknown, voices?: unknown) {
    let changed = false;
    if (Array.isArray(voices)) {
        for (const voice of voices) {
            if (voice?.member && updateMember(guildId, { user_id: voice.user_id, ...voice.member })) changed = true;
        }
    }
    if (Array.isArray(members)) {
        for (const member of members) if (updateMember(guildId, member)) changed = true;
    }
    return changed;
}

export function memberRoleEvents(refresh: (userId?: string) => void = () => {}): Record<string, Equicord.Listener> {
    function memberChanged(data: Record<string, any>, event: string) {
        if (!updateMember(data.guild_id, data, event === "GUILD_MEMBER_REMOVE")) return;
        refresh(data.user?.id ?? data.user_id);
    }

    function clearGuild({ id }: { id: string }) {
        const count = memberRoles.size;
        for (const key of memberRoles.keys()) {
            if (key.startsWith(id + ":")) memberRoles.delete(key);
        }
        if (memberRoles.size !== count) refresh();
    }

    return {
        READY() {
            memberRoles.clear();
            refresh();
        },
        READY_SUPPLEMENTAL({ guilds, merged_members }) {
            if (!Array.isArray(guilds)) return;
            let changed = false;
            for (const [index, guild] of guilds.entries()) {
                if (guild?.id && updateMembers(guild.id, merged_members?.[index], guild.voice_states)) changed = true;
            }
            if (changed) refresh();
        },
        PASSIVE_UPDATE_V1({ guild_id, members, voice_states }) {
            if (updateMembers(guild_id, members, voice_states)) refresh();
        },
        PASSIVE_UPDATE_V2({ guild_id, updated_members, updated_voice_states }) {
            if (updateMembers(guild_id, updated_members, updated_voice_states)) refresh();
        },
        VOICE_STATE_UPDATE({ guild_id, user_id, member }) {
            if (member) memberChanged({ guild_id, user_id, ...member }, "VOICE_STATE_UPDATE");
        },
        GUILD_CREATE: clearGuild,
        GUILD_DELETE: clearGuild,
        GUILD_MEMBER_ADD: memberChanged,
        GUILD_MEMBER_UPDATE: memberChanged,
        GUILD_MEMBER_REMOVE: memberChanged,
        GUILD_MEMBERS_CHUNK({ guild_id, members }) {
            if (updateMembers(guild_id, members)) refresh();
        },
        GUILD_MEMBER_LIST_UPDATE({ guild_id, ops }) {
            if (!Array.isArray(ops)) return;
            let changed = false;
            for (const op of ops) {
                for (const item of Array.isArray(op.items) ? op.items : [op.item]) {
                    if (item?.member && updateMember(guild_id, item.member)) changed = true;
                }
            }
            if (changed) refresh();
        },
        GUILD_ROLE_CREATE: () => refresh(),
        GUILD_ROLE_UPDATE: () => refresh(),
        GUILD_ROLE_DELETE({ guild_id, role_id }) {
            for (const [key, roles] of memberRoles) {
                if (key.startsWith(guild_id + ":") && roles?.includes(role_id))
                    memberRoles.set(key, roles.filter(id => id !== role_id));
            }
            refresh();
        },
    };
}
