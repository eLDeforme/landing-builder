import type { Section } from './model'

// Optional editor extension. A provider receives only the text selected for revision.
// This contract is intentionally independent of the exported runtime and SMTP credentials.
export type CopyInput = Pick<Section, 'kind' | 'kicker' | 'title' | 'text' | 'button'>
export interface CopyAssistant {
  name: string
  suggest(input: Readonly<CopyInput>, signal: AbortSignal): Promise<Partial<Omit<CopyInput, 'kind'>>>
}
export const copyAssistant: CopyAssistant | undefined = undefined
