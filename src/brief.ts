/** First sentence only: long blocks of text put the player off. */
export const brief = (s: string) => s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s;
