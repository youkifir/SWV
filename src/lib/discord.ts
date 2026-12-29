import 'server-only';

// Работа с Discord API через бота (токен в DISCORD_BOT_TOKEN, сервер — DISCORD_GUILD_ID).
// Используется в админке: найти участника по нику или ID, получить список участников сервера.

const API = 'https://discord.com/api/v10';
const HASH = /^[a-z0-9_]{10,40}$/i; // хэши аватаров — только буквы/цифры/_

export type DiscordUser = { id: string; name: string; username: string; avatarUrl: string | null };

export class DiscordError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type RawUser = { id: string; username: string; global_name?: string | null; avatar?: string | null; bot?: boolean };
type RawMember = { user?: RawUser; nick?: string | null; avatar?: string | null };

export const isDiscordConfigured = () => Boolean(process.env.DISCORD_BOT_TOKEN && process.env.DISCORD_GUILD_ID);

// Принимает «123456789012345678» или упоминание «<@123456789012345678>»
export function parseDiscordId(input: string): string | null {
  const m = input.trim().match(/^(?:<@!?)?(\d{17,20})>?$/);
  return m ? m[1] : null;
}

async function discordGet(path: string) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw new DiscordError(503, 'Discord-бот не настроен: задайте DISCORD_BOT_TOKEN');

  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bot ${token}`, 'User-Agent': 'DiscordBot (swv-admin, 1.0)' },
    cache: 'no-store',
  });
  if (res.status === 404) throw new DiscordError(404, 'Не найдено');
  if (res.status === 401) throw new DiscordError(502, 'Неверный токен Discord-бота');
  if (res.status === 403) throw new DiscordError(502, 'У бота нет доступа: добавьте его на сервер и включите «Server Members Intent» в настройках бота');
  if (res.status === 429) throw new DiscordError(429, 'Discord просит подождать — повторите через несколько секунд');
  if (!res.ok) throw new DiscordError(502, `Ошибка Discord (${res.status})`);
  return res.json();
}

function toUser(member: RawMember, guildId?: string): DiscordUser | null {
  const u = member.user;
  if (!u) return null;
  const globalAvatar =
    u.avatar && HASH.test(u.avatar) ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=256` : null;
  const guildAvatar =
    guildId && member.avatar && HASH.test(member.avatar)
      ? `https://cdn.discordapp.com/guilds/${guildId}/users/${u.id}/avatars/${member.avatar}.png?size=256`
      : null;
  return {
    id: u.id,
    name: member.nick || u.global_name || u.username, // ник на сервере важнее глобального имени
    username: u.username,
    avatarUrl: guildAvatar ?? globalAvatar,
  };
}

export async function getDiscordUser(id: string): Promise<DiscordUser> {
  const guild = process.env.DISCORD_GUILD_ID;
  if (guild) {
    try {
      const user = toUser(await discordGet(`/guilds/${guild}/members/${id}`), guild);
      if (user) return user;
    } catch (err) {
      if (!(err instanceof DiscordError) || err.status !== 404) throw err;
    }
  }
  const raw: RawUser = await discordGet(`/users/${id}`);
  return toUser({ user: raw })!;
}

export async function searchDiscordMembers(query: string): Promise<DiscordUser[]> {
  const guild = process.env.DISCORD_GUILD_ID;
  if (!guild) throw new DiscordError(503, 'Для поиска по нику задайте DISCORD_GUILD_ID');
  const list: RawMember[] = await discordGet(
    `/guilds/${guild}/members/search?query=${encodeURIComponent(query)}&limit=8`
  );
  return list.map((m) => toUser(m, guild)).filter((u): u is DiscordUser => u !== null);
}

// Все участники сервера (без ботов), до 3000 человек. Требует «Server Members Intent» у бота.
export async function listGuildMembers(): Promise<DiscordUser[]> {
  const guild = process.env.DISCORD_GUILD_ID;
  if (!process.env.DISCORD_BOT_TOKEN || !guild) {
    throw new DiscordError(503, 'Discord не подключён: задайте DISCORD_BOT_TOKEN и DISCORD_GUILD_ID');
  }
  const out: DiscordUser[] = [];
  let after = '0';
  for (let page = 0; page < 3; page++) {
    const batch: RawMember[] = await discordGet(`/guilds/${guild}/members?limit=1000&after=${after}`);
    for (const m of batch) {
      if (m.user && !m.user.bot) {
        const u = toUser(m, guild);
        if (u) out.push(u);
      }
    }
    if (batch.length < 1000) break;
    after = batch[batch.length - 1].user?.id ?? after;
  }
  return out;
}
