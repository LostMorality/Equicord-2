import { refreshMessageAccessories } from "@api/MessageAccessories";
import { ChannelStore, PermissionStore, UserStore } from "@api/Stores";
import { PermissionsBits } from "@utils/constants";

interface LinkTarget {
    channelId: string;
    parentId?: string;
    guildId?: string;
    sources: Set<string>;
}

export function linkedChannelEvents(targets: Map<string, LinkTarget>) {
    function refresh({ id }: { id: string }, event = "") {
        if (!id) return;
        const sources = new Set<string>();
        for (const [key, target] of targets) {
            if (target.channelId !== id && target.guildId !== id && target.parentId !== id) continue;
            if (event.endsWith("_DELETE")) targets.delete(key);
            for (const source of target.sources) sources.add(source);
        }
        for (const source of sources) refreshMessageAccessories(source);
    }

    function refreshGuild({ guild_id }: { guild_id: string }) {
        refresh({ id: guild_id });
    }

    function refreshMember(data: Record<string, any>) {
        if (!targets.size) return;
        const id = data.user?.id ?? data.user_id;
        if (id && id === UserStore.getCurrentUser()?.id) refresh({ id: data.guild_id });
    }

    return {
        CHANNEL_UPDATE: refresh,
        CHANNEL_DELETE: refresh,
        THREAD_UPDATE: refresh,
        THREAD_DELETE: refresh,
        GUILD_CREATE: refresh,
        GUILD_UPDATE: refresh,
        GUILD_DELETE: refresh,
        GUILD_ROLE_CREATE: refreshGuild,
        GUILD_ROLE_UPDATE: refreshGuild,
        GUILD_ROLE_DELETE: refreshGuild,
        GUILD_MEMBER_ADD: refreshMember,
        GUILD_MEMBER_UPDATE: refreshMember,
        GUILD_MEMBER_REMOVE: refreshMember,
        GUILD_MEMBERS_CHUNK({ guild_id, members }: Record<string, any>) {
            if (!targets.size || !Array.isArray(members)) return;
            const self = UserStore.getCurrentUser()?.id;
            if (self && members.some(member => (member?.user?.id ?? member?.user_id) === self)) refresh({ id: guild_id });
        },
    };
}

export function linkedChannel(channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return;
    if (channel.type === 1 || channel.type === 3 || PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel)) return channel;
}

export function messageLinks(content: string, ancestors: readonly string[] = []) {
    const links = new Map<string, string>();
    if (!content.includes("/channels/")) return links;
    const text = content.replace(/\|\|[\s\S]*?(?:\|\||$)|\x60{3}[\s\S]*?(?:\x60{3}|$)|\x60{2}[^\n]*?\x60{2}|\x60[^\x60\n]*\x60/g, " ");
    for (const [, channelId, messageId] of text.matchAll(/(?<![<\\])https?:\/\/(?:\w+\.)?discord(?:app)?\.com\/channels\/(?:\d{17,20}|@me)\/(\d{17,20})\/(\d{17,20})\b/g)) {
        if (!ancestors.includes(messageId) && !links.has(messageId)) links.set(messageId, channelId);
        if (links.size === 5) break;
    }
    return links;
}
