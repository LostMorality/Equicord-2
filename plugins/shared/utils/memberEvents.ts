type Member = Record<string, any>;

export function memberEvents(update: (guildId: string, members: Member[]) => void): Record<string, Equicord.Listener> {
    function batch(guildId: string, members?: Member[], voices?: Member[]) {
        if (!guildId) return;
        const rows: Member[] = [];
        if (Array.isArray(voices)) {
            for (const voice of voices) {
                if (voice?.member) rows.push({ user_id: voice.user_id, ...voice.member });
            }
        }
        if (Array.isArray(members)) {
            for (const member of members) rows.push(member);
        }
        if (rows.length) update(guildId, rows);
    }

    function memberChanged(member: Member) {
        if (member.guild_id) update(member.guild_id, [member]);
    }

    return {
        READY_SUPPLEMENTAL({ guilds, merged_members }) {
            if (!Array.isArray(guilds)) return;
            for (const [index, guild] of guilds.entries()) {
                if (guild?.id) batch(guild.id, merged_members?.[index], guild.voice_states);
            }
        },
        PASSIVE_UPDATE_V1({ guild_id, members, voice_states }) {
            batch(guild_id, members, voice_states);
        },
        PASSIVE_UPDATE_V2({ guild_id, updated_members, updated_voice_states }) {
            batch(guild_id, updated_members, updated_voice_states);
        },
        VOICE_STATE_UPDATE(voice) {
            if (voice.member) batch(voice.guild_id, undefined, [voice]);
        },
        GUILD_MEMBER_ADD: memberChanged,
        GUILD_MEMBER_UPDATE: memberChanged,
        GUILD_MEMBER_REMOVE(member) {
            memberChanged({ ...member, roles: [], communication_disabled_until: null });
        },
        GUILD_MEMBERS_CHUNK({ guild_id, members }) {
            if (guild_id && Array.isArray(members)) update(guild_id, members);
        },
        GUILD_MEMBER_LIST_UPDATE({ guild_id, ops }) {
            if (!guild_id || !Array.isArray(ops)) return;
            const members = [];
            for (const op of ops) {
                if (op?.item?.member) members.push(op.item.member);
                if (Array.isArray(op?.items)) {
                    for (const item of op.items) if (item?.member) members.push(item.member);
                }
            }
            if (members.length) update(guild_id, members);
        },
    };
}
