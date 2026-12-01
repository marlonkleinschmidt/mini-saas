// §17.1 / §17.6 — factory do modelo (somente no worker). A chave da OpenAI é exigida sob demanda: a
// api e o scheduler não montam o secret (§9.4). Modelo `gpt-5.5-mini` (D-11, via OPENAI_MODEL).
import { ChatOpenAI } from '@langchain/openai';

import { config, requireConfig } from '../../core/config.js';

/** Limite de tokens de saída por uso (§17.6). */
export const MAX_OUTPUT_TOKENS = { chat: 800, summary: 1200 } as const;

export function createChatModel(use: keyof typeof MAX_OUTPUT_TOKENS): ChatOpenAI {
  return new ChatOpenAI({
    model: config.OPENAI_MODEL,
    apiKey: requireConfig('OPENAI_API_KEY'),
    streaming: true,
    timeout: 60_000,
    maxRetries: 2,
    maxTokens: MAX_OUTPUT_TOKENS[use],
  });
}
