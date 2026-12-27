import { mapUser } from '../github';

export const mapReaction = (reaction: {
  id: number;
  content: string;
  user: { login: string; avatar_url: string } | null;
}) => ({ id: reaction.id, content: reaction.content, user: mapUser(reaction.user) });
