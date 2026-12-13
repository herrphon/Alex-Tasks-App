import { z } from 'zod'

export const workModes = ['Human-led', 'Collaborative', 'Delegable'] as const
export const repositorySchema = z.string().regex(/^[\w-]+\/[\w.-]+$/).refine(value => !['.', '..'].includes(value.split('/')[1]))
export const assignmentSchema = z.object({
  request_id: z.uuid(),
  repository: repositorySchema,
  requested_at: z.iso.datetime(),
  phase: z.enum(['prepared', 'submitted', 'linked']),
  issue_number: z.number().int().positive().safe().optional(),
}).passthrough().refine(value => value.phase === 'linked' ? !!value.issue_number : value.issue_number === undefined, 'Only linked assignments have an issue number')
export const assignmentsSchema = z.array(assignmentSchema).refine(values =>
  new Set(values.map(value => value.request_id)).size === values.length
  && new Set(values.filter(value => value.issue_number).map(value => `${value.repository.toLowerCase()}#${value.issue_number}`)).size === values.filter(value => value.issue_number).length,
'Assignment requests and issue references must be unique')
export type Assignment = z.infer<typeof assignmentSchema>
export type AssignmentDraft = { title: string; body: string }
export const reportSchema = z.object({
  attempt: z.string().trim().min(1).max(200),
  outcome: z.enum(['running', 'ready_for_review', 'blocked', 'failed']),
})
export type AssignmentReport = z.infer<typeof reportSchema> & { body: string; url: string; createdAt: string; author: string }
export type AssignmentIssue = {
  number: number; title: string; body: string; url: string; state: 'open' | 'closed';
  stateReason: string | null; updatedAt: string; report?: AssignmentReport; fetchedAt: string
}
export interface AssignmentClient {
  checkCreate(): Promise<void>
  create(title: string, body: string): Promise<AssignmentIssue>
  find(request: Assignment, parentId: string): Promise<AssignmentIssue | undefined>
  read(repository: string, number: number): Promise<AssignmentIssue>
}
/** Only a definitive rejection permits submitting this request again. */
export class AssignmentRejectedError extends Error {}
